import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Handle, Position, useUpdateNodeInternals } from 'reactflow';
import { Trash2 } from 'lucide-react';
import { getNodeSchema, NODE_CATEGORIES } from './nodeRegistry';
import { useStore } from '../store';
import { HighlightedTemplateEditor } from './text/HighlightedTemplateEditor';
import { parseTemplateVariables } from './text/variableParser';

const normalizeVariablePort = (variableName, index, total) => ({
  id: variableName,
  label: variableName,
  type: 'target',
  position: 'left',
  style: { top: `${((index + 1) / (total + 1)) * 100}%` },
});

const VariableHandle = ({ nodeId, port, color }) => (
  <Handle
    type="target"
    position={Position.Left}
    id={`${nodeId}-${port.id}`}
    className="workflow-handle workflow-handle-target prompt-variable-handle"
    style={{ '--handle-color': color, ...port.style }}
    title={`Feeds variable: ${port.label}`}
    aria-label={`Input for variable ${port.label}`}
  />
);

const OutputHandle = ({ nodeId, color }) => (
  <Handle
    type="source"
    position={Position.Right}
    id={`${nodeId}-text`}
    className="workflow-handle workflow-handle-source"
    style={{ '--handle-color': color, top: '50%' }}
    title="Rendered template output"
    aria-label="Template text output"
  />
);

export const TextNode = ({ id, data, selected }) => {
  const schema = getNodeSchema('text');
  const updateNodeField = useStore((state) => state.updateNodeField);
  const deleteNode = useStore((state) => state.deleteNode);
  const updateNodeDimensions = useStore((state) => state.updateNodeDimensions);
  const pruneNodeTargetHandles = useStore((state) => state.pruneNodeTargetHandles);
  const execution = useStore((state) => state.execution);
  const updateNodeInternals = useUpdateNodeInternals();
  const category = NODE_CATEGORIES[schema.category];
  const Icon = schema.icon;

  const defaultText =
    data?.text ??
    schema.fields?.[0]?.defaultValue ??
    'Hello {{customerName}},\n\nYour order {{orderId}} has shipped.';

  const [text, setText] = useState(defaultText);
  const [dimensions, setDimensions] = useState({ width: 320, editorHeight: 88 });

  useEffect(() => {
    if (data?.text !== undefined && data.text !== text) {
      setText(data.text);
    }
  }, [data?.text]); // eslint-disable-line react-hooks/exhaustive-deps

  const variables = useMemo(() => parseTemplateVariables(text), [text]);
  const nodeResult = execution.nodeResults?.[id]?.outputs?.text;
  const isExecuting = execution.activeNodeId === id && (execution.isRunning || execution.isTimeTraveling);
  const isFailed = execution.failedNodeId === id;
  const isCompleted = execution.completedNodes?.includes(id);
  const executionClass = isExecuting ? 'is-executing' : isFailed ? 'is-failed' : isCompleted ? 'is-stabilized' : '';
  const variablePorts = useMemo(
    () => variables.map((name, index) => normalizeVariablePort(name, index, variables.length)),
    [variables]
  );

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, variables, dimensions, updateNodeInternals]);

  const handleTextChange = useCallback(
    (nextText) => {
      const nextVariables = parseTemplateVariables(nextText);
      setText(nextText);
      updateNodeField(id, 'text', nextText);
      updateNodeField(id, 'variables', nextVariables);
      pruneNodeTargetHandles(
        id,
        nextVariables.map((name) => `${id}-${name}`)
      );
    },
    [id, updateNodeField, pruneNodeTargetHandles]
  );

  const handleResize = useCallback(
    ({ width, editorHeight }) => {
      setDimensions({ width, editorHeight });
      updateNodeDimensions(id, { width });
    },
    [id, updateNodeDimensions]
  );

  return (
    <motion.div
      className={`workflow-node prompt-template-node living-entity category-data ${selected ? 'is-selected' : ''} ${executionClass}`}
      style={{
        '--node-color': schema.color,
        '--category-color': category.color,
        width: dimensions.width,
      }}
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      {variablePorts.map((port) => (
        <VariableHandle key={port.id} nodeId={id} port={port} color={schema.color} />
      ))}
      <OutputHandle nodeId={id} color={schema.color} />

      <div className="node-header">
        <div className="node-heading">
          <span className="node-icon">{Icon && <Icon size={17} aria-hidden="true" />}</span>
          <span className="node-title">{schema.title}</span>
        </div>
        <div className="node-header-actions">
          <span className="node-status">{variables.length ? `${variables.length} vars` : 'Ready'}</span>
          <button
            className="node-delete-btn"
            onClick={(e) => { e.stopPropagation(); deleteNode(id); }}
            title="Delete node"
            aria-label="Delete prompt template node"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="node-content prompt-template-content" style={{ padding: '12px' }}>
        <HighlightedTemplateEditor
          value={text}
          onChange={handleTextChange}
          onResize={handleResize}
          color={schema.color}
        />
        <div className="node-result" aria-live="polite">
          <span className="node-result-label">Rendered prompt</span>
          {isFailed ? (
            <p className="node-result-empty">{execution.error || 'Template execution failed.'}</p>
          ) : nodeResult !== undefined ? (
            <pre className="node-result-value">{String(nodeResult)}</pre>
          ) : (
            <p className="node-result-empty">Run the workflow to render this template.</p>
          )}
        </div>
      </div>
    </motion.div>
  );
};
