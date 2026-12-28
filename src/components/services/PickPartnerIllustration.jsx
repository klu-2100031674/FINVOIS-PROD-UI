/** Three business-owner profile cards with the middle one picked. Decorative only. */
const Person = ({ x, y, scale = 1, skin, hair, shirt }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle r="26" fill="#ede9fe" />
    <path d="M-17 19.5a17 15 0 0 1 34 0A26 26 0 0 1 -17 19.5Z" fill={shirt} />
    <rect x="-4" y="2" width="8" height="8" rx="3" fill={skin} />
    <circle cy="-4" r="10" fill={skin} />
    <path d="M-11 -4a11 11 0 0 1 22 0c-4 0 -7 -2 -9 -5c-3 3 -8 5 -13 5Z" fill={hair} />
  </g>
);

const PickPartnerIllustration = ({ className }) => (
  <svg viewBox="0 0 320 220" className={className} aria-hidden="true" focusable="false">
    <ellipse cx="160" cy="112" rx="150" ry="96" fill="#f3e8ff" />

    <g transform="rotate(-7 72 116)">
      <rect x="26" y="62" width="92" height="112" rx="12" fill="#fff" stroke="#ddd6fe" strokeWidth="2" />
      <Person x={72} y={100} scale={0.85} skin="#e0a47c" hair="#1f2937" shirt="#94a3b8" />
      <rect x="46" y="136" width="52" height="7" rx="3.5" fill="#ddd6fe" />
      <rect x="54" y="150" width="36" height="6" rx="3" fill="#ede9fe" />
    </g>

    <g transform="rotate(7 248 116)">
      <rect x="202" y="62" width="92" height="112" rx="12" fill="#fff" stroke="#ddd6fe" strokeWidth="2" />
      <Person x={248} y={100} scale={0.85} skin="#f0bf98" hair="#78350f" shirt="#38bdf8" />
      <rect x="222" y="136" width="52" height="7" rx="3.5" fill="#ddd6fe" />
      <rect x="230" y="150" width="36" height="6" rx="3" fill="#ede9fe" />
    </g>

    <rect x="104" y="36" width="112" height="146" rx="14" fill="#fff" stroke="#7e22ce" strokeWidth="3" />
    <Person x={160} y={84} scale={1.15} skin="#c98a5e" hair="#111827" shirt="#7e22ce" />
    <rect x="126" y="126" width="68" height="8" rx="4" fill="#c4b5fd" />
    <rect x="136" y="141" width="48" height="6" rx="3" fill="#ede9fe" />
    <rect x="130" y="156" width="60" height="14" rx="7" fill="#7e22ce" />

    <circle cx="214" cy="38" r="15" fill="#22c55e" stroke="#fff" strokeWidth="3" />
    <path d="M207 38l5 5 9-10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

    <path d="M180 162l0 30 8-7 6 13 7-3-6-13 11-1Z" fill="#111827" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
  </svg>
);

export default PickPartnerIllustration;
