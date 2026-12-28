interface WavySeamProps {
  from: string;
  to: string;
  stroke?: string;
  flip?: boolean;
}

export function WavySeam({ from, to, stroke = 'rgba(243, 238, 228, 0.25)', flip = false }: WavySeamProps) {
  return (
    <div
      aria-hidden="true"
      style={{
        width: '100%',
        height: 'var(--seam-h)',
        background: from,
        lineHeight: 0,
        overflow: 'hidden',
        transform: flip ? 'scaleX(-1)' : undefined,
      }}
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <path
          d="M0,58 C180,108 320,10 540,60 C760,110 920,16 1140,64 C1280,96 1380,44 1440,56 L1440,120 L0,120 Z"
          fill={to}
        />
        <path
          d="M0,58 C180,108 320,10 540,60 C760,110 920,16 1140,64 C1280,96 1380,44 1440,56"
          fill="none"
          stroke={stroke}
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
}
