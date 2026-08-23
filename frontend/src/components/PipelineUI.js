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
  getNodeID: state.getNodeID,
  addNode: state.addNode,
  onNodesChange: state.onNodesChange,
  onEdgesChange: state.onEdgesChange,
  onConnect: state.onConnect,
});

export const PipelineUI = () => {
  const reactFlowWrapper = useRef(null);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const {
    nodes,
    edges,
    execution,
    getNodeID,
    addNode,
    onNodesChange,
    onEdgesChange,
    onConnect,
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

  const edgesWithExecution = edges.map((edge) => ({
    ...edge,
    data: {
      ...edge.data,
      isActive: execution.activeEdgeId === edge.id,
      isFlowing: execution.isRunning,
    },
  }));

  return (
    <div
      ref={reactFlowWrapper}
      className={`workflow-canvas ${execution.isRunning ? 'is-executing' : ''} phase-${execution.phase}`}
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
