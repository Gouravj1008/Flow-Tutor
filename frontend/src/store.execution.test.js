import { useStore } from './store';
import { executePipeline } from './api/pipelineApi';

jest.mock('./api/pipelineApi', () => ({ executePipeline: jest.fn() }));

const graphNodes = [
  { id: 'input-1', type: 'input', data: { nodeType: 'input' } },
  { id: 'llm-1', type: 'llm', data: { nodeType: 'llm' } },
  { id: 'output-1', type: 'output', data: { nodeType: 'output' } },
];

const resetExecution = () => useStore.setState({
  nodes: graphNodes,
  edges: [],
  execution: { phase: 'idle', status: 'idle', isRunning: false, nodeResults: {} },
  executionHistory: [],
  history: [],
  currentHistoryIndex: -1,
  isTimeTraveling: false,
  lastLiveExecution: {},
});

describe('workflow execution state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetExecution();
  });

  it('records loading, successful results, and execution history', async () => {
    executePipeline.mockResolvedValue({
      status: 'completed',
      execution_order: ['input-1', 'llm-1', 'output-1'],
      node_results: {
        'input-1': { outputs: { value: 'question' } },
        'llm-1': { outputs: { response: 'answer' } },
        'output-1': { outputs: { value: 'answer' } },
      },
    });

    const running = useStore.getState().startExecution();
    expect(useStore.getState().execution.status).toBe('running');
    expect(useStore.getState().execution.isRunning).toBe(true);
    await running;

    const state = useStore.getState();
    expect(state.execution.status).toBe('complete');
    expect(state.execution.isRunning).toBe(false);
    expect(state.execution.nodeResults['output-1'].outputs.value).toBe('answer');
    expect(state.executionHistory.at(-1).phase).toBe('complete');
    expect(state.history).toEqual(state.executionHistory);
  });

  it('shows backend failures and the failed node', async () => {
    executePipeline.mockRejectedValue(Object.assign(new Error('Local model unavailable.'), { nodeId: 'llm-1' }));
    await useStore.getState().startExecution();
    const state = useStore.getState();
    expect(state.execution.status).toBe('failed');
    expect(state.execution.isRunning).toBe(false);
    expect(state.execution.failedNodeId).toBe('llm-1');
    expect(state.execution.error).toBe('Local model unavailable.');
    expect(state.executionHistory.at(-1).phase).toBe('failed');
  });

  it('marks a request stopped when Stop aborts it', async () => {
    let rejectRequest;
    executePipeline.mockImplementation(() => new Promise((_, reject) => { rejectRequest = reject; }));
    const running = useStore.getState().startExecution();
    await Promise.resolve();
    useStore.getState().stopExecution();
    expect(useStore.getState().execution.status).toBe('stopped');
    expect(useStore.getState().execution.isRunning).toBe(false);
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    rejectRequest(abort);
    await running;
    expect(useStore.getState().execution.status).toBe('stopped');
  });
});
