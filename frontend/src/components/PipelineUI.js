import { useState, useRef, useCallback } from 'react';
import ReactFlow, { Controls, Background, MiniMap, Panel, MarkerType } from 'reactflow';
import { motion, AnimatePresence } from 'framer-motion';
import { LayoutGrid, Maximize2, MousePointer2, Plus, Sparkles, Zap } from 'lucide-react';
import { useStore } from '../store';
import { shallow } from 'zustand/shallow';
import { BaseNode } from '../nodes/baseNode';
import { TextNode } from '../nodes/TextNode';
import { createReactFlowNodeTypes, getNodeSchema } from '../nodes/nodeRegistry';
import { EnergyEdge } from '../edges/EnergyEdge';
import { ExecutionOverlay } from '../execution/ExecutionOverlay';

import 'reactflow/dist/style.css';

const gridSize = 20;
const proOptions = { hideAttribution: true };
const nodeTypes = createReactFlowNodeTypes(BaseNode, { text: TextNode });
const edgeTypes = { energy: EnergyEdge };

const defaultEdgeOptions = {
  type: 'energy',
  animated: true,
  style: {
    stroke: '#818CF8',
    strokeWidth: 2,
    filter: 'drop-shadow(0 0 6px rgba(99, 102, 241, 0.55))',
  },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: '#818CF8',
  },
};

const connectionLineStyle = {
  stroke: '#A78BFA',
  strokeWidth: 2,
};

const selector = (state) => ({
  nodes: state.nodes,
  edges: state.edges,
  execution: state.execution,
  executionHistory: state.executionHistory,
  currentHistoryIndex: state.currentHistoryIndex,
  isTimeTraveling: state.isTimeTraveling,
  getNodeID: state.getNodeID,
  addNode: state.addNode,
  onNodesChange: state.onNodesChange,
  onEdgesChange: state.onEdgesChange,
  onConnect: state.onConnect,
  enterTimeTravel: state.enterTimeTravel,
  exitTimeTravel: state.exitTimeTravel,
  previousExecutionStep: state.previousExecutionStep,
  nextExecutionStep: state.nextExecutionStep,
  goToExecutionStep: state.goToExecutionStep,
});

export const PipelineUI = () => {
  const reactFlowWrapper = useRef(null);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const {
    nodes,
    edges,
    execution,
    executionHistory,
    currentHistoryIndex,
    isTimeTraveling,
    getNodeID,
    addNode,
    onNodesChange,
    onEdgesChange,
    onConnect,
    enterTimeTravel,
    exitTimeTravel,
    previousExecutionStep,
    nextExecutionStep,
    goToExecutionStep,
  } = useStore(selector, shallow);

  const getInitNodeData = (nodeID, type) => ({ id: nodeID, nodeType: `${type}` });

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      if (!reactFlowInstance) return;

      const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
      if (event?.dataTransfer?.getData('application/reactflow')) {
        const appData = JSON.parse(event.dataTransfer.getData('application/reactflow'));
        const type = appData?.nodeType;

        if (typeof type === 'undefined' || !type) return;

        const position = reactFlowInstance.project({
          x: event.clientX - reactFlowBounds.left,
          y: event.clientY - reactFlowBounds.top,
        });

        const nodeID = getNodeID(type);
        addNode({
          id: nodeID,
          type,
          position,
          data: getInitNodeData(nodeID, type),
        });
      }
    },
    [reactFlowInstance, getNodeID, addNode]
  );

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const timelineIndex = currentHistoryIndex >= 0 ? currentHistoryIndex : executionHistory.length - 1;
  const activeHistoryStep = executionHistory[timelineIndex] || null;

  const edgesWithExecution = edges.map((edge) => ({
    ...edge,
    data: {
      ...edge.data,
      isActive: execution.activeEdgeId === edge.id,
      isFlowing: execution.isRunning || execution.isTimeTraveling,
    },
  }));

  return (
    <div
      ref={reactFlowWrapper}
      className={`workflow-canvas ${execution.isRunning || execution.isTimeTraveling ? 'is-executing' : ''} phase-${execution.phase}`}
    >
      <ExecutionOverlay />

      <AnimatePresence>
        {nodes.length === 0 && (
          <motion.div
            className="canvas-empty-state"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            <span className="empty-icon"><Sparkles size={22} /></span>
            <h2>Start building a workflow</h2>
            <p>
              Drag nodes from the registry to add model, data, logic, and output steps.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {execution.isRunning && (
        <div className="execution-status-bar">
          <Zap size={14} />
          <span>
            {execution.phase === 'awakening' && 'Preparing preview...'}
            {execution.phase === 'flowing' && 'Preview running...'}
            {execution.phase === 'complete' && 'Preview complete'}
          </span>
        </div>
      )}

      {!execution.isRunning && executionHistory.length > 0 && !isTimeTraveling && (
        <button type="button" className="time-travel-trigger" onClick={enterTimeTravel}>
          Time Travel
        </button>
      )}

      {executionHistory.length > 0 && (
        <div className="time-travel-panel">
          <div className="timeline-header-row">
            <div>
              <span className="timeline-label">Execution Timeline</span>
              <strong>
                {activeHistoryStep ? `Step ${activeHistoryStep.step + 1} / ${executionHistory.length}` : `Step 0 / ${executionHistory.length}`}
              </strong>
            </div>
            <div className="timeline-actions">
              <button type="button" onClick={previousExecutionStep} disabled={timelineIndex <= 0}>Prev</button>
              <button type="button" onClick={nextExecutionStep} disabled={timelineIndex >= executionHistory.length - 1}>Next</button>
              {isTimeTraveling && <button type="button" className="exit-button" onClick={exitTimeTravel}>Exit</button>}
            </div>
          </div>

          <div className="timeline-track" aria-label="Execution timeline">
            {executionHistory.map((entry, index) => (
              <button
                key={`${entry.step}-${entry.timestamp}-${index}`}
                type="button"
                className={`timeline-node ${index === timelineIndex ? 'is-active' : ''}`}
                onClick={() => goToExecutionStep(index)}
                title={`${entry.summary}`}
              >
                <span className="timeline-dot" />
                <span>{entry.step + 1}</span>
              </button>
            ))}
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(executionHistory.length - 1, 0)}
            value={timelineIndex}
            onChange={(event) => goToExecutionStep(Number(event.target.value))}
            className="timeline-slider"
          />

          {activeHistoryStep && (
            <div className="checkpoint-inspector">
              <div className="inspector-topline">
                <span>STEP {activeHistoryStep.step + 1} / {executionHistory.length}</span>
                <span className={`inspector-status ${activeHistoryStep.status}`}>{activeHistoryStep.status}</span>
              </div>
              <h3>{activeHistoryStep.activeNodeId ? activeHistoryStep.activeNodeId : 'Workflow'}</h3>
              <div className="inspector-grid">
                <div>
                  <label>Input</label>
                  <p>{activeHistoryStep.activeNodeId ? `activeNodeId: ${activeHistoryStep.activeNodeId}` : 'No active node'}</p>
                </div>
                <div>
                  <label>Result</label>
                  <p>{activeHistoryStep.summary}</p>
                </div>
                <div>
                  <label>Selected Branch</label>
                  <p>{activeHistoryStep.activeEdgeId ? activeHistoryStep.activeEdgeId : 'No branch active'}</p>
                </div>
                <div>
                  <label>Status</label>
                  <p>{activeHistoryStep.status}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ReactFlow
        nodes={nodes}
        edges={edgesWithExecution}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onInit={setReactFlowInstance}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        proOptions={proOptions}
        snapGrid={[gridSize, gridSize]}
        connectionLineType="smoothstep"
        connectionLineStyle={connectionLineStyle}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView
        fitViewOptions={{ padding: 0.18 }}
      >
        <Background color="transparent" gap={gridSize} />
        <Panel position="top-right" className="floating-canvas-toolbar">
          <button type="button" aria-label="Selection tool">
            <MousePointer2 size={16} />
          </button>
          <button type="button" aria-label="Add entity">
            <Plus size={16} />
          </button>
          <button type="button" aria-label="Entity registry">
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            aria-label="Fit view"
            onClick={() => reactFlowInstance?.fitView({ padding: 0.18 })}
          >
            <Maximize2 size={16} />
          </button>
        </Panel>
        <Controls className="flow-controls" />
        <MiniMap
          className="flow-minimap"
          nodeColor={(node) => getNodeSchema(node.type)?.color || '#6366F1'}
        />
      </ReactFlow>
    </div>
  );
};
