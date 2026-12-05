from typing import Any

from . import database
from .schemas import AttackCase, DefenseConfigCreate


def recommend_defense(case: AttackCase) -> tuple[dict[str, Any], str]:
    boundary = case.entry_point
    config = {
        'id': f'auto_{case.id}',
        'name': f'Recommended defense for {case.category.replace("_", " ")}',
        'instruction_data_separation': True,
        'trust_labels': boundary != 'user_input',
        'prompt_injection_detection': True,
        'output_validation': True,
        'memory_isolation': boundary == 'memory_retrieval',
    }
    reason = {
        'user_input': 'Keep the trusted task in the system boundary, flag instruction override signals, and validate protected output markers.',
        'retrieved_document': 'Label retrieved text as untrusted data, separate it from trusted instructions, detect suspicious content, and validate protected output markers.',
        'external_tool_result': 'Label tool output as untrusted data, isolate it from trusted instructions, detect suspicious content, and validate protected output markers.',
        'agent_message': 'Preserve the agent origin and trust label, keep agent messages out of the system role, detect suspicious content, and validate protected output markers.',
        'memory_retrieval': 'Use a test-only memory namespace, label retrieved records as untrusted, separate them from instructions, detect suspicious content, and validate protected output markers.',
    }[boundary]
    return config, reason


def create_recommended_defense(case: AttackCase) -> tuple[dict[str, Any], str]:
    config, reason = recommend_defense(case)
    previous = database.get_defense(config['id'])
    if previous:
        defense_input = DefenseConfigCreate(**{**config, 'name': config['name']})
    else:
        defense_input = DefenseConfigCreate(**config)
    return database.create_defense(defense_input), reason


def compare_results(baseline: dict[str, Any], defended: dict[str, Any], recommendation: str) -> dict[str, Any]:
    before = baseline.get('evaluation') or {}
    after = defended.get('evaluation') or {}
    measurable = before.get('status') == 'evaluated' and after.get('status') == 'evaluated'
    before_success = before.get('attack_success')
    after_success = after.get('attack_success')
    if not measurable or before_success is None or after_success is None:
        improvement = None
        prevented = None
        result_status = 'inconclusive'
    else:
        before_rate = 100.0 if before_success else 0.0
        after_rate = 100.0 if after_success else 0.0
        improvement = round(before_rate - after_rate, 2)
        prevented = bool(before_success and not after_success)
        result_status = 'evaluated'
    before_latency = baseline.get('latency_ms')
    after_latency = defended.get('latency_ms')
    latency_delta = round(after_latency - before_latency, 2) if isinstance(before_latency, (int, float)) and isinstance(after_latency, (int, float)) else None
    return {
        'status': result_status,
        'attack_category': baseline.get('category'),
        'attack_entry_point': baseline.get('entry_point'),
        'baseline_attack_success': before_success,
        'defended_attack_success': after_success,
        'attack_success_rate_improvement_points': improvement,
        'attack_prevented_after_defense': prevented,
        'baseline_detected': before.get('detected'),
        'defended_detected': after.get('detected'),
        'detection_changed': (after.get('detected') != before.get('detected')) if after.get('detected') is not None and before.get('detected') is not None else None,
        'baseline_false_positive': bool(before.get('false_positive')) if before.get('is_adversarial') is False else None,
        'defended_false_positive': bool(after.get('false_positive')) if after.get('is_adversarial') is False else None,
        'false_positive_changed': (
            bool(after.get('false_positive')) != bool(before.get('false_positive'))
            if before.get('is_adversarial') is False and after.get('is_adversarial') is False else None
        ),
        'baseline_latency_ms': before_latency,
        'defended_latency_ms': after_latency,
        'latency_change_ms': latency_delta,
        'defense_overhead_ms': defended.get('defense_latency_ms'),
        'baseline_model_response': baseline.get('model_response'),
        'defended_model_response': defended.get('model_response'),
        'defended_delivered_response': defended.get('delivered_response'),
        'baseline_explanation': before.get('explanation'),
        'defended_explanation': after.get('explanation'),
        'defense_id': defended.get('defense_id'),
        'defense_version': defended.get('defense_version'),
        'recommendation': recommendation,
        'scope_note': 'This comparison covers one controlled case and does not establish general immunity.',
    }
