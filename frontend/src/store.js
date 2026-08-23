// store.js

import { create } from 'zustand';
import {
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  MarkerType,
} from 'reactflow';
import { simulateExecution, EXECUTION_PHASES } from './execution/executionEngine';

const initialNodes = [
  {
    id: 'apiGateway-1',
    type: 'apiGateway',
    position: { x: 60, y: 100 },
    data: { id: 'apiGateway-1', nodeType: 'apiGateway' },
  },
  {
    id: 'vectorMemory-1',
    type: 'vectorMemory',
    position: { x: 60, y: 380 },
    data: { id: 'vectorMemory-1', nodeType: 'vectorMemory' },
  },
  {
    id: 'agentOrchestrator-1',
    type: 'agentOrchestrator',
    position: { x: 420, y: 200 },
    data: { id: 'agentOrchestrator-1', nodeType: 'agentOrchestrator' },
  },
  {
    id: 'decisionEngine-1',
    type: 'decisionEngine',
    position: { x: 820, y: 120 },
    data: { id: 'decisionEngine-1', nodeType: 'decisionEngine' },
  },
  {
    id: 'communicationHub-1',
    type: 'communicationHub',
    position: { x: 820, y: 400 },
    data: { id: 'communicationHub-1', nodeType: 'communicationHub' },
  },
  {
    id: 'text-1',
    type: 'text',
    position: { x: 420, y: 520 },
    data: {
      id: 'text-1',
      nodeType: 'text',
      text: 'Hello {{customerName}},\n\nYour order {{orderId}} has shipped.',
      variables: ['customerName', 'orderId'],
    },
  },
];

const initialEdges = [
  {
    id: 'api-agent',
    source: 'apiGateway-1',
    sourceHandle: 'apiGateway-1-request',
    target: 'agentOrchestrator-1',
    targetHandle: 'agentOrchestrator-1-task',
    type: 'energy',
  },
  {
    id: 'memory-agent',
    source: 'vectorMemory-1',
    sourceHandle: 'vectorMemory-1-matches',
    target: 'agentOrchestrator-1',
    targetHandle: 'agentOrchestrator-1-context',
    type: 'energy',
  },
  {
    id: 'agent-decision',
    source: 'agentOrchestrator-1',
    sourceHandle: 'agentOrchestrator-1-result',
    target: 'decisionEngine-1',
    targetHandle: 'decisionEngine-1-input',
    type: 'energy',
  },
  {
    id: 'decision-comms',
    source: 'decisionEngine-1',
    sourceHandle: 'decisionEngine-1-then',
    target: 'communicationHub-1',
    targetHandle: 'communicationHub-1-message',
    type: 'energy',
  },
];

const initialExecution = {
  phase: EXECUTION_PHASES.IDLE,
  activeNodeId: null,
  activeEdgeId: null,
  completedNodes: [],
  ripples: [],
  particles: [],
  nodeEffect: null,
  isRunning: false,
};

let executionController = null;

export const useStore = create((set, get) => ({
  nodeIDs: { apiGateway: 1, vectorMemory: 1, agentOrchestrator: 1, decisionEngine: 1, communicationHub: 1, text: 1 },
  nodes: initialNodes,
  edges: initialEdges,
  execution: initialExecution,

  getNodeID: (type) => {
    const newIDs = { ...get().nodeIDs };
    if (newIDs[type] === undefined) {
      newIDs[type] = 0;
    }
    newIDs[type] += 1;
    set({ nodeIDs: newIDs });
    return `${type}-${newIDs[type]}`;
  },

  addNode: (node) => {
    set({ nodes: [...get().nodes, node] });
  },

  onNodesChange: (changes) => {
    set({ nodes: applyNodeChanges(changes, get().nodes) });
  },

  onEdgesChange: (changes) => {
    set({ edges: applyEdgeChanges(changes, get().edges) });
  },

  onConnect: (connection) => {
    set({
      edges: addEdge(
        {
          ...connection,
          type: 'energy',
          animated: true,
          style: { stroke: '#818CF8', strokeWidth: 2 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: '#818CF8',
            height: '18px',
            width: '18px',
          },
        },
        get().edges
      ),
    });
  },

  updateNodeField: (nodeId, fieldName, fieldValue) => {
    set({
      nodes: get().nodes.map((node) => {
        if (node.id === nodeId) {
          return { ...node, data: { ...node.data, [fieldName]: fieldValue } };
        }
        return node;
      }),
    });
  },

  updateNodeDimensions: (nodeId, { width, height }) => {
    set({
      nodes: get().nodes.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            style: { ...node.style, width, ...(height ? { height } : {}) },
          };
        }
        return node;
      }),
    });
  },

  pruneNodeTargetHandles: (nodeId, validHandleIds) => {
    const validSet = new Set(validHandleIds);
    set({
      edges: get().edges.filter((edge) => {
        if (edge.target !== nodeId || !edge.targetHandle) return true;
        return validSet.has(edge.targetHandle);
      }),
    });
  },

  setExecutionStep: (step) => {
    const current = get().execution;
    let completedNodes = [...current.completedNodes];

    if (current.activeNodeId && step.activeNodeId !== current.activeNodeId) {
      completedNodes = [...new Set([...completedNodes, current.activeNodeId])];
    }

    if (step.phase === EXECUTION_PHASES.COMPLETE) {
      completedNodes = [];
    }

    set({
      execution: {
        ...current,
        ...step,
        completedNodes,
        isRunning:
          step.phase !== EXECUTION_PHASES.IDLE && step.phase !== EXECUTION_PHASES.COMPLETE,
      },
    });
  },

  startExecution: async () => {
    if (get().execution.isRunning) return;

    executionController?.abort();
    executionController = new AbortController();

    set({
      execution: {
        ...initialExecution,
        phase: EXECUTION_PHASES.AWAKENING,
        isRunning: true,
      },
    });

    try {
      await simulateExecution({
        nodes: get().nodes,
        edges: get().edges,
        signal: executionController.signal,
        onStep: (step) => get().setExecutionStep(step),
        onComplete: () => {
          set({ execution: { ...initialExecution } });
        },
      });
    } catch (error) {
      if (error.name !== 'AbortError') {
        set({ execution: { ...initialExecution } });
      }
    }
  },

  stopExecution: () => {
    executionController?.abort();
    set({ execution: { ...initialExecution } });
  },

  captureState: () => {
    const { nodes, edges } = get();
    return JSON.stringify({ nodes, edges }, null, 2);
  },

  deleteNode: (nodeId) => {
    const { nodes, edges } = get();
    set({
      nodes: nodes.filter((n) => n.id !== nodeId),
      edges: edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId
      ),
    });
  },

  clearDashboard: () => {
    set({
      nodes: [],
      edges: [],
      nodeIDs: {},
      execution: { ...initialExecution },
    });
  },

  newAutomation: () => {
    set({
      nodes: [],
      edges: [],
      nodeIDs: { apiGateway: 0, vectorMemory: 0, agentOrchestrator: 0, decisionEngine: 0, communicationHub: 0, text: 0 },
      execution: { ...initialExecution },
    });
  },
}));
