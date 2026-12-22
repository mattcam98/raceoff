/** The RaceOff wordmark: slanted ink letters beside a chequered flag. */
export function Logo({ size = 'm' }: { size?: 's' | 'm' | 'l' }) {
  return (
    <div className={`logo logo--${size}`} role="img" aria-label="RaceOff">
      <svg className="logo__flag" viewBox="0 0 40 40" aria-hidden>
        <path d="M6 4 V38" stroke="#231f2b" strokeWidth="4" strokeLinecap="round" />
        <path d="M7 5 Q20 1 34 6 V24 Q20 19 7 23 Z" fill="#fff5e1" stroke="#231f2b" strokeWidth="2.4" strokeLinejoin="round" />
        <g fill="#231f2b">
          <rect x="7" y="5" width="6.5" height="6" />
          <rect x="20" y="4.5" width="6.5" height="6" />
          <rect x="13.5" y="11" width="6.5" height="6" />
          <rect x="27" y="11" width="6.5" height="6.5" />
          <rect x="7" y="17" width="6.5" height="6" />
          <rect x="20" y="17" width="6.5" height="5" />
        </g>
      </svg>
      <span className="logo__word">RaceOff</span>
    </div>
  );
}
