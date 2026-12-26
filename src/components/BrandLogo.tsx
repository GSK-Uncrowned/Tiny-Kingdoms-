import React from 'react';

interface LogoProps {
  className?: string;
}

/**
 * Hand-crafted layered geometric SVG app icon (zero raster images).
 * Cream stone fortress, crossed swords, blue/red banners, emerald mound, slate outlines, gold crown.
 */
export function TinyKingdomsIcon({ className = 'w-16 h-16' }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="Tiny Kingdoms icon"
    >
      <defs>
        <linearGradient id="tkiSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4A9BFF" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1A44A8" />
        </linearGradient>
        <linearGradient id="tkiCream" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFF9EC" />
          <stop offset="100%" stopColor="#F2E2C4" />
        </linearGradient>
        <linearGradient id="tkiGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="tkiBlade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="tkiEmerald" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="48%" stopColor="#27AE60" />
          <stop offset="100%" stopColor="#166E3B" />
        </linearGradient>
        <linearGradient id="tkiBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="tkiRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="100%" stopColor="#C0392B" />
        </linearGradient>
        <linearGradient id="tkiWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9A6234" />
          <stop offset="100%" stopColor="#5E381A" />
        </linearGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="104" fill="#1E293B" />
      <rect x="20" y="12" width="472" height="472" rx="98" fill="url(#tkiSky)" stroke="#2B3440" strokeWidth="16" />
      <rect x="44" y="36" width="424" height="424" rx="76" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="8" />
      <path d="M118 44 H220 L52 248 V146 Z" fill="rgba(255,255,255,0.12)" />

      <path d="M256 68 L412 126 V268 C412 356 346 416 256 446 C166 416 100 356 100 268 V126 Z" fill="#1B2A44" opacity="0.32" transform="translate(0,12)" />
      <path d="M256 68 L412 126 V268 C412 356 346 416 256 446 C166 416 100 356 100 268 V126 Z" fill="#1A44A8" stroke="url(#tkiGold)" strokeWidth="16" strokeLinejoin="round" />
      <path d="M256 84 L394 136 V266 C394 344 336 398 256 426 C176 398 118 344 118 266 V136 Z" fill="none" stroke="#2B3440" strokeWidth="7" strokeLinejoin="round" />

      <g stroke="#2B3440" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round">
        <g transform="rotate(42 256 266)">
          <path d="M242 104 L256 62 L270 104 L268 336 H244 Z" fill="url(#tkiBlade)" />
          <line x1="256" y1="88" x2="256" y2="328" stroke="#FFFFFF" strokeWidth="4" opacity="0.7" />
          <rect x="218" y="330" width="76" height="18" rx="9" fill="url(#tkiGold)" />
          <rect x="246" y="348" width="20" height="44" rx="6" fill="url(#tkiWood)" />
          <circle cx="256" cy="400" r="14" fill="url(#tkiGold)" />
        </g>
        <g transform="rotate(-42 256 266)">
          <path d="M242 104 L256 62 L270 104 L268 336 H244 Z" fill="url(#tkiBlade)" />
          <line x1="256" y1="88" x2="256" y2="328" stroke="#FFFFFF" strokeWidth="4" opacity="0.7" />
          <rect x="218" y="330" width="76" height="18" rx="9" fill="url(#tkiGold)" />
          <rect x="246" y="348" width="20" height="44" rx="6" fill="url(#tkiWood)" />
          <circle cx="256" cy="400" r="14" fill="url(#tkiGold)" />
        </g>
      </g>

      <g stroke="#2B3440" strokeWidth="8" strokeLinejoin="round">
        <path d="M138 190 L66 172 L86 206 L66 238 L138 228 Z" fill="url(#tkiBlue)" />
        <path d="M374 190 L446 172 L426 206 L446 238 L374 228 Z" fill="url(#tkiRed)" />
        <line x1="142" y1="162" x2="142" y2="296" stroke="url(#tkiGold)" strokeWidth="9" strokeLinecap="round" />
        <line x1="370" y1="162" x2="370" y2="296" stroke="url(#tkiGold)" strokeWidth="9" strokeLinecap="round" />
        <circle cx="142" cy="158" r="10" fill="url(#tkiGold)" />
        <circle cx="370" cy="158" r="10" fill="url(#tkiGold)" />
      </g>

      <ellipse cx="256" cy="368" rx="132" ry="38" fill="url(#tkiEmerald)" stroke="#2B3440" strokeWidth="10" />
      <ellipse cx="242" cy="356" rx="92" ry="15" fill="#6EE7B7" opacity="0.45" />

      <g stroke="#2B3440" strokeWidth="9" strokeLinejoin="round">
        <rect x="166" y="274" width="180" height="84" rx="10" fill="#D8C39E" />
        <rect x="128" y="232" width="66" height="132" rx="10" fill="url(#tkiCream)" />
        <rect x="120" y="220" width="82" height="24" rx="7" fill="url(#tkiCream)" />
        <path d="M118 220 L161 156 L204 220 Z" fill="url(#tkiBlue)" />
        <circle cx="161" cy="154" r="9" fill="url(#tkiGold)" />

        <rect x="318" y="232" width="66" height="132" rx="10" fill="url(#tkiCream)" />
        <rect x="310" y="220" width="82" height="24" rx="7" fill="url(#tkiCream)" />
        <path d="M308 220 L351 156 L394 220 Z" fill="url(#tkiRed)" />
        <circle cx="351" cy="154" r="9" fill="url(#tkiGold)" />

        <rect x="190" y="198" width="132" height="168" rx="14" fill="url(#tkiCream)" />
        <rect x="200" y="206" width="24" height="150" rx="8" fill="#FFFFFF" opacity="0.55" stroke="none" />
        <rect x="284" y="202" width="34" height="160" fill="#D5BE97" stroke="none" />
        <rect x="190" y="198" width="132" height="168" rx="14" fill="none" stroke="#2B3440" strokeWidth="9" />

        <rect x="176" y="190" width="160" height="24" rx="8" fill="url(#tkiGold)" />
        <rect x="180" y="168" width="30" height="26" rx="5" fill="url(#tkiCream)" />
        <rect x="241" y="168" width="30" height="26" rx="5" fill="url(#tkiCream)" />
        <rect x="302" y="168" width="30" height="26" rx="5" fill="url(#tkiCream)" />

        <path d="M220 366 V302 C220 278 292 278 292 302 V366 Z" fill="url(#tkiWood)" />
        <line x1="256" y1="286" x2="256" y2="366" stroke="#2B3440" strokeWidth="6" />
        <line x1="222" y1="326" x2="290" y2="326" stroke="#475569" strokeWidth="7" />
        <circle cx="240" cy="340" r="5" fill="url(#tkiGold)" strokeWidth="3" />
        <circle cx="272" cy="340" r="5" fill="url(#tkiGold)" strokeWidth="3" />
        <path d="M256 226 L278 234 V252 C278 265 268 273 256 278 C244 273 234 265 234 252 V234 Z" fill="#27AE60" strokeWidth="6" />
      </g>

      <g stroke="#2B3440" strokeWidth="9" strokeLinejoin="round">
        <path d="M188 158 L174 96 L220 124 L256 76 L292 124 L338 96 L324 158 Z" fill="url(#tkiGold)" />
        <rect x="184" y="150" width="144" height="26" rx="11" fill="url(#tkiGold)" />
        <circle cx="256" cy="134" r="13" fill="#EB5757" strokeWidth="6" />
        <circle cx="218" cy="140" r="8.5" fill="#2F80ED" strokeWidth="5" />
        <circle cx="294" cy="140" r="8.5" fill="#27AE60" strokeWidth="5" />
        <circle cx="174" cy="92" r="10" fill="#FEF08A" strokeWidth="6" />
        <circle cx="256" cy="70" r="12" fill="#FEF08A" strokeWidth="6" />
        <circle cx="338" cy="92" r="10" fill="#FEF08A" strokeWidth="6" />
      </g>
    </svg>
  );
}

/**
 * Beveled cream-and-gold TINY KINGDOMS tabletop crest plaque with integrated crown & dark offset shadow.
 */
export function TinyKingdomsBanner({ className = 'w-[320px] sm:w-[460px] h-auto' }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 560 176"
      className={className}
      role="img"
      aria-label="Tiny Kingdoms"
    >
      <defs>
        <linearGradient id="tkpGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B87E08" />
        </linearGradient>
        <linearGradient id="tkpCream" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFDF6" />
          <stop offset="65%" stopColor="#F5E7CC" />
          <stop offset="100%" stopColor="#E1CCA5" />
        </linearGradient>
        <linearGradient id="tkpRibbonBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4A9BFF" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="tkpRibbonRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="100%" stopColor="#B91C1C" />
        </linearGradient>
        <linearGradient id="tkpWord" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="52%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      {/* Dark offset shadow under entire plaque */}
      <g transform="translate(6, 10)" opacity="0.42">
        <path d="M52 68 H16 L36 106 L16 144 H52 Z" fill="#1E293B" />
        <path d="M508 68 H544 L524 106 L544 144 H508 Z" fill="#1E293B" />
        <polygon points="74,48 486,48 516,78 516,128 486,158 74,158 44,128 44,78" fill="#1E293B" />
        <path d="M236 48 L224 16 L256 32 L280 6 L304 32 L336 16 L324 48 Z" fill="#1E293B" />
      </g>

      {/* Side swallowtail ribbons (Blue left, Red right) */}
      <g stroke="#2B3440" strokeWidth="6" strokeLinejoin="round">
        <path d="M58 68 H14 L34 104 L14 140 H58 Z" fill="url(#tkpRibbonBlue)" />
        <path d="M502 68 H546 L526 104 L546 140 H502 Z" fill="url(#tkpRibbonRed)" />
      </g>

      {/* Outer chamfered gold bevel frame */}
      <polygon
        points="74,48 486,48 516,78 516,128 486,158 74,158 44,128 44,78"
        fill="url(#tkpGold)"
        stroke="#2B3440"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      {/* Top gold specular bevel */}
      <polygon
        points="78,54 482,54 494,66 66,66"
        fill="#FEF9C3"
        opacity="0.72"
      />

      {/* Inner recessed cream stone plaque */}
      <polygon
        points="84,64 476,64 498,86 498,120 476,142 84,142 62,120 62,86"
        fill="url(#tkpCream)"
        stroke="#8B6318"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <polygon
        points="88,69 472,69 488,85 72,85"
        fill="#FFFFFF"
        opacity="0.65"
      />

      {/* Corner tabletop rivet studs (Blue, Emerald, Red, Gold) */}
      <g stroke="#2B3440" strokeWidth="4">
        <circle cx="84" cy="86" r="8" fill="#2F80ED" />
        <circle cx="84" cy="120" r="8" fill="#27AE60" />
        <circle cx="476" cy="86" r="8" fill="#EB5757" />
        <circle cx="476" cy="120" r="8" fill="#FACC15" />
      </g>

      {/* Integrated arched royal crown nestled into plaque top */}
      <g stroke="#2B3440" strokeWidth="6.5" strokeLinejoin="round">
        <path d="M234 58 L222 22 L254 40 L280 10 L306 40 L338 22 L326 58 Z" fill="url(#tkpGold)" />
        <rect x="230" y="50" width="100" height="16" rx="7" fill="url(#tkpGold)" />
        <circle cx="280" cy="40" r="7.5" fill="#EB5757" strokeWidth="4" />
        <circle cx="252" cy="44" r="5" fill="#2F80ED" strokeWidth="3.5" />
        <circle cx="308" cy="44" r="5" fill="#27AE60" strokeWidth="3.5" />
        <circle cx="222" cy="20" r="6" fill="#FEF08A" strokeWidth="4" />
        <circle cx="280" cy="9" r="7" fill="#FEF08A" strokeWidth="4" />
        <circle cx="338" cy="20" r="6" fill="#FEF08A" strokeWidth="4" />
      </g>

      {/* Small emerald bottom jewel accent */}
      <g stroke="#2B3440" strokeWidth="4.5" strokeLinejoin="round">
        <polygon points="280,141 294,154 280,167 266,154" fill="#27AE60" />
      </g>

      {/* Bold beveled TINY KINGDOMS wordmark */}
      <text
        x="280"
        y="119"
        textAnchor="middle"
        fill="url(#tkpWord)"
        stroke="#2B3440"
        strokeWidth="10"
        paintOrder="stroke fill"
        style={{
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontWeight: 700,
          fontSize: '47px',
          letterSpacing: '1.8px',
        }}
      >
        TINY KINGDOMS
      </text>
      {/* Crisp subtle white top glint inside letters */}
      <text
        x="280"
        y="117"
        textAnchor="middle"
        fill="none"
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="1.2"
        style={{
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontWeight: 700,
          fontSize: '47px',
          letterSpacing: '1.8px',
        }}
      >
        TINY KINGDOMS
      </text>
    </svg>
  );
}
