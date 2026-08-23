import { motion } from 'framer-motion';

export const DraggableNode = ({ node }) => {
  const Icon = node.icon;

  const onDragStart = (event, nodeType) => {
    const appData = { nodeType };
    event.target.style.cursor = 'grabbing';
    event.dataTransfer.setData('application/reactflow', JSON.stringify(appData));
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <motion.div
      className={`draggable-node ${node.hero ? 'is-hero' : ''}`}
      style={{ '--node-color': node.color }}
      onDragStart={(event) => onDragStart(event, node.type)}
      onDragEnd={(event) => (event.target.style.cursor = 'grab')}
      draggable
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      <span className="draggable-icon">{Icon && <Icon size={16} />}</span>
      <span className="draggable-copy">
        <strong>{node.title}</strong>
        <small>{node.explanation ? node.explanation.slice(0, 48) + '…' : node.category}</small>
      </span>
    </motion.div>
  );
};
