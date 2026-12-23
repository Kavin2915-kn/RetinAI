// Generates realistic SVG data URLs representing retinal fundus photography

export function createRetinalFundusSvg(type: 'normal' | 'dr-mild' | 'dr-moderate' | 'blurry-bad'): string {
  const isBad = type === 'blurry-bad';
  const isModerate = type === 'dr-moderate';
  const isMild = type === 'dr-mild';

  const filter = isBad ? 'filter="url(#blur-effect)"' : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
    <defs>
      <radialGradient id="fundus-bg" cx="50%" cy="50%" r="50%" fx="45%" fy="45%">
        <stop offset="0%" stop-color="${isBad ? '#4a150e' : '#c94a29'}" />
        <stop offset="60%" stop-color="${isBad ? '#2b0b06' : '#9e2b10'}" />
        <stop offset="90%" stop-color="${isBad ? '#1a0502' : '#6b1807'}" />
        <stop offset="100%" stop-color="#000000" />
      </radialGradient>
      
      <radialGradient id="optic-disc" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffebb3" />
        <stop offset="70%" stop-color="#f5c276" />
        <stop offset="100%" stop-color="#cc8833" />
      </radialGradient>

      <radialGradient id="fovea-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#541207" stop-opacity="0.9" />
        <stop offset="100%" stop-color="#801c0c" stop-opacity="0" />
      </radialGradient>

      <filter id="blur-effect" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="8" />
      </filter>

      <linearGradient id="glare-artifact" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.6"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Fundus Base Globe -->
    <rect width="500" height="500" fill="#050508" />
    <circle cx="250" cy="250" r="235" fill="url(#fundus-bg)" ${filter} />

    <!-- Retinal Choroidal Texture -->
    <g opacity="${isBad ? '0.2' : '0.45'}" ${filter}>
      <path d="M70,220 Q200,260 420,210" stroke="#781404" stroke-width="12" fill="none" opacity="0.4"/>
      <path d="M90,300 Q240,320 400,290" stroke="#661002" stroke-width="16" fill="none" opacity="0.3"/>
    </g>

    <!-- Optic Disc (Nasal side) -->
    <ellipse cx="160" cy="245" rx="36" ry="42" fill="url(#optic-disc)" ${filter} />
    <ellipse cx="162" cy="246" rx="14" ry="18" fill="#fff5d6" opacity="0.8" ${filter} />

    <!-- Major Retinal Vessels emerging from Optic Disc -->
    <g stroke="#610903" stroke-linecap="round" fill="none" ${filter}>
      <!-- Superior Temporal Arcade -->
      <path d="M160,230 C 165,170 210,120 310,115 C 370,112 410,140 435,170" stroke-width="6.5" />
      <path d="M162,230 C 168,172 212,122 310,117 C 370,114 408,142 433,172" stroke="#b31e07" stroke-width="3" />
      <!-- Branches -->
      <path d="M240,135 Q 260,80 320,70" stroke-width="3" />
      <path d="M330,115 Q 360,75 410,85" stroke-width="2.5" />
      <path d="M360,125 Q 380,180 395,200" stroke-width="2" />

      <!-- Inferior Temporal Arcade -->
      <path d="M160,260 C 170,325 220,380 325,385 C 385,387 420,350 445,310" stroke-width="7" />
      <path d="M162,260 C 172,323 222,378 325,383 C 383,385 418,348 443,308" stroke="#b31e07" stroke-width="3.2" />
      <!-- Branches -->
      <path d="M230,360 Q 250,420 310,430" stroke-width="3" />
      <path d="M340,385 Q 370,425 415,415" stroke-width="2.5" />

      <!-- Nasal Vessels -->
      <path d="M150,240 Q 110,210 70,190" stroke-width="4.5" />
      <path d="M150,250 Q 110,290 65,320" stroke-width="4.5" />
    </g>

    <!-- Macula & Fovea Centralis (Temporal) -->
    <ellipse cx="320" cy="255" rx="42" ry="42" fill="url(#fovea-glow)" ${filter} />
    <circle cx="320" cy="255" r="7" fill="#380802" ${filter} />

    ${
      isModerate || isMild
        ? `
    <!-- Microaneurysms (Tiny red focal swellings) -->
    <g fill="#940505" stroke="#ff3b30" stroke-width="0.7">
      <circle cx="280" cy="210" r="3.2" />
      <circle cx="295" cy="195" r="2.8" />
      <circle cx="360" cy="230" r="3.0" />
      <circle cx="340" cy="290" r="3.4" />
      <circle cx="260" cy="280" r="2.9" />
      <circle cx="385" cy="270" r="3.1" />
    </g>
    `
        : ''
    }

    ${
      isModerate
        ? `
    <!-- Blot & Flame Hemorrhages -->
    <g fill="#700202" opacity="0.92">
      <!-- Blot Hemorrhage near macula -->
      <ellipse cx="270" cy="245" rx="8" ry="6" transform="rotate(-15 270 245)" />
      <!-- Flame Hemorrhage near superior arcade -->
      <path d="M290,140 Q 315,142 330,135 Q 310,150 290,140 Z" fill="#800505" />
      <!-- Dot Hemorrhages -->
      <circle cx="370" cy="215" r="5" />
      <circle cx="305" cy="320" r="6" />
      <circle cx="355" cy="310" r="5.5" />
    </g>

    <!-- Hard Exudates (Yellowish lipid deposits with sharp borders) -->
    <g fill="#ffe066" stroke="#d4a017" stroke-width="0.5" opacity="0.95">
      <polygon points="345,215 352,218 348,225 340,222" />
      <polygon points="355,225 362,228 358,233 351,230" />
      <circle cx="360" cy="218" r="2.5" />
      <polygon points="330,285 338,289 334,295 327,290" />
      <polygon points="340,296 348,298 345,304 337,301" />
      <circle cx="310" cy="285" r="2" />
    </g>
    `
        : ''
    }

    ${
      isBad
        ? `
    <!-- Out of focus glare & severe illumination artifacts -->
    <ellipse cx="210" cy="180" rx="140" ry="90" fill="url(#glare-artifact)" transform="rotate(-25 210 180)" />
    <circle cx="390" cy="360" r="100" fill="#000000" opacity="0.8" />
    <text x="250" y="440" font-family="sans-serif" font-size="16" fill="#ff4d4f" text-anchor="middle" font-weight="bold">LOW QUALITY / BLURRY / GLARE</text>
    `
        : ''
    }

    <!-- Retinal Ring Vignette Frame -->
    <path d="M 0,0 L 500,0 L 500,500 L 0,500 Z M 250,15 C 120,15 15,120 15,250 C 15,380 120,485 250,485 C 380,485 485,380 485,250 C 485,120 380,15 250,15 Z" fill="#020408" />
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SAMPLE_NORMAL_FUNDUS = createRetinalFundusSvg('normal');
export const SAMPLE_DR_MILD = createRetinalFundusSvg('dr-mild');
export const SAMPLE_DR_MODERATE = createRetinalFundusSvg('dr-moderate');
export const SAMPLE_BAD_QUALITY = createRetinalFundusSvg('blurry-bad');
