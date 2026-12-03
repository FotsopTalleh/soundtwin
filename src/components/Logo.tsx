/** Original mark: two overlapping rings (two listeners, one sound). */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="Soundtwin" role="img">
      <defs>
        <linearGradient id="lg" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#c9f269" />
          <stop offset="0.5" stopColor="#8ce9f3" />
          <stop offset="1" stopColor="#7b61ff" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="16" r="8.5" fill="none" stroke="url(#lg)" strokeWidth="3" />
      <circle cx="20" cy="16" r="8.5" fill="none" stroke="#fff" strokeWidth="3" opacity="0.9" />
    </svg>
  );
}

/** The paired-faces avatar used for "your twin" (anonymous until both accept). */
export function TwinAvatar({ size = 96 }: { size?: number }) {
  return (
    <div className="glow-ring grid place-items-center rounded-full bg-[#1c1c1c]" style={{ width: size, height: size }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 40 40" aria-hidden>
        <circle cx="15" cy="20" r="10" fill="none" stroke="#ff7eb6" strokeWidth="2" />
        <circle cx="25" cy="20" r="10" fill="none" stroke="#c9f269" strokeWidth="2" />
        <circle cx="12" cy="18" r="1.2" fill="#fff" />
        <circle cx="17" cy="18" r="1.2" fill="#fff" />
        <circle cx="23" cy="18" r="1.2" fill="#fff" />
        <circle cx="28" cy="18" r="1.2" fill="#fff" />
        <path d="M11.5 23 q3 3 6 0" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <path d="M22.5 23 q3 3 6 0" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}
