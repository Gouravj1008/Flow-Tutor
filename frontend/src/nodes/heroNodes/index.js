import { motion } from 'framer-motion';

export const AgentOrchestratorVisual = ({ isExecuting, color }) => (
  <div className="hero-visual agent-orchestrator-visual" style={{ '--node-color': color }}>
    <motion.div
      className="neural-hub"
      animate={isExecuting ? { scale: [1, 1.08, 1], opacity: [0.9, 1, 0.9] } : {}}
      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
    >
      <span className="hub-core" />
      <svg viewBox="0 0 120 120" className="delegation-paths" aria-hidden="true">
        {[0, 60, 120, 180, 240, 300].map((angle, i) => {
          const x2 = 60 + 42 * Math.cos((angle * Math.PI) / 180);
          const y2 = 60 + 42 * Math.sin((angle * Math.PI) / 180);
          return (
            <line
              key={angle}
              x1="60"
              y1="60"
              x2={x2}
              y2={y2}
              stroke={color}
              strokeWidth="1.5"
              strokeOpacity={isExecuting ? 0.8 : 0.4}
              className={isExecuting ? 'delegation-line-active' : ''}
              style={{ animationDelay: `${i * 0.2}s` }}
            />
          );
        })}
      </svg>
      {['Planner', 'Research', 'Coder', 'Review'].map((agent, i) => (
        <motion.span
          key={agent}
          className="delegation-agent"
          style={{ '--i': i }}
          animate={isExecuting ? { scale: [1, 1.2, 1] } : {}}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }}
          title={agent}
        />
      ))}
    </motion.div>
    <div className="thought-stream" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} style={{ '--i': i }} />
      ))}
    </div>
  </div>
);

export const VectorMemoryVisual = ({ isExecuting, color }) => (
  <div className="hero-visual vector-memory-visual" style={{ '--node-color': color }}>
    <div className="crystal-cluster" aria-hidden="true">
      {Array.from({ length: 7 }).map((_, i) => (
        <motion.span
          key={i}
          className="memory-crystal"
          style={{ '--i': i }}
          animate={
            isExecuting
              ? { opacity: [0.4, 1, 0.4], scale: [0.85, 1.1, 0.85] }
              : { opacity: [0.5, 0.8, 0.5], scale: [0.9, 1, 0.9] }
          }
          transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </div>
    <div className="memory-particles" aria-hidden="true">
      {Array.from({ length: 12 }).map((_, i) => (
        <span key={i} className="memory-particle" style={{ '--i': i }} />
      ))}
    </div>
    <motion.div
      className="retrieval-pulse"
      animate={isExecuting ? { scale: [0.8, 1.4], opacity: [0.6, 0] } : { opacity: 0 }}
      transition={{ duration: 1.8, repeat: Infinity }}
    />
  </div>
);

export const ApiGatewayVisual = ({ isExecuting, color }) => (
  <div className="hero-visual api-gateway-visual" style={{ '--node-color': color }}>
    <motion.div
      className="portal-ring outer"
      animate={{ rotate: 360 }}
      transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
    />
    <motion.div
      className="portal-ring inner"
      animate={{ rotate: -360 }}
      transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
    />
    <motion.div
      className="portal-core"
      animate={isExecuting ? { scale: [1, 1.15, 1], boxShadow: ['0 0 20px var(--node-color)', '0 0 50px var(--node-color)', '0 0 20px var(--node-color)'] } : {}}
      transition={{ duration: 1.4, repeat: Infinity }}
    />
    {isExecuting && (
      <div className="request-flow" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <motion.span
            key={i}
            className="request-packet"
            initial={{ x: -40, opacity: 0 }}
            animate={{ x: 40, opacity: [0, 1, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }}
          />
        ))}
      </div>
    )}
  </div>
);

export const DecisionEngineVisual = ({ isExecuting, color }) => (
  <div className="hero-visual decision-engine-visual" style={{ '--node-color': color }}>
    <svg viewBox="0 0 200 100" className="branch-structure" aria-hidden="true">
      <motion.path
        d="M 20 50 L 80 50"
        stroke={color}
        strokeWidth="2"
        fill="none"
        animate={isExecuting ? { strokeOpacity: [0.3, 1, 0.3] } : {}}
        transition={{ duration: 1.5, repeat: Infinity }}
      />
      <motion.path
        d="M 80 50 L 140 25"
        stroke="#22C55E"
        strokeWidth="2"
        fill="none"
        strokeDasharray="4 4"
        animate={isExecuting ? { strokeOpacity: [0.2, 0.9, 0.2] } : { strokeOpacity: 0.4 }}
        transition={{ duration: 1.5, repeat: Infinity, delay: 0.3 }}
      />
      <motion.path
        d="M 80 50 L 140 75"
        stroke="#F59E0B"
        strokeWidth="2"
        fill="none"
        strokeDasharray="4 4"
        animate={isExecuting ? { strokeOpacity: [0.2, 0.9, 0.2] } : { strokeOpacity: 0.4 }}
        transition={{ duration: 1.5, repeat: Infinity, delay: 0.6 }}
      />
      <circle cx="80" cy="50" r="8" fill={color} opacity="0.8" />
      <text x="148" y="28" fill="#86EFAC" fontSize="9" fontWeight="bold">THEN</text>
      <text x="148" y="78" fill="#FCD34D" fontSize="9" fontWeight="bold">ELSE</text>
    </svg>
    {isExecuting && (
      <div className="future-split" aria-hidden="true">
        <motion.span className="future-path then" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity }} />
        <motion.span className="future-path else" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.6 }} />
      </div>
    )}
  </div>
);

export const CommunicationNexusVisual = ({ isExecuting, color }) => (
  <div className="hero-visual communication-nexus-visual" style={{ '--node-color': color }}>
    <div className="nexus-core" />
    {['email', 'slack', 'sms'].map((channel, i) => (
      <motion.div
        key={channel}
        className={`signal-channel channel-${channel}`}
        style={{ '--i': i }}
        animate={
          isExecuting
            ? { scale: [1, 1.3, 1], opacity: [0.5, 1, 0.5] }
            : { opacity: [0.4, 0.7, 0.4] }
        }
        transition={{ duration: 2, repeat: Infinity, delay: i * 0.4 }}
      />
    ))}
    <div className="signal-waves" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, i) => (
        <motion.span
          key={i}
          className="signal-wave-ring"
          animate={{ scale: [0.5, 2.5], opacity: [0.8, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, delay: i * 0.7 }}
        />
      ))}
    </div>
  </div>
);

export const HERO_VISUALS = {
  agentOrchestrator: AgentOrchestratorVisual,
  vectorMemory: VectorMemoryVisual,
  apiGateway: ApiGatewayVisual,
  decisionEngine: DecisionEngineVisual,
  communicationHub: CommunicationNexusVisual,
};

export const getHeroVisual = (type) => HERO_VISUALS[type] || null;
