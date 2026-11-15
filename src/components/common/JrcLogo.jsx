export default function JrcLogo({ width = 260 }) {
  return (
    <svg
      width={width}
      viewBox="0 0 520 170"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="JRC Global Logistics"
    >
      <defs>
        <linearGradient id="jrcBlue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1673B8" />
          <stop offset="100%" stopColor="#102B50" />
        </linearGradient>
        <linearGradient id="jrcGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D5A13A" />
          <stop offset="100%" stopColor="#F2C76B" />
        </linearGradient>
      </defs>

      {/* Globe */}
      <circle cx="82" cy="76" r="61" fill="none"
        stroke="url(#jrcBlue)" strokeWidth="5" />
      <ellipse cx="82" cy="76" rx="27" ry="61"
        fill="none" stroke="#1673B8" strokeWidth="2" />
      <path d="M22 76 H142 M35 45 Q82 65 129 45 M35 107 Q82 87 129 107"
        fill="none" stroke="#1673B8" strokeWidth="2" />

      {/* Truck */}
      <path d="M35 103 H105 V132 H35 Z" fill="#102B50" />
      <path d="M105 112 H130 L145 126 V132 H105 Z" fill="#1673B8" />
      <path d="M117 116 H128 L137 126 H117 Z" fill="#EAF3FA" />
      <circle cx="57" cy="135" r="9" fill="#102B50" />
      <circle cx="57" cy="135" r="4" fill="#D5A13A" />
      <circle cx="124" cy="135" r="9" fill="#102B50" />
      <circle cx="124" cy="135" r="4" fill="#D5A13A" />

      {/* Gold motion swoosh */}
      <path d="M10 119 Q90 15 165 38"
        fill="none" stroke="url(#jrcGold)" strokeWidth="5"
        strokeLinecap="round" />

      {/* Divider */}
      <path d="M178 22 V145" stroke="#D5A13A" strokeWidth="2" />

      {/* Company name */}
      <text x="198" y="82" fontSize="61" fontWeight="900"
        fontStyle="italic" fill="#102B50" letterSpacing="2">
        JRC
      </text>
      <text x="201" y="111" fontSize="23" fontWeight="800"
        fill="#102B50" letterSpacing="1.5">
        GLOBAL LOGISTICS
      </text>
      <path d="M201 120 H480" stroke="#D5A13A" strokeWidth="2" />
      <text x="201" y="139" fontSize="10" fontWeight="600"
        fill="#64748B" letterSpacing="1.2">
        RELIABLE TRANSPORTATION &amp; LOGISTICS
      </text>
    </svg>
  );
}