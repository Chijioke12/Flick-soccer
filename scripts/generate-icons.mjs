import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [56, 112, 128, 256];
const OUT_DIR = path.resolve(process.cwd(), 'public/icons');

// CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance to rounded box centered at (0, 0) with half-extents b and corner radius r
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Signed distance to 5-pointed star
function sdStar5(px, py, rOuter, rInner) {
  let minD = Infinity;
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // Point-in-polygon winding + segment distance
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;

    const dx = xj - xi;
    const dy = yj - yi;
    const t = Math.max(0, Math.min(1, ((px - xi) * dx + (py - yi) * dy) / (dx * dx + dy * dy + 1e-9)));
    const dist = Math.hypot(px - (xi + t * dx), py - (yi + t * dy));
    if (dist < minD) minD = dist;
  }
  return inside ? -minD : minD;
}

function blendPixel(dst, idx, r, g, b, a) {
  if (a <= 0) return;
  const srcA = Math.min(1, Math.max(0, a));
  const invA = 1 - srcA;
  dst[idx] = Math.round(r * srcA + dst[idx] * invA);
  dst[idx + 1] = Math.round(g * srcA + dst[idx + 1] * invA);
  dst[idx + 2] = Math.round(b * srcA + dst[idx + 2] * invA);
  dst[idx + 3] = Math.round(255 * Math.min(1, srcA + (dst[idx + 3] / 255) * invA));
}

function sampleIconColor(nx, ny) {
  // Normalized coordinates [-1, 1]
  const dBox = sdRoundedBox(nx, ny, 0.92, 0.92, 0.42);
  if (dBox > 0.02) return [0, 0, 0, 0];

  // Outer cartoon ink outline + golden toy bezel + green striped turf
  let r = 0;
  let g = 0;
  let b = 0;
  let a = Math.max(0, Math.min(1, (0.02 - dBox) / 0.04));

  if (dBox > -0.06) {
    // Ink outline #1e293b
    r = 30; g = 41; b = 59;
  } else if (dBox > -0.14) {
    // Golden toy rim
    const shine = ny < -0.2 ? 1.08 : 0.94;
    r = Math.min(255, Math.round(250 * shine));
    g = Math.min(255, Math.round(204 * shine));
    b = Math.min(255, Math.round(21 * shine));
  } else {
    // Striped emerald cartoon turf
    const stripe = Math.floor((nx + 1.2) * 3.2) % 2 === 0;
    r = stripe ? 46 : 38;
    g = stripe ? 160 : 138;
    b = stripe ? 67 : 56;

    // White pitch center circle accent
    const dCenterRing = Math.abs(Math.hypot(nx, ny) - 0.62);
    if (dCenterRing < 0.025) {
      r = 255; g = 253; b = 247;
    }
  }

  // Royal blue star toy puck shifted slightly top-left
  const px = nx + 0.14;
  const py = ny + 0.08;
  const dPuck = Math.hypot(px, py);
  const dPuckShadow = Math.hypot(px - 0.04, py - 0.06);

  if (dPuckShadow < 0.50 && dPuck >= 0.48) {
    r = Math.round(r * 0.65);
    g = Math.round(g * 0.65);
    b = Math.round(b * 0.65);
  }

  if (dPuck < 0.50) {
    if (dPuck > 0.44) {
      r = 30; g = 41; b = 59; // ink border
    } else if (dPuck > 0.35) {
      // Silver bottle-cap rim
      const grad = py < 0 ? 248 : 203;
      r = grad; g = grad + 4; b = 225;
    } else if (dPuck > 0.31) {
      r = 30; g = 41; b = 59; // inner ring
    } else {
      // Blue inner disc
      r = 37; g = 99; b = 235;
      if (py < -0.1) { r = 59; g = 130; b = 246; }
      const dStar = sdStar5(px, py, 0.21, 0.095);
      if (dStar < 0) {
        r = 255; g = 255; b = 255;
      }
    }
  }

  // Cartoon toy soccer ball bottom-right foreground
  const bx = nx - 0.28;
  const by = ny - 0.26;
  const dBall = Math.hypot(bx, by);
  if (dBall < 0.34) {
    if (dBall > 0.29) {
      r = 30; g = 41; b = 59; // ball outline
    } else {
      // Ivory white sphere
      r = 255; g = 253; b = 247;
      if (bx + by > 0.14) { r = 218; g = 226; b = 238; }

      // Center pentagon
      const dPent = sdStar5(bx, by, 0.11, 0.09);
      if (dPent < 0) {
        r = 30; g = 41; b = 59;
      } else {
        // Outer patches
        for (let i = 0; i < 5; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
          const ox = bx - Math.cos(ang) * 0.25;
          const oy = by - Math.sin(ang) * 0.25;
          if (Math.hypot(ox, oy) < 0.09) {
            r = 30; g = 41; b = 59;
          }
        }
      }
      // Glossy highlight dot
      if (Math.hypot(bx + 0.09, by + 0.10) < 0.055) {
        r = 255; g = 255; b = 255;
      }
    }
  }

  // Subtle top-left glossy toy dome sheen over whole icon
  if (dBox < -0.14 && ny < -0.35) {
    const sheen = 0.12 * (-0.35 - ny);
    r = Math.min(255, Math.round(r + 255 * sheen));
    g = Math.min(255, Math.round(g + 255 * sheen));
    b = Math.min(255, Math.round(b + 255 * sheen));
  }

  return [r, g, b, a];
}

function generateIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const sub = 2; // 2x2 supersampling for crisp anti-aliased edges

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const px = x + (sx + 0.5) / sub;
          const py = y + (sy + 0.5) / sub;
          const nx = (px / size) * 2 - 1;
          const ny = (py / size) * 2 - 1;
          const [r, g, b, a] = sampleIconColor(nx, ny);
          sr += r * a;
          sg += g * a;
          sb += b * a;
          sa += a;
        }
      }
      const samples = sub * sub;
      const idx = (y * size + x) * 4;
      if (sa > 0) {
        rgba[idx] = Math.round(sr / sa);
        rgba[idx + 1] = Math.round(sg / sa);
        rgba[idx + 2] = Math.round(sb / sa);
        rgba[idx + 3] = Math.round((sa / samples) * 255);
      }
    }
  }

  const png = encodePng(size, size, rgba);
  const outPath = path.join(OUT_DIR, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  generateIcon(size);
}
