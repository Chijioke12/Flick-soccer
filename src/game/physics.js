import { PHYSICS, PITCH, PITCH_BOUNDS } from './constants.js';

const GOALPOSTS = [
  { x: PITCH_BOUNDS.left, y: PITCH_BOUNDS.goalTop, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.left, y: PITCH_BOUNDS.goalBottom, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.right, y: PITCH_BOUNDS.goalTop, r: PHYSICS.postRadius },
  { x: PITCH_BOUNDS.right, y: PITCH_BOUNDS.goalBottom, r: PHYSICS.postRadius },
];

function resolveBodyPair(a, b, restitution, events) {
  const minDist = a.radius + b.radius;
  const dx = b.x - a.x;
  if (dx >= minDist || dx <= -minDist) return;
  const dy = b.y - a.y;
  if (dy >= minDist || dy <= -minDist) return;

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
  const minDist = body.radius + post.r;
  const dx = body.x - post.x;
  if (dx >= minDist || dx <= -minDist) return;
  const dy = body.y - post.y;
  if (dy >= minDist || dy <= -minDist) return;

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
      const distSq = dx * dx + dy * dy;
      if (distSq > maxR * maxR) {
        const dist = Math.sqrt(distSq) || 0.0001;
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
  if (body.x - r < L) {
    const insideGoalY =
      body.y > GT + PHYSICS.postRadius * 0.4 && body.y < GB - PHYSICS.postRadius * 0.4;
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
    const insideGoalY =
      body.y > GT + PHYSICS.postRadius * 0.4 && body.y < GB - PHYSICS.postRadius * 0.4;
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

  // Goalpost circular collisions (only when near left or right goal lines)
  if (body.x < L + 34) {
    resolvePost(body, GOALPOSTS[0], events);
    resolvePost(body, GOALPOSTS[1], events);
  } else if (body.x > R - 34) {
    resolvePost(body, GOALPOSTS[2], events);
    resolvePost(body, GOALPOSTS[3], events);
  }

  if (events && hitWall > 55) {
    events.wallHits = Math.max(events.wallHits, Math.min(1, hitWall / 650));
  }
}

export function stepPhysics(
  bodies,
  dtSec,
  collectEvents = true,
  substeps = PHYSICS.substeps,
  fixedDampPuck = null,
  fixedDampBall = null
) {
  const clampedDt = dtSec > 0.035 ? 0.035 : dtSec;
  const subDt = clampedDt / substeps;
  const events = collectEvents
    ? { puckHits: 0, wallHits: 0, postHit: false, goalTeam: null }
    : null;
  const count = bodies.length;

  for (let s = 0; s < substeps; s++) {
    // Integrate positions
    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
    }

    // Circle-circle collisions
    for (let i = 0; i < count; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < count; j++) {
        const b = bodies[j];
        const rest =
          a.isBall || b.isBall ? PHYSICS.restitutionPuckBall : PHYSICS.restitutionPuckPuck;
        resolveBodyPair(a, b, rest, events);
      }
    }

    // Walls, corners & goal nets
    for (let i = 0; i < count; i++) {
      resolveWallsAndGoalNets(bodies[i], events);
    }
  }

  // Frame-rate independent damping & goal check
  const useFixed = fixedDampPuck !== null && fixedDampBall !== null;
  const frameScale = useFixed ? 1 : clampedDt * 60;
  const dynDampPuck = useFixed ? fixedDampPuck : Math.pow(PHYSICS.puckDamping, frameScale);
  const dynDampBall = useFixed ? fixedDampBall : Math.pow(PHYSICS.ballDamping, frameScale);

  let anyMoving = false;
  let goalTeam = null;

  for (let i = 0; i < count; i++) {
    const b = bodies[i];
    const damp = b.isBall ? dynDampBall : dynDampPuck;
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
      if (b.x < PITCH_BOUNDS.left - 5 && b.y > PITCH_BOUNDS.goalTop && b.y < PITCH_BOUNDS.goalBottom) {
        goalTeam = 'right';
        if (events) events.goalTeam = 'right';
      } else if (
        b.x > PITCH_BOUNDS.right + 5 &&
        b.y > PITCH_BOUNDS.goalTop &&
        b.y < PITCH_BOUNDS.goalBottom
      ) {
        goalTeam = 'left';
        if (events) events.goalTeam = 'left';
      }
    }
  }

  return { anyMoving, events, goalTeam };
}

// Reusable scratch buffer for zero-allocation headless AI simulation on KaiOS
const SIM_DT = 1 / 30;
const SIM_DAMP_PUCK = Math.pow(PHYSICS.puckDamping, 2);
const SIM_DAMP_BALL = Math.pow(PHYSICS.ballDamping, 2);
const simPool = [];

// Fast headless shot simulator for the AI bot (coarse 30Hz, 2 substeps, zero allocations)
export function simulateCandidateShot(bodies, puckIndex, vx, vy, maxFrames = 26, substeps = 2) {
  const len = bodies.length;
  while (simPool.length < len) {
    simPool.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 24, mass: 2.2, isBall: false, team: null });
  }
  simPool.length = len;

  let ballBody = null;
  for (let i = 0; i < len; i++) {
    const src = bodies[i];
    const dst = simPool[i];
    dst.x = src.x;
    dst.y = src.y;
    dst.vx = 0;
    dst.vy = 0;
    dst.radius = src.radius;
    dst.mass = src.mass;
    dst.isBall = src.isBall;
    dst.team = src.team;
    if (dst.isBall) ballBody = dst;
  }

  simPool[puckIndex].vx = vx;
  simPool[puckIndex].vy = vy;

  for (let f = 0; f < maxFrames; f++) {
    const res = stepPhysics(simPool, SIM_DT, false, substeps, SIM_DAMP_PUCK, SIM_DAMP_BALL);
    if (res.goalTeam) {
      return {
        goalTeam: res.goalTeam,
        ballX: ballBody.x,
        ballY: ballBody.y,
        frames: f,
      };
    }
    if (!res.anyMoving) {
      return {
        goalTeam: null,
        ballX: ballBody.x,
        ballY: ballBody.y,
        frames: f,
      };
    }
  }

  return {
    goalTeam: null,
    ballX: ballBody.x,
    ballY: ballBody.y,
    frames: maxFrames,
  };
}
