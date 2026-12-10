import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SPRITES_DIR = path.resolve(process.cwd(), 'public/sprites');
fs.mkdirSync(SPRITES_DIR, { recursive: true });

// =========================================================
// FAST PNG ENCODER (Zero native deps)
// =========================================================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function savePng(filename, width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(SPRITES_DIR, filename), png);
}

// =========================================================
// FAST 2D RASTER PRIMITIVES ON RGBA BUFFER
// =========================================================
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

class Canvas2DBuffer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.buf = Buffer.alloc(w * h * 4);
  }

  blend(x, y, r, g, b, a = 1) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const ix = x | 0;
    const iy = y | 0;
    const idx = (iy * this.w + ix) * 4;
    if (a >= 0.999) {
      this.buf[idx] = r;
      this.buf[idx + 1] = g;
      this.buf[idx + 2] = b;
      this.buf[idx + 3] = 255;
      return;
    }
    const sa = a;
    const da = this.buf[idx + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    this.buf[idx] = Math.round((r * sa + this.buf[idx] * da * (1 - sa)) / outA);
    this.buf[idx + 1] = Math.round((g * sa + this.buf[idx + 1] * da * (1 - sa)) / outA);
    this.buf[idx + 2] = Math.round((b * sa + this.buf[idx + 2] * da * (1 - sa)) / outA);
    this.buf[idx + 3] = Math.round(outA * 255);
  }

  fillRect(x, y, w, h, rgb, a = 1) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blend(px, py, rgb[0], rgb[1], rgb[2], a);
      }
    }
  }

  strokeRect(x, y, w, h, thickness, rgb, a = 1) {
    this.fillRect(x, y, w, thickness, rgb, a);
    this.fillRect(x, y + h - thickness, w, thickness, rgb, a);
    this.fillRect(x, y, thickness, h, rgb, a);
    this.fillRect(x + w - thickness, y, thickness, h, rgb, a);
  }

  fillCircle(cx, cy, r, rgb, a = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r;
        if (d < 0.75) {
          const cov = Math.max(0, Math.min(1, 0.75 - d));
          this.blend(x, y, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

  strokeCircle(cx, cy, r, thickness, rgb, a = 1, startAng = -Math.PI, endAng = Math.PI) {
    const halfT = thickness / 2;
    const maxR = r + halfT + 1;
    const x0 = Math.max(0, Math.floor(cx - maxR));
    const y0 = Math.max(0, Math.floor(cy - maxR));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + maxR));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + maxR));
    const fullCircle = Math.abs(endAng - startAng) >= Math.PI * 1.99;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const dist = Math.hypot(dx, dy);
        const edge = Math.abs(dist - r) - halfT;
        if (edge < 0.75) {
          if (!fullCircle) {
            const ang = Math.atan2(dy, dx);
            if (!angleInRange(ang, startAng, endAng)) continue;
          }
          const cov = Math.max(0, Math.min(1, 0.75 - edge));
          this.blend(x, y, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

  fillRoundedRect(x, y, w, h, radius, rgb, a = 1) {
    const r = Math.min(radius, w / 2, h / 2);
    const x0 = Math.max(0, Math.floor(x - 1));
    const y0 = Math.max(0, Math.floor(y - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(x + w + 1));
    const y1 = Math.min(this.h - 1, Math.ceil(y + h + 1));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const bx = w / 2 - r;
    const by = h / 2 - r;

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const qx = Math.abs(px + 0.5 - cx) - bx;
        const qy = Math.abs(py + 0.5 - cy) - by;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
        if (d < 0.75) {
          const cov = Math.max(0, Math.min(1, 0.75 - d));
          this.blend(px, py, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

  strokeRoundedRect(x, y, w, h, radius, thickness, rgb, a = 1) {
    const r = Math.min(radius, w / 2, h / 2);
    const halfT = thickness / 2;
    const x0 = Math.max(0, Math.floor(x - halfT - 1));
    const y0 = Math.max(0, Math.floor(y - halfT - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(x + w + halfT + 1));
    const y1 = Math.min(this.h - 1, Math.ceil(y + h + halfT + 1));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const bx = w / 2 - r;
    const by = h / 2 - r;

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const qx = Math.abs(px + 0.5 - cx) - bx;
        const qy = Math.abs(py + 0.5 - cy) - by;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
        const edge = Math.abs(d) - halfT;
        if (edge < 0.75) {
          const cov = Math.max(0, Math.min(1, 0.75 - edge));
          this.blend(px, py, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

  drawLine(x1, y1, x2, y2, thickness, rgb, a = 1) {
    const halfT = thickness / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - halfT - 1));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x1, x2) + halfT + 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - halfT - 1));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y1, y2) + halfT + 1));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = Math.max(0, Math.min(1, ((px + 0.5 - x1) * dx + (py + 0.5 - y1) * dy) / lenSq));
        const d = Math.hypot(px + 0.5 - (x1 + t * dx), py + 0.5 - (y1 + t * dy)) - halfT;
        if (d < 0.75) {
          const cov = Math.max(0, Math.min(1, 0.75 - d));
          this.blend(px, py, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }

  fillPolygon(pts, rgb, a = 1) {
    let minX = this.w, minY = this.h, maxX = 0, maxY = 0;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    minX = Math.max(0, Math.floor(minX - 1));
    minY = Math.max(0, Math.floor(minY - 1));
    maxX = Math.min(this.w - 1, Math.ceil(maxX + 1));
    maxY = Math.min(this.h - 1, Math.ceil(maxY + 1));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const x = px + 0.5;
        const y = py + 0.5;
        let inside = false;
        let minD = Infinity;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) {
            inside = !inside;
          }
          const dx = xj - xi;
          const dy = yj - yi;
          const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / (dx * dx + dy * dy + 1e-9)));
          const d = Math.hypot(x - (xi + t * dx), y - (yi + t * dy));
          if (d < minD) minD = d;
        }
        const signed = inside ? -minD : minD;
        if (signed < 0.75) {
          const cov = Math.max(0, Math.min(1, 0.75 - signed));
          this.blend(px, py, rgb[0], rgb[1], rgb[2], a * cov);
        }
      }
    }
  }
}

function angleInRange(a, start, end) {
  const tau = Math.PI * 2;
  const norm = (v) => ((v % tau) + tau) % tau;
  const na = norm(a);
  const ns = norm(start);
  const ne = norm(end);
  if (ns <= ne) return na >= ns && na <= ne;
  return na >= ns || na <= ne;
}

function starPoints(cx, cy, spikes, outerR, innerR) {
  const pts = [];
  let rot = -Math.PI / 2;
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(rot) * r, cy + Math.sin(rot) * r]);
    rot += step;
  }
  return pts;
}

// =========================================================
// GENERATE ARENAS (960x540)
// =========================================================
const ARENAS = {
  golden: {
    apronBg: '#7a5a12',
    turfA: '#c6931b',
    turfB: '#b58415',
    lineColor: '#fff8dc',
    railLight: '#f1f5f9',
    railMid: '#94a3b8',
    railDark: '#475569',
    bannerTop: ['#c83232', '#17854b', '#c83232'],
    bannerBottom: ['#eab308', '#1e293b', '#eab308'],
  },
  emerald: {
    apronBg: '#1b4d24',
    turfA: '#2ea043',
    turfB: '#268a38',
    lineColor: '#ffffff',
    railLight: '#f8fafc',
    railMid: '#94a3b8',
    railDark: '#334155',
    bannerTop: ['#2563eb', '#facc15', '#2563eb'],
    bannerBottom: ['#ef4444', '#ffffff', '#ef4444'],
  },
  arcade: {
    apronBg: '#1e3a5f',
    turfA: '#3b82f6',
    turfB: '#2563eb',
    lineColor: '#eff6ff',
    railLight: '#fef3c7',
    railMid: '#f59e0b',
    railDark: '#92400e',
    bannerTop: ['#f97316', '#fde047', '#f97316'],
    bannerBottom: ['#10b981', '#0f172a', '#10b981'],
  },
};

function drawBanner(c, x, y, w, h, colors) {
  c.fillRoundedRect(x + 3, y + 4, w, h, 8, [0, 0, 0], 0.28);
  const stripeW = w / colors.length;
  colors.forEach((hex, idx) => {
    c.fillRect(x + idx * stripeW, y + 2, stripeW + 1, h - 4, hexToRgb(hex), 1);
  });
  c.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 4, 1.5, [255, 255, 255], 0.35);
  c.strokeRoundedRect(x, y, w, h, 8, 3, hexToRgb('#1e293b'), 1);
}

function drawGoal(c, isLeft, arena) {
  const L = 136, R = 824, GT = 189, GB = 351, GH = 162, GD = 48;
  const gx = isLeft ? L - GD : R;
  const lineX = isLeft ? L : R;
  const ink = hexToRgb('#1e293b');
  const railLight = hexToRgb(arena.railLight);
  const red = hexToRgb('#ef4444');

  c.fillRoundedRect(gx + (isLeft ? -3 : 3), GT + 4, GD, GH, 10, [0, 0, 0], 0.25);
  c.fillRoundedRect(gx, GT, GD, GH, 8, [255, 255, 255], 0.16);

  // Net mesh
  for (let i = 6; i < GD - 4; i += 10) {
    c.drawLine(gx + i, GT + 4, gx + i, GB - 4, 1.4, [255, 255, 255], 0.45);
  }
  for (let j = GT + 10; j < GB - 6; j += 12) {
    c.drawLine(gx + 4, j, gx + GD - 4, j, 1.4, [255, 255, 255], 0.45);
  }

  // Goal outer bar
  const backX = isLeft ? gx + 4 : gx + GD - 4;
  c.drawLine(lineX, GT, backX, GT, 9, ink, 1);
  c.drawLine(backX, GT, backX, GB, 9, ink, 1);
  c.drawLine(backX, GB, lineX, GB, 9, ink, 1);

  c.drawLine(lineX, GT, backX, GT, 5, railLight, 1);
  c.drawLine(backX, GT, backX, GB, 5, railLight, 1);
  c.drawLine(backX, GB, lineX, GB, 5, railLight, 1);

  // Goalposts
  [GT, GB].forEach((py) => {
    c.fillCircle(lineX, py, 9.5, ink, 1);
    c.fillCircle(lineX, py, 7, [248, 250, 252], 1);
    c.fillCircle(lineX - 1, py - 1, 3.2, red, 1);
  });
}

function generateArenaPng(name, arena) {
  const W = 960, H = 540;
  const c = new Canvas2DBuffer(W, H);
  const apron = hexToRgb(arena.apronBg);
  const turfA = hexToRgb(arena.turfA);
  const turfB = hexToRgb(arena.turfB);
  const lineRgb = hexToRgb(arena.lineColor);
  const ink = hexToRgb('#1e293b');
  const railDark = hexToRgb(arena.railDark);
  const railMid = hexToRgb(arena.railMid);
  const railLight = hexToRgb(arena.railLight);

  c.fillRect(0, 0, W, H, apron, 1);
  for (let x = 0; x < W; x += 64) {
    c.fillRect(x, 0, 32, H, [255, 255, 255], 0.04);
  }

  // Flanking stadium banners
  drawBanner(c, 18, 56, 78, 194, arena.bannerTop);
  drawBanner(c, 18, 288, 78, 194, arena.bannerBottom);
  drawBanner(c, W - 96, 56, 78, 194, arena.bannerTop);
  drawBanner(c, W - 96, 288, 78, 194, arena.bannerBottom);

  const PX = 136, PY = 44, PW = 688, PH = 452, CR = 24;
  const L = PX, R = PX + PW, T = PY, B = PY + PH;
  const CX = PX + PW / 2, CY = PY + PH / 2;
  const GT = 189, GB = 351;

  // Pitch shadow
  c.fillRoundedRect(PX - 10, PY - 6, PW + 20, PH + 22, CR + 10, [0, 0, 0], 0.35);

  // Pitch turf stripes
  const stripeW = PW / 10;
  for (let i = 0; i < 10; i++) {
    c.fillRect(PX + i * stripeW, PY, stripeW + 1, PH, i % 2 === 0 ? turfA : turfB, 1);
  }

  // Pitch markings
  c.strokeRoundedRect(PX + 12, PY + 12, PW - 24, PH - 24, CR - 8, 3, lineRgb, 0.85);
  c.drawLine(CX, PY + 12, CX, B - 12, 3, lineRgb, 0.85);
  c.strokeCircle(CX, CY, 64, 3, lineRgb, 0.85);
  c.fillCircle(CX, CY, 6, lineRgb, 0.9);

  // Penalty boxes
  const boxW = 102, boxH = 224, smallW = 42, smallH = 128;
  c.strokeRect(L + 12, CY - boxH / 2, boxW, boxH, 3, lineRgb, 0.85);
  c.strokeRect(L + 12, CY - smallH / 2, smallW, smallH, 3, lineRgb, 0.85);
  c.strokeCircle(L + 90, CY, 44, 3, lineRgb, 0.85, -0.92, 0.92);

  c.strokeRect(R - 12 - boxW, CY - boxH / 2, boxW, boxH, 3, lineRgb, 0.85);
  c.strokeRect(R - 12 - smallW, CY - smallH / 2, smallW, smallH, 3, lineRgb, 0.85);
  c.strokeCircle(R - 90, CY, 44, 3, lineRgb, 0.85, Math.PI - 0.92, Math.PI + 0.92);

  // Molded perimeter rail with open goal mouths
  const drawRail = (width, rgb) => {
    // Top half
    c.drawLine(L, GT, L, T + CR, width, rgb, 1);
    c.strokeCircle(L + CR, T + CR, CR, width, rgb, 1, Math.PI, -Math.PI / 2);
    c.drawLine(L + CR, T, R - CR, T, width, rgb, 1);
    c.strokeCircle(R - CR, T + CR, CR, width, rgb, 1, -Math.PI / 2, 0);
    c.drawLine(R, T + CR, R, GT, width, rgb, 1);

    // Bottom half
    c.drawLine(L, GB, L, B - CR, width, rgb, 1);
    c.strokeCircle(L + CR, B - CR, CR, width, rgb, 1, Math.PI / 2, Math.PI);
    c.drawLine(L + CR, B, R - CR, B, width, rgb, 1);
    c.strokeCircle(R - CR, B - CR, CR, width, rgb, 1, 0, Math.PI / 2);
    c.drawLine(R, B - CR, R, GB, width, rgb, 1);
  };

  drawRail(15, ink);
  drawRail(11, railDark);
  drawRail(7.5, railMid);
  drawRail(3, railLight);

  // Goals
  drawGoal(c, true, arena);
  drawGoal(c, false, arena);

  savePng(`arena_${name}.png`, W, H, c.buf);
}

// =========================================================
// GENERATE CARTOON PUCKS (64x64)
// =========================================================
const KITS = {
  blue: { primary: '#2563eb', dark: '#1d4ed8', light: '#60a5fa', rim: '#e2e8f0' },
  green: { primary: '#16a34a', dark: '#15803d', light: '#4ade80', rim: '#fef3c7' },
  orange: { primary: '#ea580c', dark: '#c2410c', light: '#fb923c', rim: '#fffbeb' },
  red: { primary: '#e11d48', dark: '#9f1239', light: '#fb7185', rim: '#e2e8f0' },
};

function generatePuckPng(name, kit) {
  const S = 64, cx = 32, cy = 32;
  const c = new Canvas2DBuffer(S, S);
  const ink = hexToRgb('#1e293b');
  const rim = hexToRgb(kit.rim);
  const pri = hexToRgb(kit.primary);
  const dark = hexToRgb(kit.dark);
  const light = hexToRgb(kit.light);

  c.fillCircle(cx + 2, cy + 4, 25, [0, 0, 0], 0.34);
  c.fillCircle(cx, cy, 26, ink, 1);
  c.fillCircle(cx, cy, 23.5, rim, 1);

  // Bottle-cap ridges
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    c.drawLine(
      cx + Math.cos(a) * 19.5,
      cy + Math.sin(a) * 19.5,
      cx + Math.cos(a) * 23,
      cy + Math.sin(a) * 23,
      1.6,
      ink,
      0.24
    );
  }

  c.fillCircle(cx, cy, 18.5, ink, 1);
  c.fillCircle(cx, cy, 16.5, pri, 1);
  c.fillCircle(cx, cy - 3, 12.5, light, 0.38);
  c.strokeCircle(cx, cy, 13.5, 1.5, [255, 255, 255], 0.35);

  // Star shadow + white star
  c.fillPolygon(starPoints(cx, cy + 1.5, 5, 10.5, 4.6), dark, 0.65);
  c.fillPolygon(starPoints(cx, cy, 5, 10, 4.4), [255, 255, 255], 1);

  // Top dome gloss
  c.fillCircle(cx - 5, cy - 9, 4.2, [255, 255, 255], 0.34);

  savePng(`puck_${name}.png`, S, S, c.buf);
}

// =========================================================
// GENERATE TOY BALL (36x36) & TURN GLOW (76x76)
// =========================================================
function generateBallPng() {
  const S = 36, cx = 18, cy = 18;
  const c = new Canvas2DBuffer(S, S);
  const ink = hexToRgb('#1e293b');

  c.fillCircle(cx, cy, 14, ink, 1);
  c.fillCircle(cx, cy, 12, [248, 250, 252], 1);
  c.fillCircle(cx + 2, cy + 2, 9.5, [203, 213, 225], 0.38);

  c.fillPolygon(starPoints(cx, cy, 5, 4.6, 3.9), ink, 1);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    const px = cx + Math.cos(a) * 10.2;
    const py = cy + Math.sin(a) * 10.2;
    c.drawLine(cx, cy, px, py, 1.2, ink, 0.7);
    c.fillCircle(px, py, 3.2, ink, 1);
  }
  c.strokeCircle(cx, cy, 13, 2.2, ink, 1);
  c.fillCircle(cx - 4.2, cy - 4.5, 2.5, [255, 255, 255], 0.85);
  savePng('toy_ball.png', S, S, c.buf);
}

function generateGlowPng() {
  const S = 76, cx = 38, cy = 38;
  const c = new Canvas2DBuffer(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= 18 && d <= 36) {
        const t = 1 - (d - 18) / 18;
        c.blend(x, y, 255, 255, 255, t * 0.88);
      } else if (d < 18) {
        c.blend(x, y, 255, 255, 255, 0.35);
      }
    }
  }
  savePng('turn_glow.png', S, S, c.buf);
}

// =========================================================
// GENERATE AVATARS (48x48), TROPHY (64x64) & STICKERS (32x32)
// =========================================================
function generateAvatars() {
  const ink = hexToRgb('#1e293b');
  // Home
  const h = new Canvas2DBuffer(48, 48);
  h.fillRect(0, 0, 48, 48, hexToRgb('#2563eb'), 1);
  h.fillRect(0, 0, 48, 22, hexToRgb('#38bdf8'), 0.45);
  h.fillCircle(24, 18, 9.5, ink, 1);
  h.fillCircle(24, 42, 16, ink, 1);
  h.fillCircle(24, 18, 7.5, hexToRgb('#bae6fd'), 1);
  h.fillCircle(24, 42, 13.5, hexToRgb('#bae6fd'), 1);
  h.fillPolygon(starPoints(24, 37, 5, 5.5, 2.5), hexToRgb('#fde047'), 1);
  savePng('avatar_home.png', 48, 48, h.buf);

  // Away
  const a = new Canvas2DBuffer(48, 48);
  a.fillRect(0, 0, 48, 48, hexToRgb('#15803d'), 1);
  a.fillRect(0, 0, 48, 22, hexToRgb('#4ade80'), 0.45);
  a.fillCircle(24, 42, 16, ink, 1);
  a.fillCircle(24, 42, 13.5, hexToRgb('#ef4444'), 1);
  a.fillCircle(24, 19, 10.5, ink, 1);
  a.fillCircle(24, 19, 8.5, hexToRgb('#fed7aa'), 1);
  a.fillCircle(20.5, 19, 1.6, ink, 1);
  a.fillCircle(27.5, 19, 1.6, ink, 1);
  a.drawLine(21, 23, 27, 23, 1.6, ink, 1);
  savePng('avatar_away.png', 48, 48, a.buf);
}

function generateTrophy() {
  const c = new Canvas2DBuffer(64, 64);
  const ink = hexToRgb('#1e293b');
  const gold = hexToRgb('#fbbf24');
  const goldHi = hexToRgb('#fde047');
  const base = hexToRgb('#78350f');

  // Handles
  c.strokeCircle(16, 22, 9, 5, ink, 1);
  c.strokeCircle(16, 22, 9, 2.5, gold, 1);
  c.strokeCircle(48, 22, 9, 5, ink, 1);
  c.strokeCircle(48, 22, 9, 2.5, gold, 1);

  // Cup bowl
  c.fillRoundedRect(17, 10, 30, 26, 10, ink, 1);
  c.fillRoundedRect(20, 12, 24, 21, 8, gold, 1);
  c.fillRect(22, 13, 8, 15, goldHi, 0.7);

  // Stem & Base
  c.fillRect(28, 35, 8, 12, ink, 1);
  c.fillRect(30, 35, 4, 12, gold, 1);
  c.fillRoundedRect(18, 46, 28, 10, 4, ink, 1);
  c.fillRoundedRect(20, 48, 24, 6, 2, base, 1);

  c.fillPolygon(starPoints(32, 22, 5, 6.5, 2.8), [255, 255, 255], 0.9);
  savePng('trophy.png', 64, 64, c.buf);
}

function generateStickers() {
  const ink = hexToRgb('#1e293b');
  const gold = hexToRgb('#fde047');
  const red = hexToRgb('#ef4444');
  const orange = hexToRgb('#f97316');
  const blue = hexToRgb('#38bdf8');
  const green = hexToRgb('#22c55e');

  // happy
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillCircle(16, 16, 14, ink, 1);
    c.fillCircle(16, 16, 12, gold, 1);
    c.fillCircle(12, 13, 2, ink, 1);
    c.fillCircle(20, 13, 2, ink, 1);
    c.strokeCircle(16, 16, 6.5, 2.4, ink, 1, 0.25, Math.PI - 0.25);
    savePng('sticker_happy.png', 32, 32, c.buf);
  }
  // fire
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillPolygon([[16, 2], [26, 14], [24, 27], [16, 30], [8, 27], [6, 14]], ink, 1);
    c.fillPolygon([[16, 5], [23, 15], [21, 25], [16, 28], [11, 25], [9, 15]], orange, 1);
    c.fillPolygon([[16, 12], [20, 20], [16, 26], [12, 20]], gold, 1);
    savePng('sticker_fire.png', 32, 32, c.buf);
  }
  // clap / star
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillPolygon(starPoints(16, 16, 5, 14, 6.5), ink, 1);
    c.fillPolygon(starPoints(16, 16, 5, 11, 5), gold, 1);
    savePng('sticker_clap.png', 32, 32, c.buf);
  }
  // wow
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillCircle(16, 16, 14, ink, 1);
    c.fillCircle(16, 16, 12, blue, 1);
    c.fillRect(14, 6, 4, 12, [255, 255, 255], 1);
    c.fillCircle(16, 23, 2.5, [255, 255, 255], 1);
    savePng('sticker_wow.png', 32, 32, c.buf);
  }
  // goal
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillCircle(16, 16, 13, ink, 1);
    c.fillCircle(16, 16, 11, [255, 255, 255], 1);
    c.fillPolygon(starPoints(16, 16, 5, 4.5, 3.8), ink, 1);
    c.strokeCircle(16, 16, 11, 2, green, 1);
    savePng('sticker_goal.png', 32, 32, c.buf);
  }
  // cup
  {
    const c = new Canvas2DBuffer(32, 32);
    c.fillRoundedRect(8, 5, 16, 14, 5, ink, 1);
    c.fillRoundedRect(10, 7, 12, 10, 3, gold, 1);
    c.fillRect(14, 18, 4, 6, ink, 1);
    c.fillRoundedRect(9, 23, 14, 5, 2, red, 1);
    savePng('sticker_cup.png', 32, 32, c.buf);
  }
}

const t0 = Date.now();
for (const [name, arena] of Object.entries(ARENAS)) generateArenaPng(name, arena);
for (const [name, kit] of Object.entries(KITS)) generatePuckPng(name, kit);
generateBallPng();
generateGlowPng();
generateAvatars();
generateTrophy();
generateStickers();
console.log(`Generated all PNG sprites in ${SPRITES_DIR} in ${Date.now() - t0}ms`);
