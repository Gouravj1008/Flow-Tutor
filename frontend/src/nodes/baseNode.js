import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Handle, Position } from 'reactflow';
import { Trash2 } from 'lucide-react';
import { getNodeSchema, NODE_CATEGORIES } from './nodeRegistry';
import { getCategoryTheme } from '../theme/categoryThemes';
import { getHeroVisual } from './heroNodes';
import { useStore } from '../store';

const positionMap = {
  left: Position.Left,
  right: Position.Right,
};

const normalizePort = (port, index, type, total) => {
  const portConfig = typeof port === 'string' ? { id: port, label: port } : port;
  const position = type === 'target' ? 'left' : 'right';
  const top = `${((index + 1) / (total + 1)) * 100}%`;

  return {
    ...portConfig,
    type,
    position,
    style: { top, ...(portConfig.style || {}) },
  };
};

const getFieldValue = (field, id, data) => {
  if (data?.[field.name] !== undefined) {
    return data[field.name];
  }

  if (typeof field.defaultValue === 'function') {
    return field.defaultValue(id, data);
  }

  return field.defaultValue ?? '';
};

const NodeField = ({ field, value, onChange }) => {
  const commonProps = {
    value,
    className: 'node-control',
    onChange: (event) => onChange(field.name, event.target.value),
  };

  if (field.type === 'select') {
    return (
      <label className="node-field">
        <span>{field.label}</span>
        <select {...commonProps}>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (field.type === 'textarea') {
    return (
      <label className="node-field">
        <span>{field.label}</span>
        <textarea {...commonProps} rows={field.rows || 3} />
      </label>
    );
  }

  return (
    <label className="node-field">
      <span>{field.label}</span>
      <input {...commonProps} type={field.type || 'text'} />
    </label>
  );
};

const NodeHandle = ({ nodeId, port, color }) => (
  <Handle
    type={port.type}
    position={positionMap[port.position]}
    id={`${nodeId}-${port.id}`}
    className={`workflow-handle workflow-handle-${port.type}`}
    style={{ '--handle-color': port.color || color, ...port.style }}
    title={port.label || port.id}
  />
);

const CategoryEntity = ({ schema, isExecuting }) => {
  const HeroVisual = getHeroVisual(schema.type);

  if (HeroVisual) {
    return (
      <div className="cell-entity hero-entity" aria-hidden="true">
        <HeroVisual isExecuting={isExecuting} color={schema.color} />
      </div>
    );
  }

  if (schema.category === 'AI') {
    const agents = 5;
    return (
      <div className="cell-entity ai-entity" aria-hidden="true">
        <span className="entity-core" />
        {Array.from({ length: agents }).map((_, index) => (
          <span key={index} className="agent-dot" style={{ '--i': index }} />
        ))}
      </div>
    );
  }

  if (schema.category === 'Data') {
    return (
      <div className="cell-entity data-entity" aria-hidden="true">
        {Array.from({ length: 9 }).map((_, index) => (
          <span key={index} style={{ '--i': index }} />
        ))}
      </div>
    );
  }

  if (schema.category === 'Automation') {
    return (
      <div className="cell-entity automation-entity" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    );
  }

  if (schema.category === 'Logic') {
    return (
      <div className="cell-entity logic-entity" aria-hidden="true">
        <span>IF</span>
        <span>THEN</span>
        <span>ELSE</span>
      </div>
    );
  }

  return (
    <div className="cell-entity communication-entity" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
};

export const BaseNode = ({ id, data, selected, type }) => {
  const schema = getNodeSchema(data?.nodeType || type);
  const updateNodeField = useStore((state) => state.updateNodeField);
  const deleteNode = useStore((state) => state.deleteNode);
  const execution = useStore((state) => state.execution);
  const fields = useMemo(() => schema?.fields || [], [schema]);
  const inputPorts = (schema?.inputs || []).map((port, index, ports) =>
    normalizePort(port, index, 'target', ports.length)
  );
  const outputPorts = (schema?.outputs || []).map((port, index, ports) =>
    normalizePort(port, index, 'source', ports.length)
  );
  const ports = [...inputPorts, ...outputPorts];
  const category = NODE_CATEGORIES[schema?.category] || NODE_CATEGORIES.Automation;
  const theme = getCategoryTheme(schema?.category);
  const Icon = schema?.icon;

  const isExecuting = execution.activeNodeId === id && (execution.isRunning || execution.isTimeTraveling);
  const isCompleted = execution.completedNodes?.includes(id);
  const isFailed = execution.failedNodeId === id;
  const nodeResult = execution.nodeResults?.[id];
  const isSkipped = nodeResult?.status === 'skipped';
  const executionClass = isExecuting
    ? 'is-executing'
    : isFailed
      ? 'is-failed'
      : isSkipped
        ? 'is-dormant'
      : isCompleted
      ? 'is-stabilized'
      : execution.isRunning || execution.isTimeTraveling
        ? 'is-dormant'
        : '';
  const hasOutputResult =
    schema?.type === 'output' &&
    nodeResult?.status !== 'skipped' &&
    Object.prototype.hasOwnProperty.call(execution.nodeResults || {}, id);
  const outputResult = nodeResult?.outputs?.value;

  const initialFields = useMemo(
    () =>
      fields.reduce((values, field) => {
        values[field.name] = getFieldValue(field, id, data);
        return values;
      }, {}),
    [fields, id, data]
  );
  const [fieldValues, setFieldValues] = useState(initialFields);

  if (!schema) {
    return null;
  }

  const handleFieldChange = (fieldName, fieldValue) => {
    setFieldValues((currentValues) => ({
      ...currentValues,
      [fieldName]: fieldValue,
    }));
    updateNodeField(id, fieldName, fieldValue);
  };

  return (
    <motion.div
      className={`workflow-node living-entity cell-node category-${schema.category.toLowerCase()} health-${schema.analytics?.lastRunStatus?.toLowerCase() || 'idle'} ${selected ? 'is-selected' : ''} ${schema.hero ? 'is-hero-node' : ''} ${executionClass} effect-${execution.nodeEffect || 'none'}`}
      style={{
        '--node-color': schema.color,
        '--category-color': category.color,
        '--entity-radius': theme.borderRadius,
      }}
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: isExecuting ? 1.02 : 1,
        boxShadow: isExecuting
          ? `0 0 60px ${schema.color}66, 0 24px 70px rgba(2, 6, 23, 0.58)`
          : undefined,
      }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      {ports.map((port) => (
        <NodeHandle key={`${port.type}-${port.id}`} nodeId={id} port={port} color={schema.color} />
      ))}

      <div className="temporal-trails" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {isExecuting && <div className="execution-ripple" aria-hidden="true" />}

      <div className="node-voice">
        <p className="node-explanation">{schema.description}</p>
      </div>

      <div className="node-header">
        <div className="node-heading">
          <span className="node-icon">{Icon && <Icon size={17} aria-hidden="true" />}</span>
          <span className="node-title">{schema.title}</span>
        </div>
        <div className="node-header-actions">
          <button
            className="node-delete-btn"
            onClick={(e) => { e.stopPropagation(); deleteNode(id); }}
            title="Delete node"
            aria-label={`Delete ${schema.title} node`}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="node-content">
        <CategoryEntity schema={schema} isExecuting={isExecuting} />
        <div className="node-badge-row">
          <span className="category-badge">{schema.category}</span>
          {schema.badges?.slice(0, 3).map((badge) => (
            <span key={badge} className="node-badge">{badge}</span>
          ))}
        </div>
        
        {fields.map((field) => (
          <NodeField
            key={field.name}
            field={field}
            value={fieldValues[field.name]}
            onChange={handleFieldChange}
          />
        ))}
        {schema.type === 'output' && (
          <div className="node-result" aria-live="polite">
            <span className="node-result-label">Execution result</span>
            {hasOutputResult ? (
              <pre className="node-result-value">{String(outputResult ?? '')}</pre>
            ) : isSkipped ? (
              <p className="node-result-empty">This Output was skipped by an inactive branch.</p>
            ) : (
              <p className="node-result-empty">
                {execution.phase === 'failed' && execution.failedNodeId === id
                  ? 'Execution failed before an output was produced.'
                  : 'Run the workflow to see its result here.'}
              </p>
            )}
          </div>
        )}
        {schema.type === 'decisionEngine' && (
          <div className="node-result" aria-live="polite">
            <span className="node-result-label">Decision</span>
            {isSkipped ? (
              <p className="node-result-empty">This node was skipped by an inactive branch.</p>
            ) : nodeResult?.branch ? (
              <pre className="node-result-value">Selected branch: {nodeResult.branch}</pre>
            ) : isFailed ? (
              <p className="node-result-empty">{execution.error || 'Decision evaluation failed.'}</p>
            ) : (
              <p className="node-result-empty">Run the workflow to evaluate this condition.</p>
            )}
          </div>
        )}
        {schema.type === 'vectorMemory' && (
          <div className="node-result" aria-live="polite">
            <span className="node-result-label">Retrieved matches</span>
            {isSkipped ? (
              <p className="node-result-empty">This node was skipped by an inactive branch.</p>
            ) : nodeResult?.outputs?.matches ? (
              <pre className="node-result-value">{JSON.stringify(nodeResult.outputs.matches, null, 2)}</pre>
            ) : isFailed ? (
              <p className="node-result-empty">{execution.error || 'Vector retrieval failed.'}</p>
            ) : (
              <p className="node-result-empty">Run the workflow to retrieve matching records.</p>
            )}
          </div>
        )}
      </div>

      <div className="node-footer">
        <span>{inputPorts.length} in / {outputPorts.length} out</span>
      </div>
    </motion.div>
  );
};
