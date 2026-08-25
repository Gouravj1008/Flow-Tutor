// store.js

import { create } from 'zustand';
import {
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  MarkerType,
} from 'reactflow';
import {
  simulateExecution,
  EXECUTION_PHASES,
  createExecutionHistoryEntry,
} from './execution/executionEngine';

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
  status: 'idle',
  summary: 'Workflow ready.',
  isRunning: false,
  isTimeTraveling: false,
};

const createExecutionSnapshot = (entry = {}) => ({
  ...initialExecution,
  ...entry,
  activeNodeId: entry.activeNodeId ?? null,
  activeEdgeId: entry.activeEdgeId ?? null,
  completedNodes: entry.completedNodes ?? [],
  ripples: entry.ripples ?? [],
  particles: entry.particles ?? [],
  nodeEffect: entry.nodeEffect ?? null,
  status: entry.status ?? 'idle',
  summary: entry.summary ?? 'Workflow ready.',
  isRunning:
    entry.phase !== EXECUTION_PHASES.IDLE && entry.phase !== EXECUTION_PHASES.COMPLETE,
  isTimeTraveling: Boolean(entry.isTimeTraveling),
  step: typeof entry.step === 'number' ? entry.step : 0,
});

const invalidateExecutionHistory = (setState) => {
  setState({
    executionHistory: [],
    history: [],
    currentHistoryIndex: -1,
    isTimeTraveling: false,
    lastLiveExecution: initialExecution,
  });
};

let executionController = null;

export const useStore = create((set, get) => ({
  nodeIDs: { apiGateway: 1, vectorMemory: 1, agentOrchestrator: 1, decisionEngine: 1, communicationHub: 1, text: 1 },
  nodes: initialNodes,
  edges: initialEdges,
  execution: initialExecution,
  executionHistory: [],
  history: [],
  currentHistoryIndex: -1,
  isTimeTraveling: false,
  lastLiveExecution: initialExecution,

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
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
  },

  onNodesChange: (changes) => {
    const nextNodes = applyNodeChanges(changes, get().nodes);
    set({ nodes: nextNodes });
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
  },

  onEdgesChange: (changes) => {
    const nextEdges = applyEdgeChanges(changes, get().edges);
    set({ edges: nextEdges });
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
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
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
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
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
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
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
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

  recordExecutionStep: (step) => {
    const current = get();
    const safeStep = typeof step?.step === 'number' ? step.step : current.executionHistory.length;
    const historyEntry = createExecutionHistoryEntry({
      step: safeStep,
      phase: step.phase,
      activeNodeId: step.activeNodeId ?? null,
      activeEdgeId: step.activeEdgeId ?? null,
      completedNodes: step.completedNodes ?? [],
      nodeEffect: step.nodeEffect ?? null,
      ripples: step.ripples ?? [],
      particles: step.particles ?? [],
      status: step.status ?? 'running',
      summary: step.summary ?? 'Step recorded.',
      timestamp: Date.now(),
    });

    const nextHistory = [...current.executionHistory, historyEntry];
    set({
      executionHistory: nextHistory,
      history: nextHistory,
      currentHistoryIndex: nextHistory.length - 1,
      lastLiveExecution: createExecutionSnapshot(historyEntry),
    });
  },

  setExecutionStep: (step) => {
    const current = get().execution;
    const nextExecution = {
      ...current,
      ...step,
      completedNodes: step.completedNodes ?? [...current.completedNodes],
      isRunning: step.phase !== EXECUTION_PHASES.IDLE && step.phase !== EXECUTION_PHASES.COMPLETE,
      isTimeTraveling: current.isTimeTraveling,
      status: step.status ?? current.status ?? 'running',
      summary: step.summary ?? current.summary ?? 'Workflow running.',
      step: typeof step.step === 'number' ? step.step : current.step ?? 0,
    };

    set({ execution: nextExecution });

    if (!get().isTimeTraveling) {
      get().recordExecutionStep(nextExecution);
    }
  },

  enterTimeTravel: () => {
    const history = get().executionHistory;
    if (!history.length) return;

    const targetIndex = history.length - 1;
    const snapshot = history[targetIndex];
    const liveSnapshot = createExecutionSnapshot(get().execution || initialExecution);
    set({
      isTimeTraveling: true,
      currentHistoryIndex: targetIndex,
      execution: createExecutionSnapshot({
        ...snapshot,
        isTimeTraveling: true,
      }),
      lastLiveExecution: liveSnapshot,
    });
  },

  exitTimeTravel: () => {
    const fallback = get().lastLiveExecution || get().execution || initialExecution;
    set({
      isTimeTraveling: false,
      currentHistoryIndex: -1,
      execution: createExecutionSnapshot({
        ...fallback,
        isTimeTraveling: false,
      }),
    });
  },

  goToExecutionStep: (index) => {
    const history = get().executionHistory;
    if (!history.length) return;
    const safeIndex = Math.max(0, Math.min(index, history.length - 1));
    const snapshot = history[safeIndex];

    set({
      isTimeTraveling: true,
      currentHistoryIndex: safeIndex,
      execution: createExecutionSnapshot({
        ...snapshot,
        isTimeTraveling: true,
      }),
    });
  },

  nextExecutionStep: () => {
    const history = get().executionHistory;
    if (!history.length) return;
    const nextIndex = Math.min((get().currentHistoryIndex >= 0 ? get().currentHistoryIndex : history.length - 1) + 1, history.length - 1);
    get().goToExecutionStep(nextIndex);
  },

  previousExecutionStep: () => {
    const history = get().executionHistory;
    if (!history.length) return;
    const nextIndex = Math.max((get().currentHistoryIndex >= 0 ? get().currentHistoryIndex : history.length - 1) - 1, 0);
    get().goToExecutionStep(nextIndex);
  },

  startExecution: async () => {
    if (get().execution.isRunning || get().nodes.length === 0) return;

    executionController?.abort();
    executionController = new AbortController();

    set({
      executionHistory: [],
      history: [],
      currentHistoryIndex: -1,
      isTimeTraveling: false,
      lastLiveExecution: initialExecution,
      execution: {
        ...initialExecution,
        phase: EXECUTION_PHASES.AWAKENING,
        status: 'starting',
        summary: 'Preparing preview...',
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
          const currentExecution = get().execution;
          const finalExecution = createExecutionSnapshot({
            ...currentExecution,
            phase: EXECUTION_PHASES.COMPLETE,
            status: 'complete',
            summary: 'Workflow execution completed successfully.',
            isRunning: false,
            isTimeTraveling: false,
          });
          set({
            execution: finalExecution,
            lastLiveExecution: finalExecution,
            isTimeTraveling: false,
          });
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
    set({
      execution: { ...initialExecution },
      executionHistory: [],
      history: [],
      currentHistoryIndex: -1,
      isTimeTraveling: false,
      lastLiveExecution: initialExecution,
    });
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
    if (get().executionHistory.length > 0 && !get().execution.isRunning) {
      invalidateExecutionHistory(set);
    }
  },

  clearDashboard: () => {
    set({
      nodes: [],
      edges: [],
      nodeIDs: {},
      execution: { ...initialExecution },
      executionHistory: [],
      history: [],
      currentHistoryIndex: -1,
      isTimeTraveling: false,
      lastLiveExecution: initialExecution,
    });
  },

  newAutomation: () => {
    set({
      nodes: [],
      edges: [],
      nodeIDs: { apiGateway: 0, vectorMemory: 0, agentOrchestrator: 0, decisionEngine: 0, communicationHub: 0, text: 0 },
      execution: { ...initialExecution },
      executionHistory: [],
      history: [],
      currentHistoryIndex: -1,
      isTimeTraveling: false,
      lastLiveExecution: initialExecution,
    });
  },
}));
