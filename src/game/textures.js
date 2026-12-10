import { ARENAS, PITCH, PITCH_BOUNDS, TEAM_KITS, WORLD_HEIGHT, WORLD_WIDTH } from './constants.js';

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawToyBanner(ctx, x, y, w, h, colors) {
  ctx.save();
  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  drawRoundedRectPath(ctx, x + 3, y + 4, w, h, 8);
  ctx.fill();

  // Clip banner body
  drawRoundedRectPath(ctx, x, y, w, h, 8);
  ctx.save();
  ctx.clip();

  const stripeW = w / colors.length;
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  });

  // Subtle cartoon fabric sheen
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Stitched border inside
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  ctx.setLineDash([]);
  ctx.restore();

  // Crisp cartoon ink outline
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, x, y, w, h, 8);
  ctx.stroke();
  ctx.restore();
}

function drawGoalNet(ctx, isLeft, arena) {
  const gt = PITCH_BOUNDS.goalTop;
  const gb = PITCH_BOUNDS.goalBottom;
  const gh = PITCH.goalHeight;
  const gd = PITCH.goalDepth;
  const gx = isLeft ? PITCH_BOUNDS.left - gd : PITCH_BOUNDS.right;
  const lineX = isLeft ? PITCH_BOUNDS.left : PITCH_BOUNDS.right;

  ctx.save();

  // Net shadow on apron
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  drawRoundedRectPath(ctx, gx + (isLeft ? -3 : 3), gt + 4, gd, gh, 10);
  ctx.fill();

  // Net floor fill
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  drawRoundedRectPath(ctx, gx, gt, gd, gh, 8);
  ctx.fill();

  // Crosshatch toy net mesh
  ctx.save();
  drawRoundedRectPath(ctx, gx, gt, gd, gh, 8);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1.5;
  for (let i = -gh; i < gd + gh; i += 10) {
    ctx.beginPath();
    ctx.moveTo(gx + i, gt);
    ctx.lineTo(gx + i + 26, gb);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(gx + i + 26, gt);
    ctx.lineTo(gx + i, gb);
    ctx.stroke();
  }
  ctx.restore();

  // Outer plastic goal frame bar
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(lineX, gt);
  ctx.lineTo(gx + (isLeft ? 8 : gd - 8), gt);
  ctx.quadraticCurveTo(gx + (isLeft ? 0 : gd), gt, gx + (isLeft ? 0 : gd), gt + 10);
  ctx.lineTo(gx + (isLeft ? 0 : gd), gb - 10);
  ctx.quadraticCurveTo(gx + (isLeft ? 0 : gd), gb, gx + (isLeft ? 8 : gd - 8), gb);
  ctx.lineTo(lineX, gb);
  ctx.stroke();

  ctx.strokeStyle = arena.railLight;
  ctx.lineWidth = 5.5;
  ctx.stroke();

  // Chunky cartoon goalposts on goal line
  [gt, gb].forEach((py) => {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(lineX, py, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(lineX, py, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(lineX - 1, py - 1, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

export function generateArenaTexture(scene, arenaKey) {
  const texKey = `arena_${arenaKey}`;
  if (scene.textures.exists(texKey)) return texKey;

  const arena = ARENAS[arenaKey] || ARENAS.golden;
  const canvasTex = scene.textures.createCanvas(texKey, WORLD_WIDTH, WORLD_HEIGHT);
  const ctx = canvasTex.getContext();

  // 1. Outer stadium apron
  const apronGrad = ctx.createRadialGradient(
    WORLD_WIDTH / 2,
    WORLD_HEIGHT / 2,
    120,
    WORLD_WIDTH / 2,
    WORLD_HEIGHT / 2,
    560
  );
  apronGrad.addColorStop(0, arena.turfB);
  apronGrad.addColorStop(1, arena.apronBg);
  ctx.fillStyle = apronGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle decorative apron stripes
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < WORLD_WIDTH; x += 64) {
    ctx.fillRect(x, 0, 32, WORLD_HEIGHT);
  }

  // 2. Flanking cartoon toy banners on left & right (like screenshot)
  drawToyBanner(ctx, 18, 56, 78, 194, arena.bannerTop);
  drawToyBanner(ctx, 18, 288, 78, 194, arena.bannerBottom);
  drawToyBanner(ctx, WORLD_WIDTH - 96, 56, 78, 194, arena.bannerTop);
  drawToyBanner(ctx, WORLD_WIDTH - 96, 288, 78, 194, arena.bannerBottom);

  // 3. Outer pitch shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  drawRoundedRectPath(
    ctx,
    PITCH.x - 10,
    PITCH.y - 6,
    PITCH.width + 20,
    PITCH.height + 22,
    PITCH.cornerRadius + 10
  );
  ctx.fill();

  // 4. Pitch turf clipped inside pitch rect
  ctx.save();
  drawRoundedRectPath(ctx, PITCH.x, PITCH.y, PITCH.width, PITCH.height, PITCH.cornerRadius);
  ctx.clip();

  const stripeCount = 10;
  const stripeWidth = PITCH.width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? arena.turfA : arena.turfB;
    ctx.fillRect(PITCH.x + i * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
  }

  // Soft center spotlight on turf for toy tabletop depth
  const turfGlow = ctx.createRadialGradient(
    PITCH_BOUNDS.centerX,
    PITCH_BOUNDS.centerY,
    40,
    PITCH_BOUNDS.centerX,
    PITCH_BOUNDS.centerY,
    390
  );
  turfGlow.addColorStop(0, 'rgba(255,255,255,0.14)');
  turfGlow.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = turfGlow;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);

  // 5. Crisp cartoon pitch markings
  ctx.strokeStyle = arena.lineColor;
  ctx.fillStyle = arena.lineColor;
  ctx.lineWidth = 3.2;
  ctx.globalAlpha = 0.86;

  // Inner boundary outline
  drawRoundedRectPath(
    ctx,
    PITCH.x + 12,
    PITCH.y + 12,
    PITCH.width - 24,
    PITCH.height - 24,
    PITCH.cornerRadius - 8
  );
  ctx.stroke();

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(PITCH_BOUNDS.centerX, PITCH.y + 12);
  ctx.lineTo(PITCH_BOUNDS.centerX, PITCH_BOUNDS.bottom - 12);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(PITCH_BOUNDS.centerX, PITCH_BOUNDS.centerY, 64, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(PITCH_BOUNDS.centerX, PITCH_BOUNDS.centerY, 6, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (left & right)
  const boxW = 102;
  const boxH = 224;
  const smallW = 42;
  const smallH = 128;

  // Left box
  ctx.strokeRect(PITCH.x + 12, PITCH_BOUNDS.centerY - boxH / 2, boxW, boxH);
  ctx.strokeRect(PITCH.x + 12, PITCH_BOUNDS.centerY - smallH / 2, smallW, smallH);
  ctx.beginPath();
  ctx.arc(PITCH.x + 12 + 78, PITCH_BOUNDS.centerY, 44, -0.92, 0.92);
  ctx.stroke();

  // Right box
  ctx.strokeRect(PITCH_BOUNDS.right - 12 - boxW, PITCH_BOUNDS.centerY - boxH / 2, boxW, boxH);
  ctx.strokeRect(PITCH_BOUNDS.right - 12 - smallW, PITCH_BOUNDS.centerY - smallH / 2, smallW, smallH);
  ctx.beginPath();
  ctx.arc(PITCH_BOUNDS.right - 12 - 78, PITCH_BOUNDS.centerY, 44, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.restore();

  // 6. Chunky Toy Molded Border Rails (leaving goal mouths open!)
  const drawRailSegment = (drawPathFn) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Dark ink outer stroke
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 15;
    ctx.beginPath();
    drawPathFn();
    ctx.stroke();

    // Mid bevel
    ctx.strokeStyle = arena.railDark;
    ctx.lineWidth = 11;
    ctx.beginPath();
    drawPathFn();
    ctx.stroke();

    // Metallic/toy core
    ctx.strokeStyle = arena.railMid;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    drawPathFn();
    ctx.stroke();

    // Glossy top highlight
    ctx.strokeStyle = arena.railLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    drawPathFn();
    ctx.stroke();
    ctx.restore();
  };

  const L = PITCH_BOUNDS.left;
  const R = PITCH_BOUNDS.right;
  const T = PITCH_BOUNDS.top;
  const B = PITCH_BOUNDS.bottom;
  const CR = PITCH.cornerRadius;
  const GT = PITCH_BOUNDS.goalTop;
  const GB = PITCH_BOUNDS.goalBottom;

  // Top half rail (from left goal top around top wall to right goal top)
  drawRailSegment(() => {
    ctx.moveTo(L, GT);
    ctx.lineTo(L, T + CR);
    ctx.quadraticCurveTo(L, T, L + CR, T);
    ctx.lineTo(R - CR, T);
    ctx.quadraticCurveTo(R, T, R, T + CR);
    ctx.lineTo(R, GT);
  });

  // Bottom half rail (from left goal bottom around bottom wall to right goal bottom)
  drawRailSegment(() => {
    ctx.moveTo(L, GB);
    ctx.lineTo(L, B - CR);
    ctx.quadraticCurveTo(L, B, L + CR, B);
    ctx.lineTo(R - CR, B);
    ctx.quadraticCurveTo(R, B, R, B - CR);
    ctx.lineTo(R, GB);
  });

  // 7. Cartoon 3D Goals on Left and Right
  drawGoalNet(ctx, true, arena);
  drawGoalNet(ctx, false, arena);

  canvasTex.refresh();
  return texKey;
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

export function generatePuckTexture(scene, kitKey) {
  const texKey = `puck_${kitKey}`;
  if (scene.textures.exists(texKey)) return texKey;

  const kit = TEAM_KITS[kitKey] || TEAM_KITS.blue;
  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const canvasTex = scene.textures.createCanvas(texKey, size, size);
  const ctx = canvasTex.getContext();

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 4, 25, 0, Math.PI * 2);
  ctx.fill();

  // Outer cartoon ink outline
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();

  // Thick metallic/ivory toy cap rim
  const rimGrad = ctx.createLinearGradient(cx - 22, cy - 22, cx + 22, cy + 22);
  rimGrad.addColorStop(0, '#ffffff');
  rimGrad.addColorStop(0.5, kit.rim);
  rimGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 23.5, 0, Math.PI * 2);
  ctx.fill();

  // Subtle bottle-cap notches around rim
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.25)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 19.5, cy + Math.sin(ang) * 19.5);
    ctx.lineTo(cx + Math.cos(ang) * 23, cy + Math.sin(ang) * 23);
    ctx.stroke();
  }

  // Inner ink border
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, 18.5, 0, Math.PI * 2);
  ctx.fill();

  // Team color recessed disc
  const bodyGrad = ctx.createLinearGradient(cx, cy - 17, cx, cy + 17);
  bodyGrad.addColorStop(0, kit.light);
  bodyGrad.addColorStop(0.45, kit.primary);
  bodyGrad.addColorStop(1, kit.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 16.5, 0, Math.PI * 2);
  ctx.fill();

  // Inner ring accent
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
  ctx.stroke();

  // Bold white cartoon star emblem
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  drawStar(ctx, cx, cy + 1.5, 5, 10.5, 4.6);
  ctx.fill();

  ctx.fillStyle = kit.emblem;
  drawStar(ctx, cx, cy, 5, 10, 4.4);
  ctx.fill();

  // Glossy toy dome specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx - 5, cy - 9, 8, 3.6, -0.35, 0, Math.PI * 2);
  ctx.fill();

  canvasTex.refresh();
  return texKey;
}

export function generateBallTexture(scene) {
  const texKey = 'toy_ball';
  if (scene.textures.exists(texKey)) return texKey;

  const size = 36;
  const cx = size / 2;
  const cy = size / 2;
  const canvasTex = scene.textures.createCanvas(texKey, size, size);
  const ctx = canvasTex.getContext();

  // Outer cartoon ink outline
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();

  // Ball sphere shading
  const ballGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 13);
  ballGrad.addColorStop(0, '#ffffff');
  ballGrad.addColorStop(0.75, '#f1f5f9');
  ballGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = ballGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  // Clip pentagons inside ball
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 11.8, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#1e293b';
  // Center pentagon
  drawPolygon(ctx, cx, cy, 5, 4.6, -Math.PI / 2);
  ctx.fill();

  // Outer patches
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    const px = cx + Math.cos(a) * 11.2;
    const py = cy + Math.sin(a) * 11.2;
    drawPolygon(ctx, px, py, 5, 4.2, a);
    ctx.fill();

    // Seam lines
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4);
    ctx.lineTo(px, py);
    ctx.stroke();
  }
  ctx.restore();

  // Specular toy shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(cx - 4.2, cy - 4.5, 2.5, 0, Math.PI * 2);
  ctx.fill();

  canvasTex.refresh();
  return texKey;
}

function drawPolygon(ctx, cx, cy, sides, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function generateGlowTexture(scene) {
  const texKey = 'turn_glow';
  if (scene.textures.exists(texKey)) return texKey;

  const size = 76;
  const cx = size / 2;
  const cy = size / 2;
  const canvasTex = scene.textures.createCanvas(texKey, size, size);
  const ctx = canvasTex.getContext();

  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 36);
  grad.addColorStop(0, 'rgba(167, 243, 208, 0.92)');
  grad.addColorStop(0.55, 'rgba(110, 231, 183, 0.45)');
  grad.addColorStop(1, 'rgba(110, 231, 183, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  canvasTex.refresh();
  return texKey;
}

export function drawAvatarPortrait(canvas, variant = 'home', kitKey = 'blue') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const kit = TEAM_KITS[kitKey] || TEAM_KITS.blue;

  if (variant === 'home') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#38bdf8');
    bg.addColorStop(1, kit.dark);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Cartoon silhouette player + question or star
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.38, w * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.92, w * 0.34, h * 0.3, 0, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.37, w * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.9, w * 0.29, h * 0.25, 0, Math.PI, 0);
    ctx.fill();

    // Toy star emblem on chest
    ctx.fillStyle = '#fde047';
    drawStar(ctx, w / 2, h * 0.78, 5, 6.5, 3);
    ctx.fill();
  } else {
    // Challenger cartoon character
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4ade80');
    bg.addColorStop(1, '#15803d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Jersey shoulders
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.92, w * 0.36, h * 0.32, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.92, w * 0.31, h * 0.27, 0, Math.PI, 0);
    ctx.fill();

    // Cartoon head
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.39, w * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.39, w * 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Hair / cap
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.32, w * 0.185, Math.PI, 0);
    ctx.fill();

    // Eyes & grin
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(w * 0.43, h * 0.4, 1.8, 0, Math.PI * 2);
    ctx.arc(w * 0.57, h * 0.4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.43, 4.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
}

export function renderFlagBadge(el, code = 'ng') {
  if (!el) return;
  if (code === 'fr') {
    el.style.background = 'linear-gradient(90deg, #1d4ed8 33.3%, #ffffff 33.3%, #ffffff 66.6%, #dc2626 66.6%)';
  } else if (code === 'br') {
    el.style.background = 'radial-gradient(circle, #facc15 35%, #16a34a 38%)';
  } else {
    el.style.background = 'linear-gradient(90deg, #16a34a 33.3%, #ffffff 33.3%, #ffffff 66.6%, #16a34a 66.6%)';
  }
}
