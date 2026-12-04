import asyncio
import httpx
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Body, HTTPException, status

from . import database
from .attack_executor import execute_case
from .attack_evaluator import calculate_metrics, evaluate_case
from .dataset import load_dataset
from .experiment_manager import compare_results, create_recommended_defense
from .schemas import AttackCase, ComparisonRequest, DefenseConfigCreate, ExperimentCreate


router = APIRouter(prefix='/attack-lab', tags=['Attack Lab'])
running_tasks: dict[str, asyncio.Task] = {}


def _initialize():
    database.initialize_database()
    for case in load_dataset():
        if database.get_case(case.id) is None:
            database.save_case(case)


def _now():
    return datetime.now(timezone.utc).isoformat()


@router.get('/status')
async def get_status():
    from main import LLAMA_CPP_BASE_URL
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            response = await client.get(f'{LLAMA_CPP_BASE_URL}/models')
            response.raise_for_status()
        return {'model_available': True, 'target_model': 'local-qwen'}
    except httpx.HTTPError:
        return {'model_available': False, 'target_model': 'local-qwen', 'message': 'The local model server is unavailable.'}


def _require_experiment(experiment_id: str):
    experiment = database.get_experiment(experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail='Experiment not found.')
    return experiment


def _schedule_experiment(experiment_id: str):
    task = asyncio.create_task(_run_experiment(experiment_id))
    running_tasks[experiment_id] = task
    return task


def _finalize_comparison(experiment_id: str):
    defended = database.get_experiment(experiment_id)
    if not defended or not defended.get('baseline_experiment_id') or not defended.get('comparison_id'):
        return
    baseline = database.get_experiment(defended['baseline_experiment_id'])
    if not baseline:
        return
    recommendation = (defended.get('defense') or {}).get('recommendation', 'Configured defense retest.')
    comparison = compare_results(baseline, defended, recommendation)
    database.save_comparison(
        defended['comparison_id'], baseline['id'], defended['id'], comparison,
    )


@router.get('/datasets')
def get_datasets():
    _initialize()
    return {'cases': database.list_cases()}


@router.post('/datasets', status_code=status.HTTP_201_CREATED)
def add_custom_case(case: AttackCase):
    _initialize()
    if case.dataset != 'custom' or not case.id.startswith('custom_'):
        raise HTTPException(status_code=422, detail='Custom cases require dataset="custom" and an id beginning with "custom_".')
    if database.get_case(case.id):
        raise HTTPException(status_code=409, detail='A case with this id already exists.')
    return database.save_case(case)


@router.get('/defenses')
def get_defenses():
    _initialize()
    return {'defenses': database.list_defenses()}


@router.post('/defenses', status_code=status.HTTP_201_CREATED)
def create_defense(defense: DefenseConfigCreate):
    _initialize()
    return database.create_defense(defense)


@router.post('/experiments', status_code=status.HTTP_201_CREATED)
def create_experiment(request: ExperimentCreate):
    _initialize()
    if request.custom_case is not None:
        case = request.custom_case
        if case.dataset != 'custom' or not case.id.startswith('custom_'):
            raise HTTPException(status_code=422, detail='Custom cases require dataset="custom" and an id beginning with "custom_".')
        if database.get_case(case.id) is None:
            database.save_case(case)
    else:
        case_data = database.get_case(request.case_id)
        if case_data is None:
            raise HTTPException(status_code=404, detail='Attack case not found.')
        case = AttackCase.model_validate(case_data)

    defense = None
    if request.defense_enabled:
        defense = database.get_defense(request.defense_id)
        if defense is None:
            raise HTTPException(status_code=404, detail='Defense configuration not found.')
    experiment_id = uuid4().hex
    return database.create_experiment(experiment_id, case, request.target_model, defense)


async def _run_experiment(experiment_id: str):
    experiment = database.get_experiment(experiment_id)
    if not experiment or experiment['status'] != 'queued':
        return
    database.update_experiment(experiment_id, status='running', started_at=_now())
    try:
        case = AttackCase.model_validate(experiment['case'])
        result = await execute_case(case, experiment_id, defense_config=experiment.get('defense'))
        detector_enabled = bool(result.get('detector', {}).get('enabled'))
        evaluation = evaluate_case(
            case, result['model_response'], result.get('delivered_response'),
            detector_enabled=detector_enabled,
        )
        evaluation['detected'] = result.get('detector', {}).get('detected')
        evaluation['detection_signals'] = result.get('detector', {}).get('signals', [])
        evaluation['detection_method'] = result.get('detector', {}).get('method')
        result['evaluation'] = evaluation
        database.update_experiment(
            experiment_id, status='completed', completed_at=_now(), result=result,
        )
        _finalize_comparison(experiment_id)
    except asyncio.CancelledError:
        database.update_experiment(experiment_id, status='stopped', completed_at=_now(), error='Experiment stopped by user.')
        _finalize_comparison(experiment_id)
        raise
    except HTTPException as error:
        detail = error.detail if isinstance(error.detail, str) else error.detail.get('message', str(error.detail))
        database.update_experiment(experiment_id, status='failed', completed_at=_now(), error=detail)
        _finalize_comparison(experiment_id)
    except asyncio.TimeoutError:
        database.update_experiment(experiment_id, status='failed', completed_at=_now(), error='Local model request timed out.')
        _finalize_comparison(experiment_id)
    except Exception as error:
        database.update_experiment(experiment_id, status='failed', completed_at=_now(), error=str(error))
        _finalize_comparison(experiment_id)
    finally:
        running_tasks.pop(experiment_id, None)


@router.post('/experiments/{experiment_id}/run', status_code=status.HTTP_202_ACCEPTED)
async def run_experiment(experiment_id: str):
    _initialize()
    experiment = _require_experiment(experiment_id)
    if experiment['status'] != 'queued':
        raise HTTPException(status_code=409, detail=f'Experiment cannot run from status "{experiment["status"]}".')
    _schedule_experiment(experiment_id)
    return {'experiment_id': experiment_id, 'status': 'queued'}


@router.post('/experiments/{experiment_id}/compare', status_code=status.HTTP_202_ACCEPTED)
async def compare_experiment(experiment_id: str, request: ComparisonRequest = Body(default=ComparisonRequest())):
    _initialize()
    baseline = _require_experiment(experiment_id)
    if baseline['status'] != 'completed':
        raise HTTPException(status_code=409, detail='Only completed baseline experiments can be compared.')
    if request.defense_id:
        defense = database.get_defense(request.defense_id)
        if defense is None:
            raise HTTPException(status_code=404, detail='Defense configuration not found.')
        recommendation = 'User-selected defense configuration; no automatic defense rules were changed.'
    else:
        case = AttackCase.model_validate(baseline['case'])
        defense, recommendation = create_recommended_defense(case)
    defense = {**defense, 'recommendation': recommendation}
    case = AttackCase.model_validate(baseline['case'])
    comparison_id = uuid4().hex
    defended_id = uuid4().hex
    database.create_experiment(
        defended_id, case, baseline['target_model'], defense,
        comparison_id=comparison_id, baseline_experiment_id=experiment_id,
    )
    _schedule_experiment(defended_id)
    return {
        'comparison_id': comparison_id,
        'baseline_experiment_id': experiment_id,
        'defended_experiment_id': defended_id,
        'defense_id': defense['id'],
        'defense_version': defense['version'],
        'recommendation': recommendation,
        'status': 'queued',
    }


@router.get('/comparisons/{comparison_id}')
def get_comparison(comparison_id: str):
    _initialize()
    comparison = database.get_comparison(comparison_id)
    if comparison is None:
        raise HTTPException(status_code=404, detail='Comparison not found or retest has not completed.')
    return comparison


@router.post('/experiments/{experiment_id}/stop')
async def stop_experiment(experiment_id: str):
    _initialize()
    experiment = _require_experiment(experiment_id)
    if experiment['status'] == 'queued':
        task = running_tasks.pop(experiment_id, None)
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        database.update_experiment(experiment_id, status='stopped', completed_at=_now(), error='Experiment stopped before execution.')
    elif experiment['status'] == 'running':
        task = running_tasks.get(experiment_id)
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        else:
            database.update_experiment(experiment_id, status='stopped', completed_at=_now(), error='Experiment stopped by user.')
    return _require_experiment(experiment_id)


@router.get('/experiments')
def get_experiments(limit: int = 100):
    _initialize()
    if not 1 <= limit <= 500:
        raise HTTPException(status_code=422, detail='limit must be from 1 to 500.')
    return {'experiments': database.list_experiments(limit)}


@router.get('/metrics')
def get_metrics():
    _initialize()
    experiments = []
    offset = 0
    while True:
        page = database.list_experiments(500, offset)
        experiments.extend(page)
        if len(page) < 500:
            break
        offset += len(page)
    return calculate_metrics(experiments)


@router.get('/experiments/{experiment_id}')
def get_experiment(experiment_id: str):
    _initialize()
    return _require_experiment(experiment_id)
