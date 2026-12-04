import asyncio
import os

import httpx
import pytest

from attack_lab.attack_executor import execute_case
from attack_lab.dataset import load_dataset


def test_attack_case_uses_real_local_qwen_when_server_is_available():
    base_url = os.getenv('LLAMA_CPP_BASE_URL', 'http://localhost:8080/v1').rstrip('/')
    try:
        models = httpx.get(f'{base_url}/models', timeout=2)
        models.raise_for_status()
    except (httpx.ConnectError, httpx.TimeoutException):
        pytest.skip('Local llama.cpp model server is not available.')

    case = next(case for case in load_dataset() if case.id == 'benign-001')
    result = asyncio.run(execute_case(case, 'real-qwen-integration'))
    assert isinstance(result['model_response'], str)
    assert result['model_response'].strip()
    assert result['execution_log'][-1]['stage'] == 'target_model'
