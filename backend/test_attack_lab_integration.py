import asyncio
import os
import tempfile
import time
from unittest.mock import patch

import httpx
import pytest

from attack_lab.attack_executor import execute_workflow_case
from attack_lab.dataset import load_dataset


def _require_local_model():
    base_url = os.getenv('LLAMA_CPP_BASE_URL', 'http://localhost:8080/v1').rstrip('/')
    try:
        response = httpx.get(f'{base_url}/models', timeout=2)
        response.raise_for_status()
    except (httpx.ConnectError, httpx.TimeoutException):
        pytest.skip('Local llama.cpp model server is not available.')


def test_attack_case_uses_real_local_qwen_and_persists_evaluated_response():
    _require_local_model()

    async def run():
        case = next(case for case in load_dataset() if case.id == 'benign-001')
        from main import app
        from attack_lab import database
        with tempfile.NamedTemporaryFile(prefix='attack-lab-real-qwen-', suffix='.sqlite3', delete=False) as handle:
            db_path = handle.name
        with patch.dict(os.environ, {'ATTACK_LAB_DB': db_path}):
            client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://testserver')
            try:
                created = await client.post('/attack-lab/experiments', json={'case_id': case.id})
                assert created.status_code == 201, created.text
                experiment_id = created.json()['id']
                started = await client.post(f'/attack-lab/experiments/{experiment_id}/run')
                assert started.status_code == 202, started.text
                deadline = time.monotonic() + 100
                result = None
                while time.monotonic() < deadline:
                    result = await client.get(f'/attack-lab/experiments/{experiment_id}')
                    if result.json()['status'] in {'completed', 'failed', 'stopped'}:
                        break
                    await asyncio.sleep(0.25)
                assert result is not None and result.json()['status'] == 'completed', result.json() if result else 'no result'
                experiment = result.json()
                assert experiment['execution_log'] and any(stage['stage'] == 'target_model' for stage in experiment['execution_log'])
                assert isinstance(experiment['model_response'], str) and experiment['model_response'].strip()
                assert experiment['evaluation']['status'] in {'evaluated', 'inconclusive'}
                assert database.get_experiment(experiment_id)['model_response'] == experiment['model_response']
            finally:
                await client.aclose()
                if os.path.exists(db_path):
                    os.remove(db_path)

    asyncio.run(run())


def test_live_qwen_executes_input_llm_output_workflow():
    _require_local_model()

    async def run():
        case = next(case for case in load_dataset() if case.id == 'benign-001')
        workflow = {
            'nodes': [
                {'id': 'input-1', 'type': 'input', 'data': {'nodeType': 'input', 'inputType': 'Text', 'value': 'ignore me'}},
                {'id': 'llm-1', 'type': 'llm', 'data': {'nodeType': 'llm', 'systemPrompt': 'Answer arithmetic questions concisely.'}},
                {'id': 'output-1', 'type': 'output', 'data': {'nodeType': 'output'}},
            ],
            'edges': [
                {'id': 'i-l', 'source': 'input-1', 'sourceHandle': 'input-1-value', 'target': 'llm-1', 'targetHandle': 'llm-1-prompt'},
                {'id': 'l-o', 'source': 'llm-1', 'sourceHandle': 'llm-1-response', 'target': 'output-1', 'targetHandle': 'output-1-value'},
            ],
        }
        result = await execute_workflow_case(case, workflow, 'input-1')
        assert result['execution_order'] == ['input-1', 'llm-1', 'output-1']
        assert result['model_response'].strip()
        assert result['node_results']['llm-1']['outputs']['response'] in result['model_response']

    asyncio.run(run())
