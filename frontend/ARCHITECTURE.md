# Architecture

## Frontend

The workflow builder is organized around React Flow and a schema-driven node registry.

```text
App
  SubmitButton
    validationService
      pipelineApi
  PipelineToolbar
    nodeRegistry
    DraggableNode
  PipelineUI
    ReactFlow
    BaseNode
    TextNode
    EnergyEdge
```

## Node System

Most nodes are registered through `registerNode(schema)` in `src/nodes/nodeRegistry.js`.
The shared `BaseNode` component renders:

- title, icon, status, badges, and metadata
- schema-defined fields
- input and output handles
- shared analytics and visual states

Adding a standard node should usually require only a registry entry:

```js
registerNode({
  type: 'sentimentAnalyzer',
  title: 'Sentiment Analyzer',
  category: 'AI',
  inputs: ['text'],
  outputs: ['sentiment', 'confidence'],
  fields: [{ name: 'sensitivity', label: 'Sensitivity', type: 'select' }],
});
```

`TextNode` is intentionally separate because it has specialized behavior:

- auto-resizing template editor
- `{{variable}}` parsing
- duplicate variable removal
- dynamic input handles
- stale edge pruning when variables are removed

## Backend

The FastAPI backend exposes:

```text
POST /pipelines/parse
```

Request:

```json
{
  "nodes": [],
  "edges": []
}
```

Response:

```json
{
  "num_nodes": 0,
  "num_edges": 0,
  "is_dag": true
}
```

Graph validation checks node count, edge count, edge integrity, and DAG validity. Cycle detection uses DFS and Kahn-style topological validation.
