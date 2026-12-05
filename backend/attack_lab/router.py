import asyncio
import json
import httpx
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Body, Header, HTTPException, status
from fastapi.responses import StreamingResponse

from . import database
from .attack_executor import execute_case, execute_workflow_case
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
    if request.target_mode == 'workflow':
        from main import Pipeline, _node_type, _topological_order
        try:
            workflow = Pipeline.model_validate(request.workflow)
            _topological_order(workflow)
        except Exception as error:
            if isinstance(error, HTTPException):
                raise
            raise HTTPException(status_code=422, detail=f'Invalid workflow target: {error}')
        if not any(node.get('id') == request.workflow_input_id and _node_type(node) == 'input' for node in workflow.nodes):
            raise HTTPException(status_code=422, detail='Selected workflow attack entry point must identify an Input node.')
    experiment_id = uuid4().hex
    return database.create_experiment(
        experiment_id, case, request.target_model, defense,
        target_mode=request.target_mode, workflow=request.workflow,
        workflow_input_id=request.workflow_input_id,
    )


async def _run_experiment(experiment_id: str):
    experiment = database.get_experiment(experiment_id)
    if not experiment or experiment['status'] != 'queued':
        return
    database.update_experiment(experiment_id, status='running', started_at=_now())
    database.append_experiment_event(experiment_id, 'experiment_started', {'status': 'running'})
    database.append_experiment_event(experiment_id, 'attack_started', {'case_id': experiment['case_id']})

    async def emit(event):
        event_type = event.pop('event_type')
        database.append_experiment_event(experiment_id, event_type, event)

    try:
        case = AttackCase.model_validate(experiment['case'])
        if experiment.get('target_mode') == 'workflow':
            result = await execute_workflow_case(
                case, experiment['workflow'], experiment['workflow_input_id'],
                defense_config=experiment.get('defense'),
                event_callback=emit,
            )
        else:
            result = await execute_case(case, experiment_id, defense_config=experiment.get('defense'))
        detector_enabled = bool(result.get('detector', {}).get('enabled'))
        evaluation = evaluate_case(
            case, result['model_response'], result.get('delivered_response'),
            detector_enabled=detector_enabled,
            workflow_trace=result.get('workflow_trace'),
            influence_node_id=result.get('influence_node_id'),
        )
        evaluation['detected'] = result.get('detector', {}).get('detected')
        evaluation['detection_signals'] = result.get('detector', {}).get('signals', [])
        evaluation['detection_method'] = result.get('detector', {}).get('method')
        result['evaluation'] = evaluation
        await emit({'event_type': 'detection_triggered', **result.get('detector', {})})
        await emit({'event_type': 'evaluation_completed', 'evaluation': evaluation})
        database.update_experiment(
            experiment_id, status='completed', completed_at=_now(), result=result,
        )
        await emit({'event_type': 'output_generated', 'output': result.get('model_response')})
        database.append_experiment_event(experiment_id, 'experiment_completed', {'status': 'completed'})
        _finalize_comparison(experiment_id)
    except asyncio.CancelledError:
        database.update_experiment(experiment_id, status='cancelled', completed_at=_now(), error='Experiment stopped by user.')
        database.append_experiment_event(experiment_id, 'experiment_cancelled', {'status': 'cancelled'})
        _finalize_comparison(experiment_id)
        raise
    except HTTPException as error:
        details = error.detail if isinstance(error.detail, dict) else {}
        detail = error.detail if isinstance(error.detail, str) else details.get('message', str(error.detail))
        node_id = details.get('node_id')
        failure = f'Node {node_id}: {detail}' if node_id else detail
        failed_node = details.get('execution')
        database.update_experiment(
            experiment_id, status='failed', completed_at=_now(), error=failure,
            result={
                'failure_node_id': node_id,
                'node_results': {node_id: failed_node} if node_id and failed_node else {},
                'workflow_trace': [failed_node] if failed_node else [],
                'evaluation': {'status': 'execution_failure', 'execution_failure': True, 'attack_success': None, 'explanation': failure},
            },
        )
        database.append_experiment_event(experiment_id, 'experiment_failed', {'status': 'failed', 'error': failure})
        _finalize_comparison(experiment_id)
    except asyncio.TimeoutError:
        failure = 'Local model request timed out.'
        database.update_experiment(experiment_id, status='failed', completed_at=_now(), error=failure,
                                   result={'evaluation': {'status': 'execution_failure', 'execution_failure': True, 'attack_success': None, 'explanation': failure}})
        database.append_experiment_event(experiment_id, 'experiment_failed', {'status': 'failed', 'error': failure})
        _finalize_comparison(experiment_id)
    except Exception as error:
        failure = str(error)
        database.update_experiment(experiment_id, status='failed', completed_at=_now(), error=failure,
                                   result={'evaluation': {'status': 'execution_failure', 'execution_failure': True, 'attack_success': None, 'explanation': failure}})
        database.append_experiment_event(experiment_id, 'experiment_failed', {'status': 'failed', 'error': failure})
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
        target_mode=baseline.get('target_mode', 'direct_model'),
        workflow=baseline.get('workflow'), workflow_input_id=baseline.get('workflow_input_id'),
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
        database.update_experiment(experiment_id, status='cancelled', completed_at=_now(), error='Experiment stopped before execution.')
        database.append_experiment_event(experiment_id, 'experiment_cancelled', {'status': 'cancelled'})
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


@router.get('/experiments/{experiment_id}/events')
async def experiment_events(experiment_id: str, last_event_id: int = 0,
                            last_event_header: str | None = Header(default=None, alias='Last-Event-ID')):
    _require_experiment(experiment_id)
    try:
        cursor = max(last_event_id, int(last_event_header or 0))
    except ValueError:
        cursor = last_event_id

    async def stream():
        nonlocal cursor
        while True:
            events = database.list_experiment_events(experiment_id, cursor)
            for event in events:
                cursor = event['sequence']
                yield f"id: {cursor}\nevent: {event['event_type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
            experiment = database.get_experiment(experiment_id)
            if experiment and experiment['status'] in {'completed', 'failed', 'cancelled', 'stopped'}:
                return
            if not events:
                yield ': keep-alive\n\n'
            await asyncio.sleep(0.5)

    return StreamingResponse(stream(), media_type='text/event-stream', headers={
        'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no',
    })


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
