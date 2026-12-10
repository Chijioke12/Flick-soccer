import { PHYSICS, PITCH, PITCH_BOUNDS } from './constants.js';

const GOALPOSTS = [
  { x: PITCH_BOUNDS.left, y: PITCH_BOUNDS.goalTop, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.left, y: PITCH_BOUNDS.goalBottom, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.right, y: PITCH_BOUNDS.goalTop, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.right, y: PITCH_BOUNDS.goalBottom, r: PHYSICS.postRadius },
];

function resolveBodyPair(a, b, restitution, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;

  // Positional separation
  const overlap = minDist - dist;
  const invMassA = 1 / a.mass;
  const invMassB = 1 / b.mass;
  const invMassSum = invMassA + invMassB;

  a.x -= nx * overlap * (invMassA / invMassSum);
  a.y -= ny * overlap * (invMassA / invMassSum);
  b.x += nx * overlap * (invMassB / invMassSum);
  b.y += ny * overlap * (invMassB / invMassSum);

  // Relative velocity along normal
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;

  if (velAlongNormal > 0) return;

  const j = (-(1 + restitution) * velAlongNormal) / invMassSum;
  const impulseX = j * nx;
  const impulseY = j * ny;

  a.vx -= impulseX * invMassA;
  a.vy -= impulseY * invMassA;
  b.vx += impulseX * invMassB;
  b.vy += impulseY * invMassB;

  if (events) {
    const impact = Math.abs(velAlongNormal);
    if (impact > 45) {
      events.puckHits = Math.max(events.puckHits, Math.min(1, impact / 650));
    }
  }
}

function resolvePost(body, post, events) {
  const dx = body.x - post.x;
  const dy = body.y - post.y;
  const minDist = body.radius + post.r;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;

  body.x = post.x + nx * minDist;
  body.y = post.y + ny * minDist;

  const vn = body.vx * nx + body.vy * ny;
  if (vn < 0) {
    body.vx -= (1 + 0.82) * vn * nx;
    body.vy -= (1 + 0.82) * vn * ny;
    if (events && Math.abs(vn) > 55) {
      events.postHit = true;
    }
  }
}

function resolveWallsAndGoalNets(body, events) {
  const r = body.radius;
  const L = PITCH_BOUNDS.left;
  const R = PITCH_BOUNDS.right;
  const T = PITCH_BOUNDS.top;
  const B = PITCH_BOUNDS.bottom;
  const CR = PITCH.cornerRadius;
  const GT = PITCH_BOUNDS.goalTop;
  const GB = PITCH_BOUNDS.goalBottom;
  const GD = PITCH.goalDepth;
  const wallRest = PHYSICS.restitutionWall;

  let hitWall = 0;

  // Rounded corners inside pitch
  const inTopZone = body.y < T + CR;
  const inBottomZone = body.y > B - CR;
  const inLeftZone = body.x < L + CR && body.x >= L - 4;
  const inRightZone = body.x > R - CR && body.x <= R + 4;

  if ((inTopZone || inBottomZone) && (inLeftZone || inRightZone)) {
    const cx = inLeftZone ? L + CR : R - CR;
    const cy = inTopZone ? T + CR : B - CR;
    const dx = body.x - cx;
    const dy = body.y - cy;
    const maxR = CR - r;
    const inCornerQuadrant =
      (inLeftZone ? dx < 0 : dx > 0) && (inTopZone ? dy < 0 : dy > 0);
    if (inCornerQuadrant && maxR > 0) {
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        const nx = dx / dist;
        const ny = dy / dist;
        body.x = cx + nx * maxR;
        body.y = cy + ny * maxR;
        const vn = body.vx * nx + body.vy * ny;
        if (vn > 0) {
          body.vx -= (1 + wallRest) * vn * nx;
          body.vy -= (1 + wallRest) * vn * ny;
          hitWall = Math.max(hitWall, Math.abs(vn));
        }
      }
    }
  }

  // Top & Bottom pitch rails (when inside main pitch X span)
  if (body.x >= L && body.x <= R) {
    if (body.y - r < T) {
      body.y = T + r;
      if (body.vy < 0) {
        hitWall = Math.max(hitWall, Math.abs(body.vy));
        body.vy = -body.vy * wallRest;
      }
    } else if (body.y + r > B) {
      body.y = B - r;
      if (body.vy > 0) {
        hitWall = Math.max(hitWall, Math.abs(body.vy));
        body.vy = -body.vy * wallRest;
      }
    }
  }

  // Left side: either inside goal mouth or hitting outer wall
  const insideGoalY = body.y > GT + PHYSICS.postRadius * 0.4 && body.y < GB - PHYSICS.postRadius * 0.4;

  if (body.x - r < L) {
    if (!insideGoalY && body.x >= L - r) {
      body.x = L + r;
      if (body.vx < 0) {
        hitWall = Math.max(hitWall, Math.abs(body.vx));
        body.vx = -body.vx * wallRest;
      }
    } else if (body.x < L) {
      // Inside left goal pocket: clamp to soft net
      const netBack = L - GD + r + 4;
      if (body.x < netBack) {
        body.x = netBack;
        if (body.vx < 0) body.vx = -body.vx * 0.35;
      }
      if (body.y - r < GT + 4) {
        body.y = GT + 4 + r;
        if (body.vy < 0) body.vy = -body.vy * 0.4;
      } else if (body.y + r > GB - 4) {
        body.y = GB - 4 - r;
        if (body.vy > 0) body.vy = -body.vy * 0.4;
      }
    }
  }

  // Right side: either inside goal mouth or hitting outer wall
  if (body.x + r > R) {
    if (!insideGoalY && body.x <= R + r) {
      body.x = R - r;
      if (body.vx > 0) {
        hitWall = Math.max(hitWall, Math.abs(body.vx));
        body.vx = -body.vx * wallRest;
      }
    } else if (body.x > R) {
      // Inside right goal pocket: clamp to soft net
      const netBack = R + GD - r - 4;
      if (body.x > netBack) {
        body.x = netBack;
        if (body.vx > 0) body.vx = -body.vx * 0.35;
      }
      if (body.y - r < GT + 4) {
        body.y = GT + 4 + r;
        if (body.vy < 0) body.vy = -body.vy * 0.4;
      } else if (body.y + r > GB - 4) {
        body.y = GB - 4 - r;
        if (body.vy > 0) body.vy = -body.vy * 0.4;
      }
    }
  }

  // Goalpost circular collisions
  for (let i = 0; i < GOALPOSTS.length; i++) {
    resolvePost(body, GOALPOSTS[i], events);
  }

  if (events && hitWall > 55) {
    events.wallHits = Math.max(events.wallHits, Math.min(1, hitWall / 650));
  }
}

export function stepPhysics(bodies, dtSec, collectEvents = true) {
  const clampedDt = Math.min(dtSec, 0.035);
  const subDt = clampedDt / PHYSICS.substeps;
  const events = collectEvents
    ? { puckHits: 0, wallHits: 0, postHit: false, goalTeam: null }
    : null;

  for (let s = 0; s < PHYSICS.substeps; s++) {
    // Integrate positions
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
    }

    // Circle-circle collisions
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const rest =
          a.isBall || b.isBall ? PHYSICS.restitutionPuckBall : PHYSICS.restitutionPuckPuck;
        resolveBodyPair(a, b, rest, events);
      }
    }

    // Walls, corners & goal nets
    for (let i = 0; i < bodies.length; i++) {
      resolveWallsAndGoalNets(bodies[i], events);
    }
  }

  // Frame-rate independent damping & ball spin
  const frameScale = clampedDt * 60;
  let anyMoving = false;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const damp = Math.pow(b.isBall ? PHYSICS.ballDamping : PHYSICS.puckDamping, frameScale);
    b.vx *= damp;
    b.vy *= damp;

    const speedSq = b.vx * b.vx + b.vy * b.vy;
    if (speedSq < PHYSICS.stopSpeedSq) {
      b.vx = 0;
      b.vy = 0;
    } else {
      anyMoving = true;
    }

    if (b.isBall) {
      // Check goal line crossing (ball center past goal line inside goal height)
      if (b.x < PITCH_BOUNDS.left - 5 && b.y > PITCH_BOUNDS.goalTop && b.y < PITCH_BOUNDS.goalBottom) {
        if (events) events.goalTeam = 'right';
      } else if (b.x > PITCH_BOUNDS.right + 5 && b.y > PITCH_BOUNDS.goalTop && b.y < PITCH_BOUNDS.goalBottom) {
        if (events) events.goalTeam = 'left';
      }
    }
  }

  return { anyMoving, events };
}

// Fast headless shot simulator for the AI bot
export function simulateCandidateShot(bodies, puckIndex, vx, vy, maxFrames = 110) {
  const clones = bodies.map((b) => ({
    x: b.x,
    y: b.y,
    vx: 0,
    vy: 0,
    radius: b.radius,
    mass: b.mass,
    isBall: b.isBall,
    team: b.team,
  }));
  clones[puckIndex].vx = vx;
  clones[puckIndex].vy = vy;

  const dt = 1 / 60;
  for (let f = 0; f < maxFrames; f++) {
    const { anyMoving, events } = stepPhysics(clones, dt, true);
    if (events.goalTeam) {
      return {
        goalTeam: events.goalTeam,
        ball: clones.find((c) => c.isBall),
        frames: f,
      };
    }
    if (!anyMoving) break;
  }

  return {
    goalTeam: null,
    ball: clones.find((c) => c.isBall),
    frames: maxFrames,
  };
}
