import { getBezierPath } from 'reactflow';

export const EnergyEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  data = {},
}) => {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isActive = data?.isActive;
  const isFlowing = data?.isFlowing;

  return (
    <g className={`energy-edge ${isActive ? 'is-active' : ''} ${isFlowing ? 'is-flowing' : ''}`}>
      <defs>
        <linearGradient id={`energy-${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity={isActive ? 0.4 : 0.1} />
          <stop offset="45%" stopColor="#A78BFA" stopOpacity={isActive ? 1 : 0.95} />
          <stop offset="100%" stopColor="#34D399" stopOpacity={isActive ? 0.6 : 0.25} />
        </linearGradient>
        <filter id={`glow-${id}`}>
          <feGaussianBlur stdDeviation={isActive ? 4 : 2} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path className="energy-stream-shadow" d={edgePath} />
      <path
        className="energy-stream"
        d={edgePath}
        style={{ ...style, stroke: `url(#energy-${id})`, filter: `url(#glow-${id})` }}
      />
      <circle r={isActive ? 5 : 4} className="energy-particle">
        <animateMotion
          dur={isActive ? '1.4s' : '2.8s'}
          repeatCount="indefinite"
          path={edgePath}
        />
      </circle>
      <circle r={isActive ? 3.5 : 2.5} className="energy-particle energy-particle-secondary">
        <animateMotion
          dur={isActive ? '1.8s' : '3.6s'}
          repeatCount="indefinite"
          path={edgePath}
          begin="0.8s"
        />
      </circle>
      {isActive && (
        <>
          <circle r="3" className="energy-particle energy-particle-burst">
            <animateMotion dur="1s" repeatCount="indefinite" path={edgePath} begin="0.2s" />
          </circle>
          <circle r="2" className="energy-particle energy-particle-burst">
            <animateMotion dur="1s" repeatCount="indefinite" path={edgePath} begin="0.5s" />
          </circle>
        </>
      )}
    </g>
  );
};
