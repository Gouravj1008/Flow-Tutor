# VectorShift Workflow Builder

React Flow based workflow builder for the VectorShift technical assessment.

## What is included

- Schema-driven node registry with reusable `BaseNode` rendering.
- Additional workflow nodes for API, data, agent, communication, logic, automation, and audit use cases.
- Text node with auto-resizing editor, template variable detection, duplicate removal, and dynamic input handles.
- Pipeline validation through the FastAPI backend at `/pipelines/parse`.
- Professional validation modal with loading, error, node count, edge count, and DAG status.
- Focused tests for template parsing behavior.

## Run the frontend

```bash
npm install
npm start
```

The app runs at `http://localhost:3000` and proxies API requests to `http://localhost:8000`.

## Run the backend

From the `backend` directory:

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

## Verify

Frontend:

```bash
npm test -- --watchAll=false
npm run build
```

Backend:

```bash
python -m unittest discover
```
