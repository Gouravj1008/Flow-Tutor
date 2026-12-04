import {
  Bot,
  Database,
  GitBranch,
  Globe2,
  LogIn,
  LogOut,
  MessageSquareMore,
  Sparkles,
  Type,
} from 'lucide-react';

export const NODE_CATEGORIES = {
  AI: { label: 'AI', color: '#A855F7', language: 'model and agent steps' },
  Data: { label: 'Data', color: '#22D3EE', language: 'storage and transformation' },
  Communication: { label: 'Communication', color: '#EC4899', language: 'messaging outputs' },
  Logic: { label: 'Logic', color: '#22C55E', language: 'branching and validation' },
  Automation: { label: 'Automation', color: '#6366F1', language: 'external systems' },
};

export const NodeRegistry = {};

const DEFAULT_ANALYTICS = {
  executions: 0,
  successRate: 100,
  lastRunStatus: 'Idle',
  confidence: 100,
  activity: 0,
  performance: 100,
  dependencies: 0,
  lastExecution: 'Never',
};

export const registerNode = (schema) => {
  if (!schema?.type) {
    throw new Error('registerNode requires a unique type.');
  }

  NodeRegistry[schema.type] = {
    status: 'Ready',
    fields: [],
    inputs: [],
    outputs: [],
    badges: [],
    validation: [],
    metadata: {},
    ...schema,
    analytics: {
      ...DEFAULT_ANALYTICS,
      ...(schema.analytics || {}),
    },
  };

  return NodeRegistry[schema.type];
};

export const getNodeSchema = (type) => NodeRegistry[type];

export const getRegisteredNodes = () => Object.values(NodeRegistry);

export const getNodesByCategory = () =>
  getRegisteredNodes().reduce((groups, node) => {
    groups[node.category] = groups[node.category] || [];
    groups[node.category].push(node);
    return groups;
  }, {});

export const createReactFlowNodeTypes = (NodeComponent, overrides = {}) =>
  Object.keys(NodeRegistry).reduce((nodeTypes, type) => {
    nodeTypes[type] = overrides[type] || NodeComponent;
    return nodeTypes;
  }, {});

registerNode({
  type: 'input',
  title: 'Input',
  icon: LogIn,
  category: 'Data',
  color: '#6366F1',
  description: 'Accepts workflow input values.',
  inputs: [],
  outputs: ['value'],
  fields: [
    { name: 'inputName', label: 'Name', defaultValue: (id) => id.replace('input-', 'input_') },
    { name: 'value', label: 'Text value', type: 'textarea', defaultValue: '' },
    {
      name: 'inputType',
      label: 'Type',
      type: 'select',
      defaultValue: 'Text',
      options: [
        { label: 'Text', value: 'Text' },
        { label: 'File', value: 'File' },
        { label: 'JSON', value: 'JSON' },
      ],
    },
  ],
  badges: ['Source'],
  metadata: { owner: 'Runtime', tier: 'Core' },
  analytics: { executions: 1240, successRate: 99, lastRunStatus: 'Healthy' },
});

registerNode({
  type: 'llm',
  title: 'LLM',
  icon: Sparkles,
  category: 'AI',
  color: '#8B5CF6',
  description: 'Generates responses from system and prompt context.',
  inputs: ['system', 'prompt'],
  outputs: ['response'],
  fields: [
    { name: 'systemPrompt', label: 'System prompt', type: 'textarea', defaultValue: '' },
    { name: 'temperature', label: 'Temperature', type: 'number', defaultValue: '0.7' },
    { name: 'maxTokens', label: 'Max tokens', type: 'number', defaultValue: '512' },
  ],
  badges: ['AI', 'Model'],
  metadata: { model: 'Local Qwen', latency: 'llama.cpp' },
  analytics: { executions: 812, successRate: 96, lastRunStatus: 'Healthy' },
});

registerNode({
  type: 'output',
  title: 'Output',
  icon: LogOut,
  category: 'Data',
  color: '#22C55E',
  description: 'Returns the final workflow result.',
  inputs: ['value'],
  outputs: [],
  fields: [
    { name: 'outputName', label: 'Name', defaultValue: (id) => id.replace('output-', 'output_') },
    {
      name: 'outputType',
      label: 'Type',
      type: 'select',
      defaultValue: 'Text',
      options: [
        { label: 'Text', value: 'Text' },
        { label: 'Image', value: 'Image' },
        { label: 'JSON', value: 'JSON' },
      ],
    },
  ],
  badges: ['Final'],
  metadata: { destination: 'Client', tier: 'Core' },
  analytics: { executions: 1214, successRate: 99, lastRunStatus: 'Healthy' },
});

registerNode({
  type: 'text',
  title: 'Prompt Template',
  icon: Type,
  category: 'Data',
  color: '#38BDF8',
  description: 'An intelligent prompt template that discovers its own variables.',
  inputs: [],
  outputs: ['text'],
  dynamicInputs: true,
  fields: [
    {
      name: 'text',
      label: 'Template',
      type: 'promptTemplate',
      defaultValue:
        'Hello {{customerName}},\n\nYour order {{orderId}} has shipped.\n\nThank you for shopping with us.',
    },
  ],
  badges: ['Template', 'Variables', 'Prompt'],
  metadata: { format: 'String', reusable: 'Yes', mode: 'Dynamic' },
  analytics: { executions: 684, successRate: 98, lastRunStatus: 'Healthy', confidence: 97, activity: 55, performance: 92, dependencies: 0, lastExecution: '2m ago' },
  preview: ['variables', 'compose', 'text'],
});

registerNode({
  type: 'apiGateway',
  title: 'API Gateway Portal',
  icon: Globe2,
  category: 'Automation',
  color: '#3B82F6',
  description: 'Sends requests to external systems and returns their responses.',
  hero: true,
  inputs: ['request'],
  outputs: ['response', 'error'],
  fields: [
    {
      name: 'method',
      label: 'Method',
      type: 'select',
      defaultValue: 'POST',
      options: [
        { label: 'GET', value: 'GET' },
        { label: 'POST', value: 'POST' },
        { label: 'PUT', value: 'PUT' },
      ],
    },
    { name: 'endpoint', label: 'Endpoint', defaultValue: '/v1/workflows/run' },
  ],
  badges: ['Gateway', 'Auth'],
  validation: ['Requires endpoint', 'Requires method'],
  metadata: { throughput: '4.3k req', auth: 'Bearer', retries: '3' },
  analytics: { executions: 4300, successRate: 97, lastRunStatus: 'Healthy', confidence: 94, activity: 88, performance: 91, dependencies: 3, lastExecution: '18s ago' },
  preview: ['in', 'api', 'out'],
});

registerNode({
  type: 'vectorMemory',
  title: 'Vector Memory Core',
  icon: Database,
  category: 'Data',
  color: '#22D3EE',
  description: 'Stores embeddings and retrieves relevant context.',
  hero: true,
  inputs: ['embedding', 'query'],
  outputs: ['matches'],
  fields: [
    { name: 'indexName', label: 'Index', defaultValue: 'customer_knowledge' },
    { name: 'topK', label: 'Top K', type: 'number', defaultValue: '5' },
  ],
  badges: ['RAG', 'Embeddings'],
  validation: ['Requires index', 'topK must be positive'],
  metadata: { retrieval: 'active', dimensions: '1536', metric: 'Cosine' },
  analytics: { executions: 2315, successRate: 94, lastRunStatus: 'Degraded', confidence: 87, activity: 72, performance: 78, dependencies: 2, lastExecution: '42s ago' },
  preview: ['query', 'search', 'rank'],
});

registerNode({
  type: 'agentOrchestrator',
  title: 'Agent Orchestrator',
  icon: Bot,
  category: 'AI',
  color: '#A855F7',
  description: 'A command center coordinating multiple active agents.',
  inputs: ['task', 'context', 'tools'],
  outputs: ['plan', 'handoff', 'result'],
  fields: [
    { name: 'agentCount', label: 'Agents', type: 'number', defaultValue: '4' },
    {
      name: 'routingMode',
      label: 'Routing',
      type: 'select',
      defaultValue: 'Dynamic',
      options: [
        { label: 'Dynamic', value: 'Dynamic' },
        { label: 'Sequential', value: 'Sequential' },
        { label: 'Parallel', value: 'Parallel' },
      ],
    },
  ],
  badges: ['Hero', 'Multi-agent', 'Router'],
  validation: ['Requires at least one agent', 'Requires routing mode'],
  metadata: { agents: '4 active', delegation: '7 paths', routing: 'Dynamic', memory: 'Shared' },
  analytics: { executions: 1568, successRate: 92, lastRunStatus: 'Running', confidence: 91, activity: 96, performance: 86, dependencies: 7, lastExecution: 'Now' },
  hero: true,
  preview: ['task', 'agents', 'route', 'result'],
  custom: { chips: ['Planner', 'Researcher', 'Coder', 'Reviewer'] },
});

registerNode({
  type: 'communicationHub',
  title: 'Communication Nexus',
  icon: MessageSquareMore,
  category: 'Communication',
  color: '#EC4899',
  description: 'Unified messaging center orchestrating email, Slack, and SMS channels.',
  hero: true,
  inputs: ['message', 'audience'],
  outputs: ['email', 'slack', 'sms', 'status'],
  fields: [
    { name: 'recipient', label: 'Recipient', defaultValue: 'team@example.com' },
    { name: 'subject', label: 'Subject', defaultValue: 'Workflow update' },
  ],
  badges: ['Email', 'Slack', 'SMS'],
  validation: ['Requires recipient', 'Requires subject'],
  metadata: { channels: '4 live', rateLimit: '100/min' },
  analytics: { executions: 904, successRate: 98, lastRunStatus: 'Healthy', confidence: 96, activity: 68, performance: 94, dependencies: 4, lastExecution: '1m ago' },
  preview: ['message', 'send', 'status'],
});

registerNode({
  type: 'decisionEngine',
  title: 'Decision Engine',
  icon: GitBranch,
  category: 'Logic',
  color: '#22C55E',
  description: 'Evaluates conditions and branches into visible alternate futures.',
  hero: true,
  inputs: ['input'],
  outputs: ['then', 'else', 'fallback'],
  fields: [{ name: 'condition', label: 'IF', defaultValue: 'score >= 0.8' }],
  badges: ['IF', 'THEN', 'ELSE'],
  validation: ['Requires condition expression'],
  metadata: { branches: '3', mode: 'Deterministic' },
  analytics: { executions: 1760, successRate: 95, lastRunStatus: 'Healthy', confidence: 93, activity: 74, performance: 89, dependencies: 3, lastExecution: '27s ago' },
  preview: ['if', 'then', 'else'],
  custom: { decision: { if: 'score >= 0.8', then: 'Approve', else: 'Review' } },
});
