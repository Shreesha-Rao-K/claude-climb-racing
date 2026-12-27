/**
 * Crisp bespoke SVG icon library styled directly after the Claude Climb Racing UI.
 * All icons are inline SVGs so they stay razor-sharp at any DPI/viewport and work 100% offline.
 */

export const ICONS = {
  coin: `
<svg viewBox="0 0 32 32" class="hcr-svg" aria-hidden="true">
  <circle cx="16" cy="16" r="14" fill="#d89c06" stroke="#17191a" stroke-width="2.6"/>
  <circle cx="15.2" cy="15.2" r="11.2" fill="#f7c61e"/>
  <circle cx="14.4" cy="14" r="8.2" fill="#ffe15c" opacity="0.55"/>
  <circle cx="16" cy="16" r="9.6" fill="none" stroke="#9e6700" stroke-width="2"/>
  <path d="M16 9.6l1.75 3.65 4 .55-2.9 2.8.7 4-3.55-1.9-3.55 1.9.7-4-2.9-2.8 4-.55z" fill="#fff4a3" stroke="#8f5900" stroke-width="0.9" stroke-linejoin="round"/>
  <ellipse cx="11.5" cy="9.5" rx="3.4" ry="1.8" transform="rotate(-28 11.5 9.5)" fill="rgba(255,255,255,0.65)"/>
</svg>`,

  coinStack: `
<svg viewBox="0 0 64 52" class="hcr-svg" aria-hidden="true">
  <g stroke="#14181a" stroke-width="2.2" stroke-linejoin="round">
    <ellipse cx="20" cy="40" rx="13" ry="6" fill="#c78a06"/>
    <path d="M7 33v7c0 3.3 5.8 6 13 6s13-2.7 13-6v-7" fill="#d99a08"/>
    <ellipse cx="20" cy="33" rx="13" ry="6" fill="#ffd940"/>
    <path d="M7 26v7c0 3.3 5.8 6 13 6s13-2.7 13-6v-7" fill="#d99a08"/>
    <ellipse cx="20" cy="26" rx="13" ry="6" fill="#ffe15c"/>
    <path d="M7 19v7c0 3.3 5.8 6 13 6s13-2.7 13-6v-7" fill="#d99a08"/>
    <ellipse cx="20" cy="19" rx="13" ry="6" fill="#fff07a"/>
    <path d="M29 36v6c0 3.2 5.8 5.8 13 5.8s13-2.6 13-5.8v-6" fill="#c98d06"/>
    <ellipse cx="42" cy="36" rx="13" ry="5.8" fill="#ffd940"/>
    <path d="M29 29v7c0 3.2 5.8 5.8 13 5.8s13-2.6 13-5.8v-7" fill="#d99a06"/>
    <ellipse cx="42" cy="29" rx="13" ry="5.8" fill="#ffe15c"/>
    <path d="M29 22v7c0 3.2 5.8 5.8 13 5.8s13-2.6 13-5.8v-7" fill="#d99a06"/>
    <ellipse cx="42" cy="22" rx="13" ry="5.8" fill="#ffe96b"/>
    <path d="M29 15v7c0 3.2 5.8 5.8 13 5.8s13-2.6 13-5.8v-7" fill="#d99a06"/>
    <ellipse cx="42" cy="15" rx="13" ry="5.8" fill="#fff28a"/>
    <ellipse cx="26" cy="43" rx="10" ry="4.5" fill="#ffd940"/>
  </g>
</svg>`,

  gem: `
<svg viewBox="0 0 32 32" class="hcr-svg" aria-hidden="true">
  <polygon points="8,5 24,5 30,13 16,28 2,13" fill="#2cc8ff" stroke="#101820" stroke-width="2.5" stroke-linejoin="round"/>
  <polygon points="8,5 16,13 2,13" fill="#9cf0ff"/>
  <polygon points="8,5 24,5 16,13" fill="#63deff"/>
  <polygon points="24,5 30,13 16,13" fill="#20a9e8"/>
  <polygon points="2,13 16,13 16,28" fill="#189de0"/>
  <polygon points="30,13 16,13 16,28" fill="#0d6aa8"/>
  <polygon points="10.5,7 19,7 16,11.5" fill="rgba(255,255,255,0.65)"/>
</svg>`,

  gemCluster: `
<svg viewBox="0 0 64 52" class="hcr-svg" aria-hidden="true">
  <g stroke="#101820" stroke-width="2.2" stroke-linejoin="round">
    <g transform="translate(0,12) rotate(-14 18 18)">
      <polygon points="8,4 22,4 27,12 15,27 3,12" fill="#2cc8ff"/>
      <polygon points="8,4 22,4 15,12" fill="#8eedff"/>
      <polygon points="27,12 15,12 15,27" fill="#0d6aa8"/>
    </g>
    <g transform="translate(26,10) rotate(14 18 18)">
      <polygon points="8,4 22,4 27,12 15,27 3,12" fill="#2cc8ff"/>
      <polygon points="8,4 22,4 15,12" fill="#8eedff"/>
      <polygon points="27,12 15,12 15,27" fill="#0d6aa8"/>
    </g>
    <g transform="translate(15,2)">
      <polygon points="7,3 25,3 31,12 16,30 1,12" fill="#32d2ff"/>
      <polygon points="7,3 25,3 16,12" fill="#a8f4ff"/>
      <polygon points="1,12 16,12 16,30" fill="#1ca3e6"/>
      <polygon points="31,12 16,12 16,30" fill="#0d68a6"/>
    </g>
  </g>
</svg>`,

  paint: `
<svg viewBox="0 0 36 36" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(-18 18 18)">
    <path d="M9 12l16-4 5 17-16 4z" fill="#b7c6cf" stroke="#111619" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M12 13l12-3 2 7c-3 2-7 1-10-1z" fill="#46c2ff"/>
    <path d="M9 12l16-4" stroke="#e9f4f9" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M14 17c-2 2-3 5-3 7.5" fill="none" stroke="#1c2429" stroke-width="2" stroke-linecap="round"/>
  </g>
  <path d="M27 16c2.2 2.5 3.8 5.2 3 8.2-.4 1.7-1.6 2.3-2.5 1.9s-1.2-1.8-.8-3.6c-.8 1.5-2.2 2.5-3.4 2-1.2-.5-.8-2.4.2-4.2" fill="#63e646" stroke="#101815" stroke-width="1.6"/>
  <path d="M24 20c1.4 2 2.2 4.5 1.4 6.8-.4 1.2-1.3 1.4-2 .8-.7-.6-.4-2.5.6-4.2" fill="#ffe135"/>
</svg>`,

  palette: `
<svg viewBox="0 0 48 44" class="hcr-svg" aria-hidden="true">
  <path d="M24 5C12.5 5 4 12.6 4 22.3c0 7.5 5.4 13.7 12.8 14.5 3.1.3 4.8-1.5 4.2-3.9-.4-1.8-.2-3.4 1.4-4.2 1.8-.9 4.2.2 6.8.5 7.4.9 14.8-3.7 14.8-10.7C44 10.6 35.4 5 24 5z" fill="#d9a566" stroke="#151311" stroke-width="2.8" stroke-linejoin="round"/>
  <path d="M24 7.5c-9.8 0-17 6.3-17 14.4 0 3.2 1.4 6.2 3.8 8.4" fill="none" stroke="#f3cf9c" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="14" cy="18" r="3.4" fill="#e53935" stroke="#151311" stroke-width="1.4"/>
  <circle cx="21" cy="11.5" r="3.3" fill="#ffeb3b" stroke="#151311" stroke-width="1.4"/>
  <circle cx="31" cy="12" r="3.3" fill="#32cb49" stroke="#151311" stroke-width="1.4"/>
  <circle cx="36" cy="20" r="3.3" fill="#2196f3" stroke="#151311" stroke-width="1.4"/>
  <circle cx="15.5" cy="27.5" r="3.1" fill="#ab47bc" stroke="#151311" stroke-width="1.4"/>
  <ellipse cx="29" cy="24" rx="4.2" ry="3.2" fill="#172027" stroke="#151311" stroke-width="1.6"/>
</svg>`,

  nitroBottle: `
<svg viewBox="0 0 42 54" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(24 21 27)">
    <rect x="17" y="4" width="8" height="7" rx="2" fill="#353f47" stroke="#0d1216" stroke-width="2.2"/>
    <path d="M12 16c0-4.2 4-6.5 9-6.5s9 2.3 9 6.5v26c0 4-3 6.5-9 6.5s-9-2.5-9-6.5z" fill="#1b9bf0" stroke="#0d1216" stroke-width="2.8"/>
    <path d="M15 17c0-2.5 2-4.2 4.5-4.7v32c-2.5-.5-4.5-2-4.5-4.3z" fill="#5cc6ff"/>
    <rect x="12" y="21" width="18" height="7" fill="#0d6ec2" stroke="#0d1216" stroke-width="1.6"/>
    <circle cx="29" cy="11.5" r="5" fill="#f1f5f9" stroke="#0d1216" stroke-width="2"/>
    <line x1="29" y1="11.5" x2="31.8" y2="9.3" stroke="#e53935" stroke-width="1.8" stroke-linecap="round"/>
  </g>
</svg>`,

  clipboard: `
<svg viewBox="0 0 44 48" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(8 22 24)">
    <rect x="7" y="8" width="30" height="35" rx="4" fill="#c79557" stroke="#141414" stroke-width="2.8"/>
    <rect x="11" y="12" width="22" height="27" rx="2" fill="#f8f6ea" stroke="#141414" stroke-width="1.8"/>
    <rect x="15" y="4" width="14" height="8" rx="2.5" fill="#7c8f99" stroke="#141414" stroke-width="2.2"/>
    <path d="M15 26l5 5 10-12" fill="none" stroke="#36c734" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`,

  trophy: `
<svg viewBox="0 0 48 48" class="hcr-svg" aria-hidden="true">
  <path d="M12 12H6c0 8 4 12 9 12" fill="none" stroke="#e4a90b" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M36 12h6c0 8-4 12-9 12" fill="none" stroke="#e4a90b" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M12 12H6c0 8 4 12 9 12M36 12h6c0 8-4 12-9 12" fill="none" stroke="#141517" stroke-width="1.6"/>
  <path d="M11 7h26v13c0 8.5-5.8 14-13 14S11 28.5 11 20z" fill="#ffcf26" stroke="#141517" stroke-width="2.8" stroke-linejoin="round"/>
  <path d="M14.5 9.5h6v10c0 5.5 2 9.5 4.5 11.5-5.5-.8-10.5-5-10.5-11.5z" fill="#fff194"/>
  <rect x="20" y="33" width="8" height="6" fill="#d99a08" stroke="#141517" stroke-width="2.2"/>
  <rect x="13" y="39" width="22" height="5" rx="1.8" fill="#8b5a14" stroke="#141517" stroke-width="2.4"/>
</svg>`,

  gear: `
<svg viewBox="0 0 48 48" class="hcr-svg" aria-hidden="true">
  <path d="M20 4h8l1.6 5.6a14.5 14.5 0 0 1 4.1 1.7l5.2-2.7 5.6 5.6-2.7 5.2a14.5 14.5 0 0 1 1.7 4.1L49 25.1v-.2z" fill="none"/>
  <path d="M20.4 4.5h7.2l1.4 5.5c1.5.4 2.9 1 4.2 1.8l5-2.9 5.1 5.1-2.9 5c.8 1.3 1.4 2.7 1.8 4.2l5.3 1.4v7.2l-5.3 1.4c-.4 1.5-1 2.9-1.8 4.2l2.9 5-5.1 5.1-5-2.9c-1.3.8-2.7 1.4-4.2 1.8l-1.4 5.3h-7.2L19 42.2c-1.5-.4-2.9-1-4.2-1.8l-5 2.9-5.1-5.1 2.9-5c-.8-1.3-1.4-2.7-1.8-4.2L.5 27.6v-7.2l5.3-1.4c.4-1.5 1-2.9 1.8-4.2l-2.9-5 5.1-5.1 5 2.9c1.3-.8 2.7-1.4 4.2-1.8z" transform="translate(1.5,0) scale(0.94)" fill="#8aa1ad" stroke="#11181c" stroke-width="2.8" stroke-linejoin="round"/>
  <circle cx="24" cy="24" r="9.5" fill="#465861" stroke="#11181c" stroke-width="2.4"/>
  <circle cx="24" cy="24" r="5" fill="#182329"/>
</svg>`,

  jerrycan: `
<svg viewBox="0 0 32 34" class="hcr-svg" aria-hidden="true">
  <path d="M9 5h10l7 7v17a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill="#e53935" stroke="#141414" stroke-width="2.4" stroke-linejoin="round"/>
  <rect x="20" y="3" width="6" height="5" rx="1" transform="rotate(35 23 5.5)" fill="#ffeb3b" stroke="#141414" stroke-width="1.6"/>
  <rect x="10" y="8" width="8" height="3.5" rx="1" fill="#8f1818"/>
  <path d="M11 16l10 10M21 16L11 26" stroke="#b71c1c" stroke-width="2.2" stroke-linecap="round"/>
</svg>`,

  gaugeMini: `
<svg viewBox="0 0 34 24" class="hcr-svg" aria-hidden="true">
  <path d="M4 20a13 13 0 0 1 26 0" fill="#1c272e" stroke="#111417" stroke-width="2.4"/>
  <path d="M7 19a10 10 0 0 1 6-8.5" fill="none" stroke="#4ade80" stroke-width="3.2"/>
  <path d="M13 10.5a10 10 0 0 1 8 0" fill="none" stroke="#facc15" stroke-width="3.2"/>
  <path d="M21 10.5a10 10 0 0 1 6 8.5" fill="none" stroke="#ef4444" stroke-width="3.2"/>
  <line x1="17" y1="19" x2="23" y2="11" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="17" cy="19" r="2.2" fill="#e2e8f0"/>
</svg>`,

  star: `
<svg viewBox="0 0 32 32" class="hcr-svg" aria-hidden="true">
  <polygon points="16,3 20,11.2 29,12.5 22.5,18.8 24,27.8 16,23.5 8,27.8 9.5,18.8 3,12.5 12,11.2" fill="#ffd92e" stroke="#16181a" stroke-width="2.2" stroke-linejoin="round"/>
  <polygon points="16,6 18.8,11.8 25.2,12.7 16,16.2" fill="#fff59d"/>
</svg>`,

  crown: `
<svg viewBox="0 0 32 24" class="hcr-svg" aria-hidden="true">
  <path d="M3 19L5 6l7 7 4-9 4 9 7-7 2 13z" fill="#ffd124" stroke="#171717" stroke-width="2.3" stroke-linejoin="round"/>
  <rect x="4" y="18" width="24" height="3.5" rx="1" fill="#e0a400" stroke="#171717" stroke-width="1.8"/>
</svg>`,

  flag: `
<svg viewBox="0 0 24 28" class="hcr-svg" aria-hidden="true">
  <line x1="6" y1="3" x2="6" y2="26" stroke="#e2e8f0" stroke-width="2.6" stroke-linecap="round"/>
  <polygon points="7,4 21,9.5 7,15" fill="#ef4444" stroke="#171717" stroke-width="1.8" stroke-linejoin="round"/>
</svg>`,

  lock: `
<svg viewBox="0 0 36 42" class="hcr-svg" aria-hidden="true">
  <path d="M10 18v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#9db2be" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M10 18v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#151b20" stroke-width="1.4"/>
  <rect x="5" y="17" width="26" height="21" rx="4" fill="#6f8794" stroke="#11161b" stroke-width="2.8"/>
  <rect x="8" y="20" width="20" height="4" rx="1.5" fill="#a2bac7" opacity="0.5"/>
  <circle cx="18" cy="25.5" r="3.2" fill="#182026"/>
  <path d="M16.2 26.5h3.6l1 6.5h-5.6z" fill="#182026"/>
</svg>`,

  close: `
<svg viewBox="0 0 32 32" class="hcr-svg" aria-hidden="true">
  <path d="M7 7l18 18M25 7L7 25" stroke="#11161a" stroke-width="10" stroke-linecap="round"/>
  <path d="M7 7l18 18M25 7L7 25" stroke="#f8fafc" stroke-width="5.5" stroke-linecap="round"/>
</svg>`,

  check: `
<svg viewBox="0 0 28 28" class="hcr-svg" aria-hidden="true">
  <circle cx="14" cy="14" r="12" fill="#3cd42c" stroke="#111711" stroke-width="2.2"/>
  <path d="M8 14.5l4.2 4.2L20.5 9.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,

  backArrow: `
<svg viewBox="0 0 28 28" class="hcr-svg" aria-hidden="true">
  <polygon points="22,4 5,14 22,24" fill="#52b8e0" stroke="#11181e" stroke-width="2.6" stroke-linejoin="round"/>
</svg>`,

  zigzagArrow: `
<svg viewBox="0 0 32 28" class="hcr-svg" aria-hidden="true">
  <polyline points="3,22 11,13 17,18 27,6" fill="none" stroke="#141b12" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
  <polyline points="3,22 11,13 17,18 27,6" fill="none" stroke="#b3f238" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <polygon points="29,4 20,6 27,13" fill="#b3f238" stroke="#141b12" stroke-width="1.6" stroke-linejoin="round"/>
</svg>`,

  support: `
<svg viewBox="0 0 32 32" class="hcr-svg" aria-hidden="true">
  <path d="M6 18v-2a10 10 0 0 1 20 0v2" fill="none" stroke="#f1f5f9" stroke-width="4" stroke-linecap="round"/>
  <rect x="4" y="16" width="6" height="10" rx="3" fill="#f1f5f9" stroke="#182229" stroke-width="1.6"/>
  <rect x="22" y="16" width="6" height="10" rx="3" fill="#f1f5f9" stroke="#182229" stroke-width="1.6"/>
  <path d="M25 26c0 2.5-3 3.5-8 3.5" fill="none" stroke="#f1f5f9" stroke-width="2.4" stroke-linecap="round"/>
</svg>`,

  wrench: `
<svg viewBox="0 0 40 32" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(-24 20 16)">
    <rect x="8" y="12.5" width="22" height="7" rx="2" fill="#e5b82e" stroke="#171410" stroke-width="2.2"/>
    <path d="M28 8a8 8 0 0 1 9 12l-5-2-2 3 4 3.5A8 8 0 0 1 28 8z" fill="#f5c93b" stroke="#171410" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="9" cy="16" r="5" fill="#d9a51e" stroke="#171410" stroke-width="2.2"/>
  </g>
</svg>`,

  playTri: `
<svg viewBox="0 0 36 36" class="hcr-svg" aria-hidden="true">
  <polygon points="8,4 32,18 8,32" fill="#a5eb3c" stroke="#131c0d" stroke-width="2.8" stroke-linejoin="round"/>
  <polygon points="10.5,8.5 26,18 10.5,20" fill="#cffc83" opacity="0.7"/>
</svg>`,

  tabStage: `
<svg viewBox="0 0 44 44" class="hcr-svg" aria-hidden="true">
  <circle cx="22" cy="22" r="18" fill="#7be8ff"/>
  <path d="M4.2 25.5c8.5-4.5 16.5 2.5 26-4.5 4.2-3.1 7.3-3.5 9.5-2.5A18 18 0 0 1 4.2 25.5z" fill="#82dc2c" stroke="#1c2b12" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M5.6 29.8c8-3.8 15.8 2.2 24.8-4.4 3.4-2.5 6.2-3 8.1-2.3A18 18 0 0 1 5.6 29.8z" fill="#6f5236"/>
  <circle cx="22" cy="22" r="18" fill="none" stroke="#12181d" stroke-width="2.8"/>
  <ellipse cx="16" cy="11" rx="7" ry="3.5" transform="rotate(-22 16 11)" fill="rgba(255,255,255,0.45)"/>
</svg>`,

  tabShop: `
<svg viewBox="0 0 44 40" class="hcr-svg" aria-hidden="true">
  <rect x="6" y="13" width="32" height="22" rx="3" fill="#d99a2b" stroke="#151515" stroke-width="2.6"/>
  <path d="M4 13l5-8h26l5 8z" fill="#f5c638" stroke="#151515" stroke-width="2.4" stroke-linejoin="round"/>
  <circle cx="22" cy="24" r="6" fill="#fff07a" stroke="#151515" stroke-width="2"/>
  <path d="M22 20.5v7M19.5 23h5" stroke="#996300" stroke-width="1.8" stroke-linecap="round"/>
</svg>`,

  paw: `
<svg viewBox="0 0 40 40" class="hcr-svg" aria-hidden="true">
  <g fill="#f4f8fa" stroke="#141a1e" stroke-width="2.4">
    <ellipse cx="10" cy="16" rx="4.2" ry="5.5" transform="rotate(-20 10 16)"/>
    <ellipse cx="17.5" cy="10" rx="4" ry="5.4" transform="rotate(-8 17.5 10)"/>
    <ellipse cx="26" cy="10.5" rx="4" ry="5.4" transform="rotate(10 26 10.5)"/>
    <ellipse cx="32" cy="17.5" rx="4.1" ry="5.2" transform="rotate(24 32 17.5)"/>
    <path d="M12 29c0-5 4-9.5 8-9.5s8 4.5 8 9.5c0 4-3 5.5-5.5 4.2-1.5-.8-3.5-.8-5 0C15 34.5 12 33 12 29z"/>
  </g>
</svg>`,

  driverHead: `
<svg viewBox="0 0 44 44" class="hcr-svg" aria-hidden="true">
  <path d="M12 21c0-7 5-12 12-12 6 0 11 4.5 11.5 10.5l3 4-3.5 1.8c-.4 5-4 8.7-9.5 8.7h-4c-5.5 0-9.5-3.8-9.5-9z" fill="#e5b895" stroke="#151515" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M11 20l5-3 2 5-3 4z" fill="#8d6e4c" stroke="#151515" stroke-width="1.6"/>
  <path d="M11 19c1-7.5 6.5-11 13.5-10.5 4.5.3 8 2.5 9.5 6H12z" fill="#e53935" stroke="#151515" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M12 14.5H5.5c-.8 0-1 2.2 0 2.6l8 1.2z" fill="#c62828" stroke="#151515" stroke-width="2"/>
  <circle cx="29" cy="21" r="1.8" fill="#181818"/>
  <path d="M31.5 29c-2 1.2-5 1.2-6.5 0" fill="none" stroke="#181818" stroke-width="1.8" stroke-linecap="round"/>
</svg>`,

  gearPedal: `
<svg viewBox="0 0 40 40" class="hcr-svg" aria-hidden="true">
  <circle cx="20" cy="20" r="15" fill="#f1f5f9" stroke="#11161a" stroke-width="2.8"/>
  <circle cx="20" cy="20" r="9" fill="#202a30" stroke="#11161a" stroke-width="2"/>
  <circle cx="20" cy="20" r="4.5" fill="#f1f5f9"/>
  <g stroke="#11161a" stroke-width="2.6" stroke-linecap="round">
    <line x1="20" y1="6" x2="20" y2="11"/>
    <line x1="20" y1="29" x2="20" y2="34"/>
    <line x1="6" y1="20" x2="11" y2="20"/>
    <line x1="29" y1="20" x2="34" y2="20"/>
  </g>
</svg>`,

  shopCrate: `
<svg viewBox="0 0 64 56" class="hcr-svg" aria-hidden="true">
  <rect x="8" y="20" width="48" height="30" rx="4" fill="#c8372d" stroke="#141414" stroke-width="3"/>
  <rect x="6" y="12" width="52" height="12" rx="3" fill="#e5483c" stroke="#141414" stroke-width="3"/>
  <rect x="27" y="12" width="10" height="38" fill="#ffd438" stroke="#141414" stroke-width="2.2"/>
  <rect x="8" y="27" width="48" height="7" fill="#ffd438" stroke="#141414" stroke-width="2"/>
  <circle cx="32" cy="12" r="5" fill="#ffe76b" stroke="#141414" stroke-width="2.2"/>
</svg>`,

  // Tune 4-card icons matching 03_menu_tune.jpg
  upgradeEngine: `
<svg viewBox="0 0 110 100" class="hcr-svg" aria-hidden="true">
  <g stroke="#141a21" stroke-width="3.2" stroke-linejoin="round">
    <!-- Rear piston -->
    <g transform="translate(36,46) rotate(42)">
      <rect x="-8" y="-34" width="16" height="24" rx="3" fill="#8ea4bf"/>
      <line x1="-8" y1="-26" x2="8" y2="-26" stroke="#47586c" stroke-width="2.4"/>
      <line x1="-8" y1="-21" x2="8" y2="-21" stroke="#47586c" stroke-width="2.4"/>
      <rect x="-17" y="-36" width="34" height="25" rx="3" fill="#a9bdd6"/>
      <rect x="-17" y="-36" width="34" height="6" rx="2" fill="#d8e6f5"/>
      <rect x="-5" y="-11" width="10" height="28" rx="2" fill="#90a4bd"/>
      <circle cx="0" cy="19" r="9.5" fill="#7c90a8"/>
      <circle cx="0" cy="19" r="4.5" fill="#3a4756"/>
    </g>
    <!-- Front piston -->
    <g transform="translate(72,46) rotate(-42)">
      <rect x="-17" y="-36" width="34" height="25" rx="3" fill="#b4c8df"/>
      <rect x="-17" y="-36" width="34" height="6" rx="2" fill="#e5f0fb"/>
      <line x1="-16" y1="-25" x2="16" y2="-25" stroke="#51657a" stroke-width="2.6"/>
      <line x1="-16" y1="-19" x2="16" y2="-19" stroke="#51657a" stroke-width="2.6"/>
      <rect x="-5" y="-11" width="10" height="30" rx="2" fill="#9eb2c9"/>
      <circle cx="0" cy="19" r="10" fill="#8da2ba"/>
      <circle cx="0" cy="19" r="4.8" fill="#374352"/>
    </g>
    <circle cx="54" cy="60" r="12" fill="#b2c5db"/>
    <circle cx="54" cy="60" r="6" fill="#465466"/>
  </g>
</svg>`,

  upgradeSuspension: `
<svg viewBox="0 0 110 100" class="hcr-svg" aria-hidden="true">
  <g transform="translate(55,50) rotate(40)" stroke="#14181c" stroke-width="3" stroke-linejoin="round">
    <circle cx="0" cy="-42" r="9.5" fill="#8c9fae"/>
    <circle cx="0" cy="-42" r="4" fill="#3b4852"/>
    <rect x="-6" y="-34" width="12" height="68" fill="#bacbd8"/>
    <rect x="-14" y="-26" width="28" height="7" rx="3" fill="#738796"/>
    <rect x="-14" y="20" width="28" height="7" rx="3" fill="#738796"/>
    <circle cx="0" cy="40" r="9.5" fill="#8c9fae"/>
    <circle cx="0" cy="40" r="4" fill="#3b4852"/>
    <g fill="none" stroke-linecap="round">
      <path d="M-15 -18 L15 -11" stroke="#14181c" stroke-width="10.5"/>
      <path d="M-15 -18 L15 -11" stroke="#f45d22" stroke-width="6.2"/>
      <path d="M-15 -6 L15 1" stroke="#14181c" stroke-width="10.5"/>
      <path d="M-15 -6 L15 1" stroke="#f45d22" stroke-width="6.2"/>
      <path d="M-15 6 L15 13" stroke="#14181c" stroke-width="10.5"/>
      <path d="M-15 6 L15 13" stroke="#f45d22" stroke-width="6.2"/>
    </g>
    <path d="M-10 -17 L10 -12.5M-10 -5 L10 -.5M-10 7 L10 11.5" stroke="#ff9a63" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`,

  upgradeTires: `
<svg viewBox="0 0 110 100" class="hcr-svg" aria-hidden="true">
  <g stroke="#14161c" stroke-width="3.2" stroke-linejoin="round">
    <!-- Rear tire stacked slightly left -->
    <ellipse cx="44" cy="40" rx="28" ry="22" fill="#5b5470"/>
    <ellipse cx="44" cy="40" rx="14" ry="11" fill="#2e2b3a"/>
    <path d="M16 40v28c0 12 12.5 22 28 22s28-10 28-22V40" fill="#4f4863"/>
    <ellipse cx="44" cy="68" rx="28" ry="20" fill="#4a435d"/>
    <!-- Front angled tire leaning right -->
    <g transform="translate(66,52) rotate(-18)">
      <ellipse cx="0" cy="0" rx="22" ry="31" fill="#6d6685"/>
      <ellipse cx="-6" cy="0" rx="19" ry="28" fill="#5a536f"/>
      <ellipse cx="-6" cy="0" rx="10" ry="15" fill="#2c2838"/>
      <path d="M-2 -30c7 2 14 14 14 30s-7 28-14 30" fill="none" stroke="#857da0" stroke-width="2.5"/>
    </g>
  </g>
</svg>`,

  upgradeDrivetrain: `
<svg viewBox="0 0 110 100" class="hcr-svg" aria-hidden="true">
  <g stroke="#15181e" stroke-width="3" stroke-linejoin="round">
    <!-- Rear axle -->
    <line x1="25" y1="68" x2="65" y2="82" stroke="#8c83a3" stroke-width="7" stroke-linecap="round"/>
    <!-- Front axle -->
    <line x1="46" y1="22" x2="88" y2="36" stroke="#8c83a3" stroke-width="7" stroke-linecap="round"/>
    <!-- Driveshaft -->
    <line x1="45" y1="75" x2="67" y2="29" stroke="#7d7496" stroke-width="8" stroke-linecap="round"/>
    <!-- Wheels -->
    <g fill="#736a8a">
      <ellipse cx="22" cy="67" rx="10" ry="17" transform="rotate(-18 22 67)"/>
      <ellipse cx="66" cy="81" rx="10" ry="17" transform="rotate(-18 66 81)"/>
      <ellipse cx="44" cy="23" rx="10" ry="16" transform="rotate(-18 44 23)"/>
      <ellipse cx="88" cy="36" rx="10" ry="16" transform="rotate(-18 88 36)"/>
    </g>
    <!-- Red center diff highlight -->
    <circle cx="56" cy="52" r="10.5" fill="none" stroke="#ef4444" stroke-width="4"/>
    <circle cx="56" cy="52" r="5" fill="#9c93b5"/>
  </g>
</svg>`,

  // Boosters matching 12_booster_popup.jpg
  boosterNitro: `
<svg viewBox="0 0 68 68" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(34 34 34)">
    <rect x="28" y="6" width="12" height="9" rx="2" fill="#3a454f" stroke="#101518" stroke-width="2.5"/>
    <path d="M21 20c0-6 5.5-9 13-9s13 3 13 9v34c0 5.5-4.5 9-13 9s-13-3.5-13-9z" fill="#1ea3f7" stroke="#101518" stroke-width="3"/>
    <path d="M25 22c0-4 2.8-6.5 6-7v41c-3.2-.5-6-2.5-6-6z" fill="#6ad1ff"/>
    <circle cx="44" cy="14" r="7" fill="#f1f5f9" stroke="#101518" stroke-width="2.4"/>
    <line x1="44" y1="14" x2="48" y2="11" stroke="#e53935" stroke-width="2.2" stroke-linecap="round"/>
  </g>
</svg>`,

  boosterTurbo: `
<svg viewBox="0 0 68 68" class="hcr-svg" aria-hidden="true">
  <g stroke="#11161b" stroke-width="2.8" stroke-linejoin="round">
    <rect x="10" y="26" width="16" height="16" rx="3" fill="#4f5f6d"/>
    <rect x="42" y="24" width="14" height="20" rx="3" fill="#4f5f6d"/>
    <rect x="20" y="18" width="28" height="32" rx="6" fill="#d93b30"/>
    <rect x="23" y="20" width="9" height="28" rx="3" fill="#f1665b" opacity="0.5"/>
    <rect x="18" y="23" width="32" height="5" fill="#708494"/>
    <rect x="18" y="40" width="32" height="5" fill="#708494"/>
    <circle cx="34" cy="34" r="6.5" fill="#2c3740"/>
  </g>
</svg>`,

  boosterFuel: `
<svg viewBox="0 0 68 68" class="hcr-svg" aria-hidden="true">
  <g transform="rotate(28 34 34)" stroke="#11161b" stroke-width="2.8" stroke-linejoin="round">
    <rect x="24" y="16" width="20" height="38" rx="6" fill="#bcc9d2"/>
    <rect x="27" y="19" width="6" height="32" rx="3" fill="#e8f0f5"/>
    <rect x="22" y="12" width="24" height="6" rx="2" fill="#e53935"/>
    <path d="M29 54v6h10v-6" fill="#596b78"/>
    <line x1="16" y1="22" x2="24" y2="22" stroke-width="3.5"/>
    <line x1="16" y1="22" x2="16" y2="12" stroke-width="3.5"/>
    <circle cx="34" cy="36" r="5" fill="#4ade80"/>
  </g>
</svg>`,

  boosterSpikes: `
<svg viewBox="0 0 68 68" class="hcr-svg" aria-hidden="true">
  <g fill="#cfdbe3" stroke="#11161b" stroke-width="2" stroke-linejoin="round">
    <polygon points="34,4 38,15 30,15"/>
    <polygon points="34,64 38,53 30,53"/>
    <polygon points="4,34 15,30 15,38"/>
    <polygon points="64,34 53,30 53,38"/>
    <polygon points="13,13 23,18 18,23"/>
    <polygon points="55,13 50,23 45,18"/>
    <polygon points="13,55 18,45 23,50"/>
    <polygon points="55,55 45,50 50,45"/>
  </g>
  <circle cx="34" cy="34" r="21" fill="#4f5469" stroke="#11161b" stroke-width="3.2"/>
  <circle cx="34" cy="34" r="10.5" fill="#8b99ab" stroke="#11161b" stroke-width="2.5"/>
  <circle cx="34" cy="34" r="4" fill="#252c36"/>
</svg>`,

  boosterParachute: `
<svg viewBox="0 0 68 68" class="hcr-svg" aria-hidden="true">
  <g stroke="#14181c" stroke-width="2.2" fill="none">
    <line x1="13" y1="30" x2="32" y2="55"/>
    <line x1="27" y1="30" x2="33" y2="55"/>
    <line x1="41" y1="30" x2="35" y2="55"/>
    <line x1="55" y1="30" x2="36" y2="55"/>
  </g>
  <path d="M10 30a24 22 0 0 1 48 0z" fill="#dc2626" stroke="#14181c" stroke-width="2.8" stroke-linejoin="round"/>
  <path d="M22 30a12 22 0 0 1 24 0z" fill="#f8fafc" stroke="#14181c" stroke-width="2.2"/>
  <path d="M29 30a5 22 0 0 1 10 0z" fill="#dc2626"/>
  <rect x="29" y="54" width="10" height="8" rx="2" fill="#475569" stroke="#14181c" stroke-width="2.2"/>
</svg>`,

  // Animated Red Toolbox split into lid + body so CSS lifts lid smoothly!
  toolbox: `
<div class="hcr-toolbox" aria-hidden="true">
  <svg viewBox="0 0 220 170" class="hcr-toolbox-svg">
    <!-- Toolbox inner dark pit -->
    <g class="hcr-toolbox-body">
      <rect x="28" y="68" width="164" height="90" rx="8" fill="#4f0b0e" stroke="#130e0e" stroke-width="5"/>
      <path d="M24 72h172l-8 82c-.5 5-4.5 9-9.5 9H41.5c-5 0-9-4-9.5-9z" fill="#bd191d" stroke="#130e0e" stroke-width="5.5" stroke-linejoin="round"/>
      <rect x="34" y="76" width="152" height="12" rx="3" fill="#e02e2e"/>
      <rect x="94" y="96" width="32" height="44" rx="5" fill="#7c0f12" stroke="#130e0e" stroke-width="3.5"/>
      <circle cx="110" cy="112" r="6" fill="#2a0a0b"/>
      <path d="M107 115h6l2 14h-10z" fill="#2a0a0b"/>
    </g>
    <!-- Hinged top lid -->
    <g class="hcr-toolbox-lid">
      <path d="M84 22h52v14h-10V30H94v6H84z" fill="#5e0d10" stroke="#130e0e" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M24 72L42 36c2-4 6-6 10-6h116c4 0 8 2 10 6l18 36z" fill="#cf1f24" stroke="#130e0e" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M40 44h140l9 20H31z" fill="#e83539" opacity="0.5"/>
      <rect x="20" y="66" width="180" height="12" rx="4" fill="#9c1417" stroke="#130e0e" stroke-width="4.5"/>
    </g>
  </svg>
</div>`,
};

export function vehicleMiniSvg(vehicleId: string, bodyColor?: string): string {
  const safeColor =
    bodyColor && /^#[0-9a-fA-F]{3,8}$/.test(bodyColor) ? bodyColor : undefined;
  if (vehicleId === 'super_hill_climber') {
    const c = safeColor ?? '#d91f26';
    return `
<svg viewBox="0 0 64 38" class="hcr-svg" aria-hidden="true">
  <g stroke="#111" stroke-width="2" stroke-linejoin="round">
    <path d="M14 21l7-11h20l8 11" fill="none" stroke="#2c333b" stroke-width="2.6"/>
    <path d="M10 21h40l5 4v5H10z" fill="${c}"/>
    <circle cx="19" cy="30" r="7" fill="#2d333b"/><circle cx="19" cy="30" r="3" fill="#9aa9b5"/>
    <circle cx="47" cy="30" r="7" fill="#2d333b"/><circle cx="47" cy="30" r="3" fill="#9aa9b5"/>
  </g>
</svg>`;
  }
  if (vehicleId === 'motocross_bike') {
    const c = safeColor ?? '#35c2e6';
    return `
<svg viewBox="0 0 64 38" class="hcr-svg" aria-hidden="true">
  <g stroke="#111" stroke-width="2" stroke-linejoin="round">
    <path d="M15 28l12-10h12l8 10M29 18l9-6 8 6" fill="none" stroke="${c}" stroke-width="4"/>
    <circle cx="17" cy="28" r="7.5" fill="#2d333b"/><circle cx="17" cy="28" r="3.2" fill="#9aa9b5"/>
    <circle cx="48" cy="28" r="7.5" fill="#2d333b"/><circle cx="48" cy="28" r="3.2" fill="#9aa9b5"/>
  </g>
</svg>`;
  }
  if (vehicleId === 'automobile') {
    const c = safeColor ?? '#2f5d38';
    return `
<svg viewBox="0 0 64 38" class="hcr-svg" aria-hidden="true">
  <g stroke="#111" stroke-width="2" stroke-linejoin="round">
    <path d="M16 10c10-3 22-3 28 2" fill="none" stroke="#1d2420" stroke-width="3.5"/>
    <line x1="20" y1="11" x2="20" y2="23" stroke="#1d2420" stroke-width="2"/>
    <path d="M14 21h28l10 6v3H14z" fill="${c}"/>
    <circle cx="19" cy="29" r="7.5" fill="#4f3e2f"/><circle cx="19" cy="29" r="3.5" fill="#c79f4b"/>
    <circle cx="48" cy="30" r="6" fill="#4f3e2f"/><circle cx="48" cy="30" r="2.6" fill="#c79f4b"/>
  </g>
</svg>`;
  }
  const c = safeColor ?? '#d91f26';
  return `
<svg viewBox="0 0 64 38" class="hcr-svg" aria-hidden="true">
  <g stroke="#111" stroke-width="2" stroke-linejoin="round">
    <line x1="12" y1="20" x2="6" y2="6" stroke="#181818" stroke-width="2"/>
    <path d="M9 19h27l5-6 3 6h9l3 3v7H9z" fill="${c}"/>
    <circle cx="19" cy="29" r="7" fill="#2d333b"/><circle cx="19" cy="29" r="3" fill="#bac8d4"/>
    <circle cx="47" cy="29" r="7" fill="#2d333b"/><circle cx="47" cy="29" r="3" fill="#bac8d4"/>
  </g>
</svg>`;
}

export function tunePartIcon(partId: string): string {
  switch (partId) {
    case 'engine':
      return ICONS.upgradeEngine;
    case 'suspension':
      return ICONS.upgradeSuspension;
    case 'tires':
      return ICONS.upgradeTires;
    case 'fourth':
    case 'awd':
    case '4wd':
    case 'drivetrain':
    case 'balance':
      return ICONS.upgradeDrivetrain;
    default:
      return ICONS.wrench;
  }
}

export function boosterIcon(boosterId: string): string {
  switch (boosterId) {
    case 'nitro':
      return ICONS.boosterNitro;
    case 'turbo':
      return ICONS.boosterTurbo;
    case 'fuelBoost':
      return ICONS.boosterFuel;
    case 'spikedTires':
      return ICONS.boosterSpikes;
    case 'parachute':
      return ICONS.boosterParachute;
    default:
      return ICONS.boosterNitro;
  }
}

export function pedalThumbSvg(pedalId: string): string {
  switch (pedalId) {
    case 'groove':
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><path d="M30 8c-12 0-16 14-14 34 1 11 5 18 14 18s12-7 13-18c2-20-1-34-13-34z" fill="#6d7880" stroke="#111" stroke-width="2.6"/><path d="M22 22c4-2 12-2 16 0M21 31c4-2 14-2 18 0M22 40c4-1 12-1 16 0" stroke="#1c2328" stroke-width="3.2" stroke-linecap="round"/></svg>`;
    case 'racing':
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><path d="M16 10h28l4 46H12z" fill="#8fa2b0" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/><circle cx="24" cy="22" r="3.8" fill="#1e2932"/><circle cx="36" cy="22" r="3.8" fill="#1e2932"/><circle cx="23" cy="36" r="4" fill="#1e2932"/><circle cx="37" cy="36" r="4" fill="#1e2932"/><circle cx="30" cy="48" r="3.4" fill="#1e2932"/></svg>`;
    case 'dino_paw':
    case 'dino':
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><g fill="#48b84c" stroke="#111" stroke-width="2.5"><path d="M18 54c-4-12-2-28 12-28s16 16 12 28c-4 6-20 6-24 0z"/><circle cx="17" cy="18" r="6"/><circle cx="30" cy="12" r="6.5"/><circle cx="43" cy="18" r="6"/></g></svg>`;
    case 'tread':
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><rect x="10" y="14" width="40" height="38" rx="7" fill="#525a61" stroke="#111" stroke-width="2.8"/><path d="M15 24l10 6 10-6 10 6M15 36l10 6 10-6 10 6" fill="none" stroke="#1d2226" stroke-width="3.5" stroke-linecap="round"/></svg>`;
    case 'golden_harp':
    case 'harp':
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><path d="M14 10c10 4 22 4 32 0l-4 44H18z" fill="#d9a438" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/><g stroke="#4f350d" stroke-width="2.2"><line x1="23" y1="16" x2="23" y2="50"/><line x1="30" y1="17" x2="30" y2="50"/><line x1="37" y1="16" x2="37" y2="50"/></g><rect x="26" y="54" width="8" height="8" fill="#b78625" stroke="#111" stroke-width="2"/></svg>`;
    default:
      return `<svg viewBox="0 0 60 66" class="hcr-svg"><rect x="25" y="48" width="10" height="14" fill="#9fb0bc" stroke="#111" stroke-width="2"/><rect x="8" y="10" width="44" height="42" rx="6" fill="#cdd9e2" stroke="#111" stroke-width="2.6"/><g fill="#3cd42c" stroke="#1b3016" stroke-width="1.4"><circle cx="20" cy="22" r="4.2"/><circle cx="30" cy="22" r="4.2"/><circle cx="40" cy="22" r="4.2"/><circle cx="20" cy="34" r="4.2"/><circle cx="30" cy="34" r="4.2"/><circle cx="40" cy="34" r="4.2"/></g><text x="30" y="47.5" font-family="Impact,Arial,sans-serif" font-size="8" text-anchor="middle" fill="#1e2932">BRAKE</text></svg>`;
  }
}

export function petThumbSvg(petId: string): string {
  switch (petId) {
    case 'dog':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.2" stroke-linejoin="round"><ellipse cx="30" cy="40" rx="14" ry="11" fill="#a66838"/><ellipse cx="29" cy="42" rx="7" ry="8" fill="#f3ede4"/><circle cx="30" cy="22" r="12" fill="#f4eee5"/><ellipse cx="18" cy="22" rx="5.5" ry="10" fill="#7c4720"/><ellipse cx="42" cy="22" rx="5.5" ry="10" fill="#7c4720"/><circle cx="26" cy="20" r="2" fill="#111"/><circle cx="34" cy="20" r="2" fill="#111"/><ellipse cx="30" cy="26" rx="3.4" ry="2.2" fill="#1d1816"/></g></svg>`;
    case 'squirrel':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.2" stroke-linejoin="round"><path d="M40 44c12-4 14-24 2-26-7-1-7 10-1 14" fill="#b8763e"/><ellipse cx="28" cy="38" rx="12" ry="12" fill="#a86832"/><ellipse cx="25" cy="40" rx="6" ry="8" fill="#ead0af"/><circle cx="27" cy="21" r="10.5" fill="#b8763e"/><polygon points="20,12 22,5 26,12" fill="#b8763e"/><polygon points="30,12 34,5 35,14" fill="#b8763e"/><circle cx="24" cy="20" r="2" fill="#111"/><circle cx="30" cy="20" r="2" fill="#111"/><circle cx="27" cy="24" r="2" fill="#1d1816"/></g></svg>`;
    case 'black_cat':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#0e1013" stroke-width="2.2" stroke-linejoin="round"><path d="M39 43c10-2 12-12 6-16" fill="none" stroke="#1b1f26" stroke-width="5" stroke-linecap="round"/><ellipse cx="28" cy="39" rx="12" ry="11" fill="#1b1f26"/><polygon points="18,19 20,7 27,15" fill="#1b1f26"/><polygon points="38,19 36,7 29,15" fill="#1b1f26"/><circle cx="28" cy="23" r="11" fill="#232832"/><circle cx="24" cy="22" r="2.5" fill="#d4ff3b"/><circle cx="32" cy="22" r="2.5" fill="#d4ff3b"/><circle cx="28" cy="27" r="1.8" fill="#ff9eb5"/></g></svg>`;
    case 'rubber_duck':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.3" stroke-linejoin="round"><path d="M12 36c0 10 8 15 19 15s19-5 19-14c0-5-5-8-10-7l-4-2H22c-6 0-10 3-10 8z" fill="#ffe124"/><circle cx="24" cy="21" r="11" fill="#ffe93b"/><path d="M32 21l11 2-2 5-10-1z" fill="#ff7d14"/><circle cx="25" cy="18.5" r="2.2" fill="#111"/></g></svg>`;
    case 'tabby_cat':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.2" stroke-linejoin="round"><ellipse cx="28" cy="39" rx="12" ry="11" fill="#8f6f52"/><polygon points="18,19 20,7 27,15" fill="#8f6f52"/><polygon points="38,19 36,7 29,15" fill="#8f6f52"/><circle cx="28" cy="23" r="11" fill="#a18061"/><path d="M28 12v6M23 14l2 5M33 14l-2 5" stroke="#473321" stroke-width="2.2"/><circle cx="24" cy="22" r="2.1" fill="#84f26b"/><circle cx="32" cy="22" r="2.1" fill="#84f26b"/><circle cx="28" cy="27" r="2" fill="#e69da6"/></g></svg>`;
    default:
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><path d="M18 16l24 24M42 16L18 40" stroke="#151b14" stroke-width="11" stroke-linecap="round"/><path d="M18 16l24 24M42 16L18 40" stroke="#f8fafc" stroke-width="6.5" stroke-linecap="round"/></svg>`;
  }
}

export function driverThumbSvg(driverId: string): string {
  switch (driverId) {
    case 'stunt_helmet':
    case 'helmet':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.4" stroke-linejoin="round"><circle cx="30" cy="27" r="18" fill="#f8fafc"/><path d="M14 27h32" stroke="#e53935" stroke-width="6"/><rect x="28" y="21" width="19" height="11" rx="4" fill="#1e293b"/><path d="M32 23h10" stroke="#7dd3fc" stroke-width="2.5"/></g></svg>`;
    case 'top_hat':
    case 'tophat':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.2" stroke-linejoin="round"><circle cx="30" cy="34" r="12" fill="#e5b895"/><rect x="19" y="8" width="22" height="18" rx="2" fill="#1e2329"/><rect x="19" y="21" width="22" height="4" fill="#c82333"/><rect x="12" y="24" width="36" height="5" rx="2" fill="#1e2329"/><path d="M24 38c3-3 9-3 12 0" fill="none" stroke="#4f3727" stroke-width="3.2" stroke-linecap="round"/></g></svg>`;
    case 'arctic_parka':
    case 'parka':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.3" stroke-linejoin="round"><circle cx="30" cy="28" r="18" fill="#2563eb"/><circle cx="30" cy="29" r="13" fill="#e2e8f0"/><circle cx="30" cy="29" r="9.5" fill="#e5b895"/><circle cx="27" cy="27" r="1.8" fill="#111"/><circle cx="33" cy="27" r="1.8" fill="#111"/></g></svg>`;
    case 'space_suit':
    case 'spacesuit':
      return `<svg viewBox="0 0 60 56" class="hcr-svg"><g stroke="#141414" stroke-width="2.4" stroke-linejoin="round"><circle cx="30" cy="28" r="19" fill="#e2e8f0"/><rect x="18" y="18" width="24" height="18" rx="8" fill="#38bdf8"/><path d="M22 22c3-2 8-2 12 0" stroke="#e0f2fe" stroke-width="2.5" stroke-linecap="round"/></g></svg>`;
    default:
      return ICONS.driverHead;
  }
}

export function achievementBadgeSvg(completed: boolean): string {
  if (completed) {
    return `<svg viewBox="0 0 36 36" class="hcr-svg"><circle cx="18" cy="18" r="15" fill="#2f3f48" stroke="#ffd22e" stroke-width="2.6"/><polygon points="18,7 21.2,13.5 28.4,14.5 23.2,19.5 24.4,26.5 18,23.2 11.6,26.5 12.8,19.5 7.6,14.5 14.8,13.5" fill="#ffd22e" stroke="#181818" stroke-width="1.4"/></svg>`;
  }
  return `<svg viewBox="0 0 36 36" class="hcr-svg"><circle cx="18" cy="18" r="15" fill="#222d34" stroke="#475861" stroke-width="2.4"/><polygon points="18,8 21,14 27.5,15 22.8,19.5 24,26 18,23 12,26 13.2,19.5 8.5,15 15,14" fill="#394952" stroke="#1a2228" stroke-width="1.2"/></svg>`;
}

export function formatSpacedNumber(value: number): string {
  const n = Math.floor(Math.max(0, Number.isFinite(value) ? value : 0));
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
