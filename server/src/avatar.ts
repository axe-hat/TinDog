// Deterministic, self-contained SVG dog-avatar generator.
// Produces a cute cartoon dog face as a data URI so the app never depends on
// external image hosts. The look is seeded by the dog's name so it is stable.

const PALETTES: Array<{ coat: string; coatDark: string; bg1: string; bg2: string }> = [
  { coat: "#c98a52", coatDark: "#a86c38", bg1: "#ff4c68", bg2: "#ff8a5b" }, // golden
  { coat: "#5a4635", coatDark: "#3f3025", bg1: "#00bfff", bg2: "#5b7cfa" }, // chocolate
  { coat: "#e9e3da", coatDark: "#c9c1b4", bg1: "#8a5bff", bg2: "#ff5bd0" }, // cream
  { coat: "#3a3a3f", coatDark: "#26262a", bg1: "#ffb84c", bg2: "#ff4c68" }, // black
  { coat: "#d8b48a", coatDark: "#b8926a", bg1: "#22c1c3", bg2: "#4bd07d" }, // fawn
  { coat: "#9a9aa2", coatDark: "#75757d", bg1: "#ff4c68", bg2: "#8a5bff" }, // grey
];

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function dogAvatarSvg(seed: string): string {
  const h = hashString(seed);
  const p = PALETTES[h % PALETTES.length];
  const floppy = h % 2 === 0; // floppy vs pointy ears
  const tongue = h % 3 === 0;
  const spot = (h >> 3) % 2 === 0;

  const ears = floppy
    ? `<ellipse cx="46" cy="120" rx="26" ry="42" fill="${p.coatDark}" transform="rotate(-18 46 120)"/>
       <ellipse cx="174" cy="120" rx="26" ry="42" fill="${p.coatDark}" transform="rotate(18 174 120)"/>`
    : `<path d="M52 118 L34 44 L86 92 Z" fill="${p.coatDark}"/>
       <path d="M168 118 L186 44 L134 92 Z" fill="${p.coatDark}"/>`;

  const spotEl = spot
    ? `<ellipse cx="72" cy="118" rx="26" ry="30" fill="${p.coatDark}" opacity="0.55"/>`
    : "";

  const tongueEl = tongue
    ? `<path d="M100 168 q0 26 12 30 q12 -4 12 -30 Z" fill="#ff6b8a"/>`
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${p.bg1}"/>
      <stop offset="1" stop-color="${p.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="220" height="220" fill="url(#bg)"/>
  ${ears}
  <ellipse cx="110" cy="120" rx="70" ry="66" fill="${p.coat}"/>
  ${spotEl}
  <ellipse cx="110" cy="150" rx="42" ry="34" fill="${p.coat}" filter="brightness(1.1)"/>
  <circle cx="86" cy="112" r="9" fill="#2b2b2b"/>
  <circle cx="134" cy="112" r="9" fill="#2b2b2b"/>
  <circle cx="83" cy="109" r="3" fill="#fff"/>
  <circle cx="131" cy="109" r="3" fill="#fff"/>
  <ellipse cx="110" cy="146" rx="14" ry="10" fill="#2b2b2b"/>
  <path d="M110 156 v10" stroke="#2b2b2b" stroke-width="4" stroke-linecap="round"/>
  <path d="M110 166 q-14 0 -18 -8 M110 166 q14 0 18 -8" stroke="#2b2b2b" stroke-width="4" fill="none" stroke-linecap="round"/>
  ${tongueEl}
</svg>`;

  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
