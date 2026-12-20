// High-DPI Canvas2D helpers, color math, deterministic hashing, and shared icon painters.
// Zero dependencies on game/physics layers so it can be shared cleanly across render modules.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudHitRects {
  brake: Rect | null;
  gas: Rect | null;
  nitro: Rect | null;
  pause: Rect | null;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export const FONT_DISPLAY =
  '"Impact", "Arial Narrow", "Oswald", "Franklin Gothic Heavy", "Roboto Condensed", system-ui, sans-serif';
export const FONT_UI =
  '"Arial Narrow", "Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export const INK = '#161914';
export const INK_SOFT = 'rgba(20, 22, 18, 0.72)';

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Fast deterministic hash returning [0, 1) */
export function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Fast deterministic 2D hash returning [0, 1) */
export function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Formats integer with spaces between thousands, e.g. 13375 -> "13 375" */
export function formatSpacedNumber(value: number): string {
  const rounded = Math.round(value);
  const neg = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString();
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ' ';
    out += digits[i];
  }
  return neg + out;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 128, g: 128, b: 128 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const k = clamp(t, 0, 1);
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(lerp(a.r, b.r, k), lerp(a.g, b.g, k), lerp(a.b, b.b, k));
}

export function shadeColor(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  if (factor >= 0) {
    return rgbToHex(lerp(r, 255, factor), lerp(g, 255, factor), lerp(b, 255, factor));
  }
  const dark = 1 + clamp(factor, -1, 0);
  return rgbToHex(r * dark, g * dark, b * dark);
}

export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

/**
 * Resizes canvas backing store for high-DPI rendering (capped at 2x for crisp 60fps perf).
 * Returns CSS logical dimensions and effective DPR.
 */
export function resizeCanvasForDpr(
  canvas: HTMLCanvasElement,
  cssWidth?: number,
  cssHeight?: number,
  maxDpr = 2
): { width: number; height: number; dpr: number } {
  const w = Math.max(1, Math.round(cssWidth ?? canvas.clientWidth ?? canvas.width ?? 1));
  const h = Math.max(1, Math.round(cssHeight ?? canvas.clientHeight ?? canvas.height ?? 1));
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const dpr = clamp(rawDpr, 1, maxDpr);
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { width: w, height: h, dpr };
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawStrokedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    font?: string;
    size?: number;
    fill?: string;
    stroke?: string;
    lineWidth?: number;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    shadowColor?: string;
    shadowOffsetY?: number;
    shadowBlur?: number;
    letterSpacing?: number;
  } = {}
): void {
  const size = opts.size ?? 24;
  ctx.save();
  ctx.font = opts.font ?? `900 ${size}px ${FONT_DISPLAY}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = opts.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const strokeW = opts.lineWidth ?? Math.max(2.5, size * 0.16);
  if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = opts.shadowOffsetY ?? Math.max(1.5, size * 0.08);
    ctx.shadowBlur = opts.shadowBlur ?? 0;
  }

  ctx.strokeStyle = opts.stroke ?? INK;
  ctx.lineWidth = strokeW;
  ctx.strokeText(text, x, y);

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = opts.fill ?? '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawCoilSpring(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coils = 5,
  amplitude = 4.5,
  color = '#d2d7de',
  outline = INK,
  lineWidth = 2.4
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return;
  const nx = -dy / len;
  const ny = dx / len;

  // Inner damper rod (purely proportional widths so world-space meter scale works!)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lineWidth * 2.15;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = '#5c6470';
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Outer coil zig-zag
  const buildPath = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const segs = coils * 2;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const side = i % 2 === 1 ? 1 : -1;
      const px = x1 + dx * t + nx * amplitude * side;
      const py = y1 + dy * t + ny * amplitude * side;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(x2, y2);
  };

  buildPath();
  ctx.strokeStyle = outline;
  ctx.lineWidth = lineWidth * 1.9;
  ctx.stroke();

  buildPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth * 0.9;
  ctx.stroke();
  ctx.restore();
}

/** Shared glossy red fuel jerrycan icon (world collectible + HUD) */
export function drawJerrycan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pulse = 0
): void {
  const s = size * (1 + pulse * 0.05);
  const w = s * 0.84;
  const h = s;
  ctx.save();
  ctx.translate(x, y);

  // Spout cap on top-right corner
  ctx.fillStyle = '#333b44';
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.068;
  roundRectPath(ctx, w * 0.14, -h * 0.56, w * 0.24, h * 0.16, s * 0.04);
  ctx.fill();
  ctx.stroke();

  // Handle cutout bar
  ctx.fillStyle = '#c81c18';
  roundRectPath(ctx, -w * 0.36, -h * 0.52, w * 0.44, h * 0.18, s * 0.05);
  ctx.fill();
  ctx.stroke();

  // Main jerrycan body
  const bodyGrad = ctx.createLinearGradient(-w * 0.5, -h * 0.4, w * 0.5, h * 0.5);
  bodyGrad.addColorStop(0, '#ff4136');
  bodyGrad.addColorStop(0.45, '#dc1c1a');
  bodyGrad.addColorStop(1, '#8c0e11');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -h * 0.22);
  ctx.lineTo(-w * 0.18, -h * 0.42);
  ctx.lineTo(w * 0.42, -h * 0.42);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.42, w * 0.5, -h * 0.3);
  ctx.lineTo(w * 0.5, h * 0.38);
  ctx.quadraticCurveTo(w * 0.5, h * 0.48, w * 0.38, h * 0.48);
  ctx.lineTo(-w * 0.38, h * 0.48);
  ctx.quadraticCurveTo(-w * 0.5, h * 0.48, -w * 0.5, h * 0.36);
  ctx.lineTo(-w * 0.5, -h * 0.1);
  ctx.quadraticCurveTo(-w * 0.5, -h * 0.18, -w * 0.46, -h * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Handle inner cutout hole
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRectPath(ctx, -w * 0.24, -h * 0.35, w * 0.32, h * 0.08, s * 0.03);
  ctx.fill();

  // Embossed cross/rectangle panel on side
  ctx.strokeStyle = 'rgba(80, 0, 0, 0.55)';
  ctx.lineWidth = s * 0.042;
  roundRectPath(ctx, -w * 0.3, -h * 0.12, w * 0.6, h * 0.44, s * 0.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.18, -h * 0.02);
  ctx.lineTo(w * 0.18, h * 0.22);
  ctx.moveTo(w * 0.18, -h * 0.02);
  ctx.lineTo(-w * 0.18, h * 0.22);
  ctx.strokeStyle = 'rgba(255, 160, 140, 0.42)';
  ctx.stroke();

  // Specular left-edge highlight
  ctx.fillStyle = 'rgba(255, 220, 210, 0.48)';
  roundRectPath(ctx, -w * 0.38, -h * 0.08, w * 0.11, h * 0.38, s * 0.04);
  ctx.fill();

  ctx.restore();
}

/** Shared gold coin painter (supports denomination text 5/25/100/500 or blank crown/emblem) */
export function drawCoinIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  value?: number,
  squashX = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.max(0.18, squashX), 1);

  const outerGrad = ctx.createRadialGradient(
    -radius * 0.3,
    -radius * 0.35,
    radius * 0.08,
    0,
    0,
    radius
  );
  if (value === 500) {
    outerGrad.addColorStop(0, '#fff7b2');
    outerGrad.addColorStop(0.55, '#ffd429');
    outerGrad.addColorStop(1, '#cf7d0a');
  } else if (value === 100) {
    outerGrad.addColorStop(0, '#fff39e');
    outerGrad.addColorStop(0.58, '#ffc71c');
    outerGrad.addColorStop(1, '#c97600');
  } else if (value === 25) {
    outerGrad.addColorStop(0, '#ffef8c');
    outerGrad.addColorStop(0.6, '#ffbe14');
    outerGrad.addColorStop(1, '#ba6e04');
  } else {
    outerGrad.addColorStop(0, '#ffe87c');
    outerGrad.addColorStop(0.62, '#f5b312');
    outerGrad.addColorStop(1, '#ab6204');
  }

  ctx.fillStyle = outerGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = radius * 0.13;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner embossed ring
  ctx.strokeStyle = '#d48208';
  ctx.lineWidth = radius * 0.085;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.74, 0, Math.PI * 2);
  ctx.stroke();

  // Inner specular crescent
  ctx.strokeStyle = 'rgba(255, 255, 230, 0.78)';
  ctx.lineWidth = radius * 0.095;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();

  if (value !== undefined) {
    const label = String(value);
    const fontScale =
      label.length >= 3 ? 0.78 : label.length === 2 ? 0.96 : 1.12;
    // Scale up cleanly so sub-1px world radii still get crisp Chromium DirectWrite text
    const pxFont = 32;
    ctx.save();
    ctx.translate(0, radius * 0.05);
    const inv = (radius * fontScale) / pxFont;
    ctx.scale(inv, inv);
    ctx.font = `900 ${pxFont}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = pxFont * 0.16;
    ctx.strokeStyle = '#8b4e00';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = '#fff5b0';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  } else {
    // Classic small emblem dot/gear motif for HUD coin icon
    ctx.fillStyle = '#ffe975';
    ctx.strokeStyle = '#b46b00';
    ctx.lineWidth = radius * 0.085;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Shared faceted cyan diamond gem painter */
export function drawGemIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shimmer = 0
): void {
  const r = size * 0.5;
  ctx.save();
  ctx.translate(x, y);

  // Subtle glow aura in world
  if (shimmer > 0) {
    ctx.fillStyle = `rgba(90, 235, 255, ${0.22 * shimmer})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer silhouette
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.76);
  ctx.lineTo(r * 0.62, -r * 0.76);
  ctx.lineTo(r * 0.98, -r * 0.18);
  ctx.lineTo(0, r * 0.94);
  ctx.lineTo(-r * 0.98, -r * 0.18);
  ctx.closePath();

  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#c6ffff');
  grad.addColorStop(0.45, '#25d5ff');
  grad.addColorStop(1, '#0c6dc2');
  ctx.fillStyle = grad;
  ctx.fill();

  // Internal facets
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.76);
  ctx.lineTo(0, -r * 0.18);
  ctx.lineTo(-r * 0.98, -r * 0.18);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-r * 0.44, -r * 0.76);
  ctx.lineTo(r * 0.44, -r * 0.76);
  ctx.lineTo(r * 0.56, -r * 0.18);
  ctx.lineTo(-r * 0.56, -r * 0.18);
  ctx.closePath();
  ctx.fillStyle = 'rgba(210,255,255,0.5)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.18);
  ctx.lineTo(r * 0.98, -r * 0.18);
  ctx.lineTo(0, r * 0.94);
  ctx.closePath();
  ctx.fillStyle = 'rgba(6, 72, 160, 0.35)';
  ctx.fill();

  // Inner facet crisp lines
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = size * 0.032;
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, -r * 0.18);
  ctx.lineTo(r * 0.98, -r * 0.18);
  ctx.moveTo(-r * 0.56, -r * 0.18);
  ctx.lineTo(0, r * 0.94);
  ctx.lineTo(r * 0.56, -r * 0.18);
  ctx.moveTo(-r * 0.56, -r * 0.18);
  ctx.lineTo(-r * 0.44, -r * 0.76);
  ctx.moveTo(r * 0.56, -r * 0.18);
  ctx.lineTo(r * 0.44, -r * 0.76);
  ctx.stroke();

  // Dark cartoon outline
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.76);
  ctx.lineTo(r * 0.62, -r * 0.76);
  ctx.lineTo(r * 0.98, -r * 0.18);
  ctx.lineTo(0, r * 0.94);
  ctx.lineTo(-r * 0.98, -r * 0.18);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.068;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

/** Shared gold crown badge (used above BEST distance flag & HUD best label) */
export function drawCrownIcon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, h * 0.36);
  ctx.lineTo(-w * 0.52, -h * 0.36);
  ctx.lineTo(-w * 0.2, 0);
  ctx.lineTo(0, -h * 0.46);
  ctx.lineTo(w * 0.2, 0);
  ctx.lineTo(w * 0.52, -h * 0.36);
  ctx.lineTo(w * 0.48, h * 0.36);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.4);
  grad.addColorStop(0, '#fff27a');
  grad.addColorStop(0.6, '#ffc81c');
  grad.addColorStop(1, '#c97e06');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = h * 0.1;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Shared star stage-target badge with optional green checkmark */
export function drawStarBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  checked: boolean
): void {
  ctx.save();
  ctx.translate(x, y);

  // Outer blue-steel ring
  ctx.fillStyle = '#53b8d9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = radius * 0.12;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner dark circle
  ctx.fillStyle = '#18242e';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.fill();

  // 5-pointed gold star
  const outerR = radius * 0.56;
  const innerR = radius * 0.24;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd529';
  ctx.strokeStyle = '#995c00';
  ctx.lineWidth = radius * 0.055;
  ctx.fill();
  ctx.stroke();

  // Green checkmark overlay badge at bottom-right
  if (checked) {
    ctx.beginPath();
    ctx.moveTo(radius * 0.18, radius * 0.45);
    ctx.lineTo(radius * 0.44, radius * 0.72);
    ctx.lineTo(radius * 0.88, radius * 0.16);
    ctx.strokeStyle = INK;
    ctx.lineWidth = radius * 0.26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = '#53f244';
    ctx.lineWidth = radius * 0.14;
    ctx.stroke();
  }

  ctx.restore();
}

/** Angled blue Nitro Booster bottle used in HUD bottom-center and buttons */
export function drawNitroBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  active = false,
  hasStock = true
): void {
  ctx.save();
  ctx.translate(x, y);

  // Dark metallic circular backing socket matching 05_play_fuel_coins.jpg
  ctx.fillStyle = active ? 'rgba(0, 175, 255, 0.35)' : 'rgba(22, 30, 36, 0.62)';
  ctx.strokeStyle = active ? '#66f2ff' : INK;
  ctx.lineWidth = size * 0.055;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner metallic ring bevel
  ctx.strokeStyle = active ? 'rgba(180,255,255,0.8)' : 'rgba(190,210,225,0.35)';
  ctx.lineWidth = size * 0.032;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.47, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(0.58);
  const bw = size * 0.34;
  const bh = size * 0.72;

  // Bottle glow when firing
  if (active) {
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = size * 0.4;
  }

  // Bottle body
  const bGrad = ctx.createLinearGradient(-bw * 0.5, 0, bw * 0.5, 0);
  if (hasStock || active) {
    bGrad.addColorStop(0, '#5ed8ff');
    bGrad.addColorStop(0.42, '#1393e3');
    bGrad.addColorStop(1, '#084e94');
  } else {
    bGrad.addColorStop(0, '#6290aa');
    bGrad.addColorStop(0.5, '#2b6185');
    bGrad.addColorStop(1, '#193b54');
  }
  ctx.fillStyle = bGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.048;
  roundRectPath(ctx, -bw * 0.5, -bh * 0.3, bw, bh * 0.78, bw * 0.46);
  ctx.fill();
  ctx.stroke();

  // Gloss stripe
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  roundRectPath(ctx, -bw * 0.3, -bh * 0.16, bw * 0.14, bh * 0.48, bw * 0.07);
  ctx.fill();

  // Valve / nozzle top
  ctx.fillStyle = '#5e6670';
  roundRectPath(ctx, -bw * 0.28, -bh * 0.46, bw * 0.56, bh * 0.18, bw * 0.06);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e0392d';
  ctx.beginPath();
  ctx.arc(0, -bh * 0.48, bw * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
