import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../store';

export const ExecutionOverlay = () => {
  const execution = useStore((state) => state.execution);
  const nodes = useStore((state) => state.nodes);

  if (execution.phase === 'idle') return null;

  const activeNode = nodes.find((n) => n.id === execution.activeNodeId);

  return (
    <div className={`execution-overlay phase-${execution.phase}`} aria-hidden="true">
      <AnimatePresence>
        {execution.phase === 'awakening' && (
          <motion.div
            className="ecosystem-awakening"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <span className="awakening-ring" />
            <span className="awakening-ring delay-1" />
            <span className="awakening-ring delay-2" />
          </motion.div>
        )}
      </AnimatePresence>

      {activeNode && execution.nodeEffect === 'split' && (
        <motion.div
          className="decision-futures"
          style={{
            left: activeNode.position.x + 140,
            top: activeNode.position.y + 80,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <span className="future-branch then">Approved Future</span>
          <span className="future-branch else">Review Future</span>
        </motion.div>
      )}

      <div className="field-particles">
        {Array.from({ length: 24 }).map((_, i) => (
          <span key={i} className="ambient-particle" style={{ '--i': i }} />
        ))}
      </div>
    </div>
  );
};
