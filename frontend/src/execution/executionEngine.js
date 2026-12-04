const EXECUTION_PHASES = {
  IDLE: 'idle',
  AWAKENING: 'awakening',
  FLOWING: 'flowing',
  COMPLETE: 'complete',
  FAILED: 'failed',
  STOPPED: 'stopped',
};

const PHASE_DURATIONS = {
  node: 1800,
  edge: 900,
  awakening: 600,
  complete: 1200,
};

const labelFromNodeId = (nodeId) => {
  if (!nodeId) return 'Workflow';
  const segments = String(nodeId).split('-');
  const base = segments.slice(0, -1).join(' ');
  if (!base) return 'Workflow';
  return base
    .split(/[_-]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export const createExecutionHistoryEntry = ({
  step,
  phase,
  activeNodeId = null,
  activeEdgeId = null,
  completedNodes = [],
  nodeEffect = null,
  ripples = [],
  particles = [],
  status = 'running',
  summary = '',
  nodeResults = {},
  error = null,
  failedNodeId = null,
  timestamp = Date.now(),
}) => ({
  step,
  phase,
  activeNodeId,
  activeEdgeId,
  completedNodes: [...new Set(completedNodes)],
  nodeEffect,
  ripples,
  particles,
  status,
  nodeResults,
  error,
  failedNodeId,
  summary: summary || `${labelFromNodeId(activeNodeId)} is ${status}.`,
  timestamp,
});

export const buildExecutionOrder = (nodes, edges) => {
  const nodeIds = nodes.map((n) => n.id);
  const inDegree = Object.fromEntries(nodeIds.map((id) => [id, 0]));
  const adjacency = Object.fromEntries(nodeIds.map((id) => [id, []]));

  edges.forEach((edge) => {
    if (adjacency[edge.source]) {
      adjacency[edge.source].push({ target: edge.target, edgeId: edge.id });
      inDegree[edge.target] = (inDegree[edge.target] || 0) + 1;
    }
  });

  const queue = nodeIds.filter((id) => inDegree[id] === 0);
  const order = [];

  while (queue.length) {
    const current = queue.shift();
    order.push(current);

    adjacency[current]?.forEach(({ target }) => {
      inDegree[target] -= 1;
      if (inDegree[target] === 0) {
        queue.push(target);
      }
    });
  }

  if (order.length < nodeIds.length) {
    return nodeIds;
  }

  return order;
};

export const createRipple = (nodeId, type = 'success') => ({
  id: `ripple-${nodeId}-${Date.now()}`,
  nodeId,
  type,
  createdAt: Date.now(),
});

export const createParticleBurst = (sourceId, targetId, category = 'AI') => ({
  id: `particle-${sourceId}-${targetId}-${Date.now()}`,
  sourceId,
  targetId,
  category,
  createdAt: Date.now(),
});

export const simulateExecution = async ({ nodes, edges, onStep, onComplete, signal }) => {
  const order = buildExecutionOrder(nodes, edges);
  const edgeMap = edges.reduce((map, edge) => {
    if (!map[edge.source]) map[edge.source] = [];
    map[edge.source].push(edge);
    return map;
  }, {});

  let step = 0;

  onStep(createExecutionHistoryEntry({
    step,
    phase: EXECUTION_PHASES.AWAKENING,
    activeNodeId: null,
    activeEdgeId: null,
    completedNodes: [],
    nodeEffect: null,
    status: 'starting',
    summary: 'Workflow awakening started.',
  }));
  await delay(PHASE_DURATIONS.awakening, signal);

  for (const nodeId of order) {
    if (signal?.aborted) return;

    const node = nodes.find((n) => n.id === nodeId);
    const ripple = createRipple(nodeId, 'activate');
    step += 1;

    onStep(createExecutionHistoryEntry({
      step,
      phase: EXECUTION_PHASES.FLOWING,
      activeNodeId: nodeId,
      activeEdgeId: null,
      completedNodes: [],
      nodeEffect: node?.type === 'decisionEngine' ? 'split' : 'pulse',
      ripples: [ripple],
      status: 'running',
      summary: `${labelFromNodeId(nodeId)} is active.`,
    }));

    await delay(PHASE_DURATIONS.node, signal);

    const outgoing = edgeMap[nodeId] || [];
    for (const edge of outgoing) {
      if (signal?.aborted) return;

      step += 1;
      onStep(createExecutionHistoryEntry({
        step,
        phase: EXECUTION_PHASES.FLOWING,
        activeNodeId: nodeId,
        activeEdgeId: edge.id,
        completedNodes: [],
        nodeEffect: 'pulse',
        ripples: [createRipple(nodeId, 'transfer')],
        particles: [createParticleBurst(edge.source, edge.target)],
        status: 'flowing',
        summary: `Flowing through ${edge.id}.`,
      }));

      await delay(PHASE_DURATIONS.edge, signal);
    }

    step += 1;
    onStep(createExecutionHistoryEntry({
      step,
      phase: EXECUTION_PHASES.FLOWING,
      activeNodeId: nodeId,
      activeEdgeId: null,
      completedNodes: [nodeId],
      nodeEffect: 'stabilize',
      ripples: [createRipple(nodeId, 'success')],
      status: 'success',
      summary: `${labelFromNodeId(nodeId)} completed successfully.`,
    }));
  }

  step += 1;
  onStep(createExecutionHistoryEntry({
    step,
    phase: EXECUTION_PHASES.COMPLETE,
    activeNodeId: null,
    activeEdgeId: null,
    completedNodes: order,
    nodeEffect: null,
    status: 'complete',
    summary: 'Workflow execution completed successfully.',
  }));
  await delay(PHASE_DURATIONS.complete, signal);
  onComplete?.();
};

const delay = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

export { EXECUTION_PHASES };
