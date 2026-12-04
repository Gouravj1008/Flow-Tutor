import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ReactFlowProvider } from 'reactflow';
import { BaseNode } from './baseNode';
import { TextNode } from './TextNode';
import { createReactFlowNodeTypes, getRegisteredNodes } from './nodeRegistry';
import { useStore } from '../store';

const makeNode = (schema) => ({
  id: `${schema.type}-test`,
  type: schema.type,
  position: { x: 0, y: 0 },
  data: { id: `${schema.type}-test`, nodeType: schema.type },
});

describe('registered workflow nodes', () => {
  afterEach(cleanup);

  it('registers a canvas component for every registered type', () => {
    const types = createReactFlowNodeTypes(BaseNode, { text: () => null });
    expect(Object.keys(types).sort()).toEqual(getRegisteredNodes().map((node) => node.type).sort());
    expect(types.text).not.toBe(BaseNode);
  });

  it.each(getRegisteredNodes())('$type renders its schema fields and handle IDs', (schema) => {
    const node = makeNode(schema);
    useStore.setState({
      nodes: [node],
      edges: [],
      execution: schema.type === 'output' || schema.type === 'text'
        ? { phase: 'complete', status: 'complete', isRunning: false, completedNodes: [node.id], nodeResults: { [node.id]: { outputs: schema.type === 'output' ? { value: 'visible answer' } : { text: 'rendered preview' } } } }
        : schema.type === 'vectorMemory'
          ? { phase: 'complete', status: 'complete', isRunning: false, completedNodes: [node.id], nodeResults: { [node.id]: { status: 'success', outputs: { matches: [{ id: 4, text: 'A cat is resting.', score: 0.91 }] } } } }
        : schema.type === 'decisionEngine'
          ? { phase: 'complete', status: 'complete', isRunning: false, completedNodes: [node.id], nodeResults: { [node.id]: { status: 'success', branch: 'then', outputs: { then: '0.9' } } } }
        : { phase: 'idle', status: 'idle', isRunning: false, completedNodes: [], nodeResults: {} },
    });
    const { container } = render(
      <ReactFlowProvider>
        {schema.type === 'text'
          ? <TextNode id={node.id} data={node.data} />
          : <BaseNode id={node.id} data={node.data} type={node.type} />}
      </ReactFlowProvider>
    );

    if (schema.type === 'text') {
      expect(screen.getByText('rendered preview')).toBeInTheDocument();
      expect(container.querySelector('.prompt-template-textarea')).toBeInTheDocument();
      ['customerName', 'orderId'].forEach((port) => {
        expect(container.querySelector(`[data-handleid="${node.id}-${port}"]`)).toBeInTheDocument();
      });
      fireEvent.change(container.querySelector('.prompt-template-textarea'), {
        target: { value: 'Welcome {{person}}' },
      });
      expect(useStore.getState().nodes[0].data.text).toBe('Welcome {{person}}');
      expect(useStore.getState().nodes[0].data.variables).toEqual(['person']);
      return;
    }

    schema.fields.forEach((field) => expect(screen.getByLabelText(field.label)).toBeInTheDocument());
    if (schema.type === 'output') {
      expect(screen.getByText('visible answer')).toBeInTheDocument();
    }
    if (schema.type === 'decisionEngine') {
      expect(screen.getByText('Selected branch: then')).toBeInTheDocument();
    }
    if (schema.type === 'vectorMemory') {
      expect(screen.getByText(/A cat is resting/)).toBeInTheDocument();
    }
    schema.inputs.forEach((port) => {
      expect(container.querySelector(`[data-handleid="${node.id}-${port}"]`)).toBeInTheDocument();
    });
    schema.outputs.forEach((port) => {
      expect(container.querySelector(`[data-handleid="${node.id}-${port}"]`)).toBeInTheDocument();
    });

    const field = schema.fields[0];
    if (field) {
      const control = screen.getByLabelText(field.label);
      const editedValue = field.type === 'select'
        ? field.options[0].value
        : field.type === 'number'
          ? '12'
          : 'edited value';
      fireEvent.change(control, { target: { value: editedValue } });
      expect(useStore.getState().nodes[0].data[field.name]).toBe(editedValue);
    }
  });
});
