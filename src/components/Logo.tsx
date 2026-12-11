export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className="logo-mark">
      <g transform="translate(256 262) scale(0.92) translate(-256 -262)">
        <path d="M256 150 L256 380" stroke="currentColor" strokeWidth="30" strokeLinecap="round" />
        <path d="M256 150 C 210 128, 150 124, 112 136 L112 362 C 150 350, 210 354, 256 380" fill="none" stroke="currentColor" strokeWidth="30" strokeLinejoin="round" />
        <path d="M256 150 L400 112 L400 340 L256 380" fill="currentColor" stroke="currentColor" strokeWidth="30" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }}>
      <LogoMark size={size * 1.15} />
      <span>
        The <em>Angle</em>
      </span>
    </span>
  );
}
