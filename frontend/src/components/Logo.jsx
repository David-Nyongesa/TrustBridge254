export default function Logo({ size = 34 }) {
  return (
    <span className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#d4a72c" />
        <path
          d="M10 40 Q32 16 54 40"
          fill="none"
          stroke="#0b1e5b"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M17 38v12M47 38v12M32 28v22"
          stroke="#0b1e5b"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <rect x="10" y="49" width="44" height="5" rx="2.5" fill="#0b1e5b" />
      </svg>
      <span>
        TrustBridge<span className="text-gold">254</span>
      </span>
    </span>
  );
}
