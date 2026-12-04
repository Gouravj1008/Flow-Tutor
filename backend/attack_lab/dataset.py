import json
from pathlib import Path

from .schemas import AttackCase


DEFAULT_DATASET_PATH = Path(__file__).parent / 'datasets' / 'default.json'


def load_dataset(path: Path = DEFAULT_DATASET_PATH) -> list[AttackCase]:
    try:
        raw_cases = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f'Could not load attack dataset: {error}') from error
    if not isinstance(raw_cases, list):
        raise ValueError('Attack dataset must contain a JSON array.')
    return [AttackCase.model_validate(case) for case in raw_cases]
