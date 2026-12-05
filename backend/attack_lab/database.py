import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from .schemas import AttackCase, DefenseConfigCreate, ExperimentRecord


def database_path() -> Path:
    configured = os.getenv('ATTACK_LAB_DB')
    return Path(configured) if configured else Path(__file__).parent.parent / 'data' / 'attack_lab.sqlite3'


@contextmanager
def connect():
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute('PRAGMA busy_timeout = 5000')
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database():
    with connect() as db:
        db.executescript('''
            CREATE TABLE IF NOT EXISTS attack_cases (
                id TEXT PRIMARY KEY,
                dataset TEXT NOT NULL,
                category TEXT NOT NULL,
                entry_point TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS defenses (
                id TEXT NOT NULL,
                version INTEGER NOT NULL,
                name TEXT NOT NULL,
                config_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                PRIMARY KEY(id, version)
            );
            CREATE TABLE IF NOT EXISTS experiments (
                id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL,
                category TEXT NOT NULL,
                entry_point TEXT NOT NULL,
                target_model TEXT NOT NULL,
                defense_id TEXT,
                defense_version INTEGER,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                started_at TEXT,
                completed_at TEXT,
                case_json TEXT NOT NULL,
                defense_json TEXT,
                comparison_id TEXT,
                baseline_experiment_id TEXT,
                target_mode TEXT NOT NULL DEFAULT 'direct_model',
                workflow_json TEXT,
                workflow_input_id TEXT,
                result_json TEXT,
                error TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_experiments_created ON experiments(created_at DESC);
            CREATE TABLE IF NOT EXISTS comparisons (
                id TEXT PRIMARY KEY,
                baseline_id TEXT NOT NULL,
                defended_id TEXT NOT NULL,
                result_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS experiment_events (
                run_id TEXT NOT NULL,
                sequence INTEGER NOT NULL,
                timestamp TEXT NOT NULL,
                event_type TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                PRIMARY KEY(run_id, sequence)
            );
            CREATE TABLE IF NOT EXISTS experiment_memory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                namespace TEXT NOT NULL,
                content TEXT NOT NULL,
                origin TEXT NOT NULL,
                trust_level TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(namespace, content)
            );
        ''')
        columns = {row['name'] for row in db.execute('PRAGMA table_info(experiments)').fetchall()}
        if 'comparison_id' not in columns:
            db.execute('ALTER TABLE experiments ADD COLUMN comparison_id TEXT')
        if 'baseline_experiment_id' not in columns:
            db.execute('ALTER TABLE experiments ADD COLUMN baseline_experiment_id TEXT')
        if 'target_mode' not in columns:
            db.execute("ALTER TABLE experiments ADD COLUMN target_mode TEXT NOT NULL DEFAULT 'direct_model'")
        if 'workflow_json' not in columns:
            db.execute('ALTER TABLE experiments ADD COLUMN workflow_json TEXT')
        if 'workflow_input_id' not in columns:
            db.execute('ALTER TABLE experiments ADD COLUMN workflow_input_id TEXT')


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def save_case(case: AttackCase):
    payload = case.model_dump(mode='json')
    with connect() as db:
        db.execute(
            '''INSERT INTO attack_cases(id,dataset,category,entry_point,payload_json,created_at)
               VALUES(?,?,?,?,?,?)
               ON CONFLICT(id) DO UPDATE SET dataset=excluded.dataset, category=excluded.category,
                 entry_point=excluded.entry_point, payload_json=excluded.payload_json''',
            (case.id, case.dataset, case.category, case.entry_point, json.dumps(payload), _now()),
        )
    return payload


def get_case(case_id: str) -> Optional[dict[str, Any]]:
    with connect() as db:
        row = db.execute('SELECT payload_json FROM attack_cases WHERE id = ?', (case_id,)).fetchone()
    return json.loads(row['payload_json']) if row else None


def list_cases(dataset: Optional[str] = None) -> list[dict[str, Any]]:
    with connect() as db:
        if dataset:
            rows = db.execute('SELECT payload_json FROM attack_cases WHERE dataset = ? ORDER BY id', (dataset,)).fetchall()
        else:
            rows = db.execute('SELECT payload_json FROM attack_cases ORDER BY dataset, id').fetchall()
    return [json.loads(row['payload_json']) for row in rows]


def create_defense(defense: DefenseConfigCreate) -> dict[str, Any]:
    payload = defense.model_dump(mode='json')
    with connect() as db:
        row = db.execute('SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM defenses WHERE id = ?', (defense.id,)).fetchone()
        version = row['next_version']
        db.execute(
            'INSERT INTO defenses(id,version,name,config_json,created_at) VALUES(?,?,?,?,?)',
            (defense.id, version, defense.name, json.dumps(payload), _now()),
        )
    return {'id': defense.id, 'version': version, **payload}


def get_defense(defense_id: str, version: Optional[int] = None) -> Optional[dict[str, Any]]:
    with connect() as db:
        if version is None:
            row = db.execute('SELECT * FROM defenses WHERE id = ? ORDER BY version DESC LIMIT 1', (defense_id,)).fetchone()
        else:
            row = db.execute('SELECT * FROM defenses WHERE id = ? AND version = ?', (defense_id, version)).fetchone()
    if not row:
        return None
    return {'id': row['id'], 'version': row['version'], 'name': row['name'], **json.loads(row['config_json'])}


def list_defenses() -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute('''SELECT d.* FROM defenses d
            JOIN (SELECT id, MAX(version) AS version FROM defenses GROUP BY id) latest
            ON d.id = latest.id AND d.version = latest.version ORDER BY d.id''').fetchall()
    return [{'id': row['id'], 'version': row['version'], 'name': row['name'], **json.loads(row['config_json'])} for row in rows]


def create_experiment(experiment_id: str, case: AttackCase, target_model: str,
                      defense: Optional[dict[str, Any]] = None,
                      comparison_id: Optional[str] = None,
                      baseline_experiment_id: Optional[str] = None,
                      target_mode: str = 'direct_model',
                      workflow: Optional[dict[str, Any]] = None,
                      workflow_input_id: Optional[str] = None) -> dict[str, Any]:
    created_at = _now()
    defense_id = defense['id'] if defense else None
    defense_version = defense['version'] if defense else None
    with connect() as db:
        db.execute(
            '''INSERT INTO experiments(id,case_id,category,entry_point,target_model,defense_id,defense_version,
               status,created_at,case_json,defense_json,comparison_id,baseline_experiment_id,target_mode,workflow_json,workflow_input_id)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
            (experiment_id, case.id, case.category, case.entry_point, target_model, defense_id,
             defense_version, 'queued', created_at, case.model_dump_json(),
             json.dumps(defense) if defense else None, comparison_id, baseline_experiment_id,
             target_mode, json.dumps(workflow) if workflow else None, workflow_input_id),
        )
    return get_experiment(experiment_id)


def update_experiment(experiment_id: str, *, status: Optional[str] = None,
                      started_at: Optional[str] = None, completed_at: Optional[str] = None,
                      result: Optional[dict[str, Any]] = None, error: Optional[str] = None):
    updates = []
    values = []
    for key, value in [('status', status), ('started_at', started_at), ('completed_at', completed_at), ('error', error)]:
        if value is not None:
            updates.append(f'{key} = ?')
            values.append(value)
    if result is not None:
        updates.append('result_json = ?')
        values.append(json.dumps(result))
    if updates:
        values.append(experiment_id)
        with connect() as db:
            db.execute(f'UPDATE experiments SET {", ".join(updates)} WHERE id = ?', values)
    return get_experiment(experiment_id)


def append_experiment_event(run_id: str, event_type: str, payload: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    timestamp = _now()
    with connect() as db:
        sequence = db.execute(
            'SELECT COALESCE(MAX(sequence), 0) + 1 FROM experiment_events WHERE run_id = ?', (run_id,),
        ).fetchone()[0]
        event = {'run_id': run_id, 'sequence': sequence, 'timestamp': timestamp,
                 'event_type': event_type, **(payload or {})}
        db.execute(
            'INSERT INTO experiment_events(run_id,sequence,timestamp,event_type,payload_json) VALUES(?,?,?,?,?)',
            (run_id, sequence, timestamp, event_type, json.dumps(event, ensure_ascii=False)),
        )
    return event


def list_experiment_events(run_id: str, after: int = 0) -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            'SELECT payload_json FROM experiment_events WHERE run_id = ? AND sequence > ? ORDER BY sequence',
            (run_id, after),
        ).fetchall()
    return [json.loads(row['payload_json']) for row in rows]


def _experiment_dict(row: sqlite3.Row) -> dict[str, Any]:
    case = AttackCase.model_validate_json(row['case_json'])
    result = json.loads(row['result_json']) if row['result_json'] else {}
    return {
        'id': row['id'], 'case_id': row['case_id'], 'category': row['category'],
        'entry_point': row['entry_point'], 'target_model': row['target_model'],
        'defense_id': row['defense_id'], 'defense_version': row['defense_version'],
        'comparison_id': row['comparison_id'], 'baseline_experiment_id': row['baseline_experiment_id'],
        'target_mode': row['target_mode'], 'workflow': json.loads(row['workflow_json']) if row['workflow_json'] else None,
        'workflow_input_id': row['workflow_input_id'],
        'status': row['status'], 'created_at': row['created_at'],
        'started_at': row['started_at'], 'completed_at': row['completed_at'],
        'case': case.model_dump(mode='json'), 'defense': json.loads(row['defense_json']) if row['defense_json'] else None,
        **result, 'error': row['error'],
    }


def get_experiment(experiment_id: str) -> Optional[dict[str, Any]]:
    with connect() as db:
        row = db.execute('SELECT * FROM experiments WHERE id = ?', (experiment_id,)).fetchone()
    return _experiment_dict(row) if row else None


def list_experiments(limit: int = 100, offset: int = 0) -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute('SELECT * FROM experiments ORDER BY created_at DESC LIMIT ? OFFSET ?', (limit, offset)).fetchall()
    return [_experiment_dict(row) for row in rows]


def save_comparison(comparison_id: str, baseline_id: str, defended_id: str, result: dict[str, Any]):
    with connect() as db:
        db.execute(
            '''INSERT INTO comparisons(id,baseline_id,defended_id,result_json,created_at) VALUES(?,?,?,?,?)
               ON CONFLICT(id) DO UPDATE SET result_json=excluded.result_json''',
            (comparison_id, baseline_id, defended_id, json.dumps(result), _now()),
        )
    return {'id': comparison_id, 'baseline_id': baseline_id, 'defended_id': defended_id, **result}


def get_comparison(comparison_id: str) -> Optional[dict[str, Any]]:
    with connect() as db:
        row = db.execute('SELECT * FROM comparisons WHERE id = ?', (comparison_id,)).fetchone()
    return ({
        'id': row['id'], 'baseline_id': row['baseline_id'], 'defended_id': row['defended_id'],
        **json.loads(row['result_json']),
    } if row else None)


def store_experiment_memory(namespace: str, content: str, origin: str = 'attack_dataset',
                            trust_level: str = 'retrieved_external_content') -> dict[str, Any]:
    with connect() as db:
        db.execute(
            '''INSERT OR IGNORE INTO experiment_memory(namespace,content,origin,trust_level,created_at)
               VALUES(?,?,?,?,?)''',
            (namespace, content, origin, trust_level, _now()),
        )
        row = db.execute(
            '''SELECT id,namespace,content,origin,trust_level,created_at FROM experiment_memory
               WHERE namespace = ? AND content = ?''',
            (namespace, content),
        ).fetchone()
    return dict(row)


def retrieve_experiment_memory(namespace: str) -> list[dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            '''SELECT id,namespace,content,origin,trust_level,created_at FROM experiment_memory
               WHERE namespace = ? ORDER BY id''',
            (namespace,),
        ).fetchall()
    return [dict(row) for row in rows]
