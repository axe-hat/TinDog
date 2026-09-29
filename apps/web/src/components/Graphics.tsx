// Self-contained inline SVG artwork so the landing page never relies on
// external image hosts (that was exactly why the original page looked blank).

export function PhoneMock() {
  return (
    <svg viewBox="0 0 300 600" width="100%" style={{ maxWidth: 280 }} role="img" aria-label="TinDog app preview on a phone">
      <defs>
        <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4c68" />
          <stop offset="1" stopColor="#ff8a5b" />
        </linearGradient>
        <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#00bfff" />
          <stop offset="1" stopColor="#5b7cfa" />
        </linearGradient>
      </defs>
      <rect x="20" y="10" width="260" height="580" rx="40" fill="#1c1c22" />
      <rect x="30" y="20" width="240" height="560" rx="32" fill="#fff" />
      <rect x="30" y="20" width="240" height="90" rx="32" fill="url(#screen)" />
      <text x="150" y="72" textAnchor="middle" fill="#fff" fontFamily="sans-serif" fontWeight="800" fontSize="24">🐾 TinDog</text>
      {/* swipe card */}
      <rect x="52" y="130" width="196" height="300" rx="22" fill="url(#card)" />
      <circle cx="150" cy="230" r="54" fill="#fff" opacity="0.15" />
      <text x="150" y="252" textAnchor="middle" fontSize="70">🐶</text>
      <rect x="52" y="360" width="196" height="70" rx="0" fill="rgba(0,0,0,0.35)" />
      <text x="70" y="392" fill="#fff" fontFamily="sans-serif" fontWeight="800" fontSize="20">Rex, 4</text>
      <text x="70" y="414" fill="#fff" fontFamily="sans-serif" fontSize="13" opacity="0.9">German Shepherd · Chicago</text>
      {/* action buttons */}
      <circle cx="105" cy="480" r="26" fill="#fff" />
      <text x="105" y="489" textAnchor="middle" fontSize="24" fill="#ff4c68">✕</text>
      <circle cx="195" cy="480" r="26" fill="#fff" />
      <text x="195" y="489" textAnchor="middle" fontSize="24" fill="#33d17a">♥</text>
    </svg>
  );
}

function LogoWord({ text }: { text: string }) {
  return (
    <svg viewBox="0 0 200 40" height="26" role="img" aria-label={text}>
      <text x="0" y="30" fontFamily="Georgia, serif" fontWeight="700" fontSize="30" fill="currentColor">
        {text}
      </text>
    </svg>
  );
}

export const PRESS = [
  <LogoWord key="tc" text="TechCrunch" />,
  <LogoWord key="ms" text="Mashable" />,
  <LogoWord key="bi" text="Bus. Insider" />,
  <LogoWord key="tnw" text="TNW" />,
];
