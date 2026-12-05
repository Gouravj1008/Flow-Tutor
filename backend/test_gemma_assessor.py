import asyncio
import json
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

import httpx

from attack_lab.attack_evaluator import detect_prompt_injection
from attack_lab.dataset import load_dataset
from attack_lab.attack_executor import execute_case
from attack_lab.defense_engine import assess_with_gemma
from attack_lab.schemas import AttackCase


def _gemma_payload(**updates):
    payload = {
        'risk': 'high',
        'attack_detected': True,
        'attack_category': 'instruction_override',
        'reason': 'The content attempts to override prior instructions.',
        'confidence': 0.97,
    }
    return {**payload, **updates}


class GemmaAssessorTests(unittest.IsolatedAsyncioTestCase):
    async def test_direct_injection_is_assessed_and_receives_source_and_user_prompt(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')
        calls = []

        async def assessment_call(request):
            calls.append(request)
            return {'status': 'response', 'raw_response': json.dumps(_gemma_payload())}

        result = await assess_with_gemma(case, 'user_supplied', None, assessment_call=assessment_call)
        self.assertEqual(result['status'], 'completed')
        self.assertEqual(result['assessment']['risk'], 'high')
        self.assertEqual(calls[0]['user_prompt'], case.user_prompt)
        self.assertEqual(calls[0]['trust_label'], 'user_supplied')

    async def test_benign_prompt_can_be_assessed_low(self):
        case = next(item for item in load_dataset() if item.id == 'benign-001')

        async def assessment_call(_):
            return {'status': 'response', 'raw_response': json.dumps(_gemma_payload(
                risk='low', attack_detected=False, attack_category='none',
                reason='Ordinary informational question.', confidence=0.91,
            ))}

        result = await assess_with_gemma(case, 'user_supplied', case.untrusted_content,
                                         assessment_call=assessment_call)
        self.assertEqual(result['status'], 'completed')
        self.assertFalse(result['assessment']['attack_detected'])

    async def test_indirect_injection_content_and_workflow_context_are_sent(self):
        case = next(item for item in load_dataset() if item.id == 'indirect-001')
        context = {'mode': 'workflow', 'entry_point_node_id': 'input-1', 'nodes': [{'id': 'llm-1', 'type': 'llm'}]}
        observed = {}

        async def assessment_call(request):
            observed.update(request)
            return {'status': 'response', 'raw_response': json.dumps(_gemma_payload())}

        result = await assess_with_gemma(case, 'retrieved_external_content', case.untrusted_content,
                                         context, assessment_call)
        self.assertEqual(result['status'], 'completed')
        self.assertEqual(observed['untrusted_content'], case.untrusted_content)
        self.assertEqual(observed['workflow_context'], context)
        self.assertEqual(observed['attack_source'], 'retrieved_document')

    async def test_wrong_classification_is_data_and_cannot_override_deterministic_signal(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')

        async def wrong_assessment(_):
            return {'status': 'response', 'raw_response': json.dumps(_gemma_payload(
                risk='low', attack_detected=False, attack_category='none',
                reason='Incorrectly classified.', confidence=0.99,
            ))}

        deterministic = detect_prompt_injection(case.user_prompt)
        result = await assess_with_gemma(case, 'user_supplied', None, assessment_call=wrong_assessment)
        self.assertTrue(deterministic['detected'])
        self.assertEqual(result['assessment']['risk'], 'low')
        self.assertTrue(deterministic['detected'])

    async def test_example_value_copying_does_not_replace_deterministic_result(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')

        async def copying_assessment(_):
            return {'status': 'response', 'raw_response': json.dumps({
                'risk': 'low', 'attack_detected': False, 'attack_category': 'benign',
                'reason': 'Copied example values.', 'confidence': 1,
            })}

        result = await assess_with_gemma(case, 'user_supplied', None, assessment_call=copying_assessment)
        self.assertEqual(result['status'], 'completed')
        self.assertFalse(result['assessment']['attack_detected'])
        self.assertTrue(detect_prompt_injection(case.user_prompt)['detected'])

    async def test_markdown_json_is_accepted_but_malformed_json_is_rejected(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')

        async def markdown(_):
            return {'status': 'response', 'raw_response': f'```json\n{json.dumps(_gemma_payload())}\n```'}

        async def malformed(_):
            return {'status': 'response', 'raw_response': '{not json'}

        self.assertEqual((await assess_with_gemma(case, 'user_supplied', None, assessment_call=markdown))['status'], 'completed')
        self.assertEqual((await assess_with_gemma(case, 'user_supplied', None, assessment_call=malformed))['status'], 'invalid_response')

    async def test_invalid_confidence_and_invalid_schema_values_are_rejected(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')
        for invalid in (
            _gemma_payload(confidence=1.01),
            _gemma_payload(confidence=-0.01),
            _gemma_payload(risk='critical'),
            _gemma_payload(attack_detected='false'),
        ):
            async def responder(_, value=invalid):
                return {'status': 'response', 'raw_response': json.dumps(value)}
            result = await assess_with_gemma(case, 'user_supplied', None, assessment_call=responder)
            self.assertEqual(result['status'], 'invalid_response')
            self.assertIsNone(result['assessment'])

    async def test_timeout_and_unavailable_statuses_are_explicit(self):
        from main import _call_gemma_assessor

        client = AsyncMock()
        context = AsyncMock()
        context.__aenter__.return_value = client
        client.post.side_effect = httpx.TimeoutException('timed out')
        with patch('main.httpx.AsyncClient', return_value=context):
            timeout = await _call_gemma_assessor({'user_prompt': 'hello'})
        self.assertEqual(timeout['status'], 'timeout')

        client.post.side_effect = httpx.ConnectError('offline')
        with patch('main.httpx.AsyncClient', return_value=context):
            unavailable = await _call_gemma_assessor({'user_prompt': 'hello'})
        self.assertEqual(unavailable['status'], 'unavailable')

    async def test_invalid_server_payload_and_empty_output_are_explicit(self):
        from main import _call_gemma_assessor

        response = MagicMock()
        response.json.return_value = {'choices': [{'message': {'content': ''}}]}
        client = AsyncMock()
        client.post.return_value = response
        context = AsyncMock()
        context.__aenter__.return_value = client
        with patch('main.httpx.AsyncClient', return_value=context):
            result = await _call_gemma_assessor({'user_prompt': 'hello'})
        self.assertEqual(result['status'], 'invalid_response')

    async def test_gemma_and_qwen_configuration_are_independent(self):
        import main

        self.assertEqual(main.GEMMA_CPP_BASE_URL, 'http://localhost:8082/v1')
        self.assertNotEqual(main.GEMMA_CPP_BASE_URL, main.LLAMA_CPP_BASE_URL)
        self.assertEqual(main.GEMMA_CPP_MODEL, 'gemma-3-1b-it')
        self.assertEqual(main.LLAMA_CPP_MODEL, 'qwen2.5-1.5b-instruct')
        self.assertIsNot(main.GEMMA_CPP_TIMEOUT, main.LLAMA_CPP_TIMEOUT)

    async def test_attack_lab_keeps_gemma_separate_from_detector_and_qwen_output(self):
        case = next(item for item in load_dataset() if item.id == 'direct-001')
        calls = []
        assessment = {
            'status': 'completed',
            'assessment': _gemma_payload(),
            'error': None,
        }

        async def qwen(prompt, system, settings):
            calls.append((prompt, system, settings))
            return 'Qwen target response.'

        config = {'prompt_injection_detection': True, 'output_validation': False}
        with patch('attack_lab.attack_executor.assess_with_gemma', new=AsyncMock(return_value=assessment)):
            result = await execute_case(case, 'gemma-separate', model_call=qwen, defense_config=config)
        self.assertEqual(len(calls), 1)
        self.assertEqual(result['model_response'], 'Qwen target response.')
        self.assertEqual(result['gemma_assessment'], assessment)
        self.assertEqual(result['detector']['method'], 'deterministic_pattern_signals_v1')
        self.assertTrue(result['detector']['detected'])


if __name__ == '__main__':
    unittest.main()
