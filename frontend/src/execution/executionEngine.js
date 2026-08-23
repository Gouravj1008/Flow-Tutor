const EXECUTION_PHASES = {
  IDLE: 'idle',
  AWAKENING: 'awakening',
  FLOWING: 'flowing',
  COMPLETE: 'complete',
};

const PHASE_DURATIONS = {
  node: 1800,
  edge: 900,
  awakening: 600,
  complete: 1200,
};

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

  onStep({ phase: EXECUTION_PHASES.AWAKENING, activeNodeId: null, activeEdgeId: null, ripples: [] });
  await delay(PHASE_DURATIONS.awakening, signal);

  for (const nodeId of order) {
    if (signal?.aborted) return;

    const node = nodes.find((n) => n.id === nodeId);
    const ripple = createRipple(nodeId, 'activate');

    onStep({
      phase: EXECUTION_PHASES.FLOWING,
      activeNodeId: nodeId,
      activeEdgeId: null,
      ripples: [ripple],
      nodeEffect: node?.type === 'decisionEngine' ? 'split' : 'pulse',
    });

    await delay(PHASE_DURATIONS.node, signal);

    const outgoing = edgeMap[nodeId] || [];
    for (const edge of outgoing) {
      if (signal?.aborted) return;

      onStep({
        phase: EXECUTION_PHASES.FLOWING,
        activeNodeId: nodeId,
        activeEdgeId: edge.id,
        ripples: [createRipple(nodeId, 'transfer')],
        particles: [createParticleBurst(edge.source, edge.target)],
      });

      await delay(PHASE_DURATIONS.edge, signal);
    }

    onStep({
      phase: EXECUTION_PHASES.FLOWING,
      activeNodeId: nodeId,
      activeEdgeId: null,
      ripples: [createRipple(nodeId, 'success')],
      nodeEffect: 'stabilize',
    });
  }

  onStep({ phase: EXECUTION_PHASES.COMPLETE, activeNodeId: null, activeEdgeId: null, ripples: [] });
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
