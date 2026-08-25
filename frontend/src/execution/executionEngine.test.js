import { createExecutionHistoryEntry } from './executionEngine';

describe('execution history snapshots', () => {
  it('stores the active node, edge, and status for a checkpoint', () => {
    const snapshot = createExecutionHistoryEntry({
      step: 2,
      phase: 'flowing',
      activeNodeId: 'input-node',
      activeEdgeId: 'input-llm',
      completedNodes: ['input-node'],
      nodeEffect: 'pulse',
      status: 'running',
      summary: 'Input node is running',
    });

    expect(snapshot.step).toBe(2);
    expect(snapshot.activeNodeId).toBe('input-node');
    expect(snapshot.activeEdgeId).toBe('input-llm');
    expect(snapshot.completedNodes).toEqual(['input-node']);
    expect(snapshot.status).toBe('running');
    expect(snapshot.summary).toContain('Input');
  });
});
