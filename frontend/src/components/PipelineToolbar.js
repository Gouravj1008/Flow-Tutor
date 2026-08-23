import { DraggableNode } from './DraggableNode';
import { getNodesByCategory, getRegisteredNodes, NODE_CATEGORIES } from '../nodes/nodeRegistry';

export const PipelineToolbar = () => {
  const groupedNodes = getNodesByCategory();
  const nodeCount = getRegisteredNodes().length;

  return (
    <aside className="node-library">
      <div className="library-header">
        <div>
          <span className="eyebrow">Entity Registry</span>
          <h2>Intelligence Entities</h2>
        </div>
        <span className="library-count">{nodeCount}</span>
      </div>
      <p className="library-hint">
        Each entity has its own visual identity, motion, and self-explaining behavior.
      </p>
      <div className="library-grid registry-grid">
        {Object.keys(NODE_CATEGORIES).map((category) => (
          <section className="registry-category" key={category}>
            <div className="category-heading">
              <span style={{ '--category-color': NODE_CATEGORIES[category].color }}>
                {category}
              </span>
              <small>{NODE_CATEGORIES[category].language}</small>
            </div>
            {(groupedNodes[category] || []).map((node) => (
              <DraggableNode key={node.type} node={node} />
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
};
