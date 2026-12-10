import { BOT_OPPONENTS, PHYSICS, PITCH_BOUNDS } from './constants.js';
import { simulateCandidateShot } from './physics.js';

function isPathBlocked(puck, ball, bodies, puckIdx) {
  const vx = ball.x - puck.x;
  const vy = ball.y - puck.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1) return false;

  const blockR = puck.radius + 14;
  const blockRSq = blockR * blockR;

  for (let i = 0; i < bodies.length; i++) {
    if (i === puckIdx) continue;
    const other = bodies[i];
    if (other.isBall) continue;
    const wx = other.x - puck.x;
    const wy = other.y - puck.y;
    const t = (wx * vx + wy * vy) / lenSq;
    if (t <= 0.05 || t >= 0.95) continue;
    const px = puck.x + t * vx - other.x;
    const py = puck.y + t * vy - other.y;
    if (px * px + py * py < blockRSq) {
      return true;
    }
  }
  return false;
}

export function computeBotShot(bodies, difficulty = 'normal') {
  const botProfile = BOT_OPPONENTS[difficulty] || BOT_OPPONENTS.normal;
  let ball = null;
  const candidates = [];

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.isBall) {
      ball = b;
    } else if (b.team === 'right') {
      candidates.push({ idx: i, body: b, preScore: 0 });
    }
  }

  const targetGoalX = PITCH_BOUNDS.left - 10;
  const targetGoalY = PITCH_BOUNDS.centerY;
  const dangerOnRight = ball.x > PITCH_BOUNDS.centerX + 120;

  // Cheap geometric pre-ranking to pick top 2-3 pucks (avoids simulating all 5 pucks)
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const p = c.body;
    const distToBall = Math.hypot(ball.x - p.x, ball.y - p.y);
    const isBehindBall = p.x > ball.x - 10;
    const blocked = isPathBlocked(p, ball, bodies, c.idx);
    c.distToBall = distToBall;
    c.preScore = (isBehindBall ? 220 : -110) - distToBall - (blocked ? 180 : 0);
  }
  candidates.sort((a, b) => b.preScore - a.preScore);

  const topPuckCount = difficulty === 'pro' ? 3 : 2;
  const maxFrames = difficulty === 'easy' ? 22 : difficulty === 'normal' ? 25 : 28;
  const aimTargets =
    difficulty === 'pro'
      ? [
          { gx: targetGoalX, gy: targetGoalY },
          { gx: targetGoalX, gy: PITCH_BOUNDS.goalTop + 28 },
          { gx: targetGoalX, gy: PITCH_BOUNDS.goalBottom - 28 },
        ]
      : [
          { gx: targetGoalX, gy: targetGoalY },
          {
            gx: targetGoalX,
            gy:
              ball.y < targetGoalY
                ? PITCH_BOUNDS.goalBottom - 30
                : PITCH_BOUNDS.goalTop + 30,
          },
        ];
  const powerScales = difficulty === 'pro' ? [0.76, 0.98] : [0.86];

  let bestScore = -Infinity;
  let bestShot = null;

  for (let k = 0; k < topPuckCount && k < candidates.length; k++) {
    const { idx, body: puck, distToBall } = candidates[k];

    for (let t = 0; t < aimTargets.length; t++) {
      const target = aimTargets[t];
      const bToGoalX = target.gx - ball.x;
      const bToGoalY = target.gy - ball.y;
      const bToGoalLen = Math.hypot(bToGoalX, bToGoalY) || 1;
      const dirX = bToGoalX / bToGoalLen;
      const dirY = bToGoalY / bToGoalLen;

      const contactDist = puck.radius + ball.radius - 2;
      const aimX = ball.x - dirX * contactDist;
      const aimY = ball.y - dirY * contactDist;
      const shotAngle = Math.atan2(aimY - puck.y, aimX - puck.x);

      for (let p = 0; p < powerScales.length; p++) {
        const pwr = powerScales[p];
        const speed = PHYSICS.maxShotSpeed * pwr;
        const sim = simulateCandidateShot(
          bodies,
          idx,
          Math.cos(shotAngle) * speed,
          Math.sin(shotAngle) * speed,
          maxFrames,
          2
        );
        const score = evaluateSimulation(sim, ball, dangerOnRight) - distToBall * 0.05;
        if (score > bestScore) {
          bestScore = score;
          bestShot = { puckIndex: idx, angle: shotAngle, power: pwr };
          // Early exit if a clean goal is found on easy/normal
          if (sim.goalTeam === 'right' && difficulty !== 'pro') {
            k = topPuckCount;
            break;
          }
        }
      }
      if (k >= topPuckCount) break;
    }

    if (k < topPuckCount) {
      const directAngle = Math.atan2(ball.y - puck.y, ball.x - puck.x);
      const directSpeed = PHYSICS.maxShotSpeed * 0.88;
      const directSim = simulateCandidateShot(
        bodies,
        idx,
        Math.cos(directAngle) * directSpeed,
        Math.sin(directAngle) * directSpeed,
        maxFrames,
        2
      );
      const directScore =
        evaluateSimulation(directSim, ball, dangerOnRight) - distToBall * 0.04;
      if (directScore > bestScore) {
        bestScore = directScore;
        bestShot = { puckIndex: idx, angle: directAngle, power: 0.88 };
      }
    }
  }

  if (!bestShot) {
    const fallback = candidates[0];
    const p = fallback.body;
    bestShot = {
      puckIndex: fallback.idx,
      angle: Math.atan2(ball.y - p.y, ball.x - p.x),
      power: 0.78,
    };
  }

  // Apply difficulty jitter
  const angleNoise = (Math.random() * 2 - 1) * botProfile.inaccuracy;
  const powerNoise = (Math.random() * 2 - 1) * botProfile.powerJitter;
  const finalAngle = bestShot.angle + angleNoise;
  const finalPower = Math.max(0.42, Math.min(1, bestShot.power + powerNoise));

  return {
    puckIndex: bestShot.puckIndex,
    vx: Math.cos(finalAngle) * PHYSICS.maxShotSpeed * finalPower,
    vy: Math.sin(finalAngle) * PHYSICS.maxShotSpeed * finalPower,
    power: finalPower,
  };
}

function evaluateSimulation(sim, origBall, dangerOnRight) {
  if (sim.goalTeam === 'right') {
    return 10000 - sim.frames * 8;
  }
  if (sim.goalTeam === 'left') {
    return -10000;
  }

  let score = 0;

  // Reward advancing ball toward left goal
  const distGoalBefore = Math.hypot(origBall.x - PITCH_BOUNDS.left, origBall.y - PITCH_BOUNDS.centerY);
  const distGoalAfter = Math.hypot(sim.ballX - PITCH_BOUNDS.left, sim.ballY - PITCH_BOUNDS.centerY);
  score += (distGoalBefore - distGoalAfter) * 2.2;

  // Penalize pushing ball near own right goal
  const distOwnGoal = Math.hypot(sim.ballX - PITCH_BOUNDS.right, sim.ballY - PITCH_BOUNDS.centerY);
  if (distOwnGoal < 140) {
    score -= (140 - distOwnGoal) * 3.5;
  }

  // Bonus if ball was in danger and got cleared left
  if (dangerOnRight && sim.ballX < origBall.x - 60) {
    score += 180;
  }

  // Reward shots aligned near goal Y-window
  if (
    sim.ballX < PITCH_BOUNDS.left + 130 &&
    sim.ballY > PITCH_BOUNDS.goalTop &&
    sim.ballY < PITCH_BOUNDS.goalBottom
  ) {
    score += 140;
  }

  return score;
}
