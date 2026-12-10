import { BOT_OPPONENTS, PHYSICS, PITCH_BOUNDS } from './constants.js';
import { simulateCandidateShot } from './physics.js';

export function computeBotShot(bodies, difficulty = 'normal') {
  const botProfile = BOT_OPPONENTS[difficulty] || BOT_OPPONENTS.normal;
  const ball = bodies.find((b) => b.isBall);
  const targetGoalX = PITCH_BOUNDS.left - 10;
  const targetGoalY = PITCH_BOUNDS.centerY;

  const botPuckIndices = [];
  for (let i = 0; i < bodies.length; i++) {
    if (!bodies[i].isBall && bodies[i].team === 'right') {
      botPuckIndices.push(i);
    }
  }

  let bestScore = -Infinity;
  let bestShot = null;

  // Candidate aim targets near the ball (to strike ball toward left goal, upper/lower corners, or clear danger)
  const aimTargets = [
    { gx: targetGoalX, gy: targetGoalY },
    { gx: targetGoalX, gy: PITCH_BOUNDS.goalTop + 28 },
    { gx: targetGoalX, gy: PITCH_BOUNDS.goalBottom - 28 },
  ];

  const dangerOnRight = ball.x > PITCH_BOUNDS.centerX + 120;

  for (const idx of botPuckIndices) {
    const puck = bodies[idx];
    const distToBall = Math.hypot(ball.x - puck.x, ball.y - puck.y);

    // 1. Evaluate geometry-aligned shots to hit ball toward goal corners
    for (const target of aimTargets) {
      const bToGoalX = target.gx - ball.x;
      const bToGoalY = target.gy - ball.y;
      const bToGoalLen = Math.hypot(bToGoalX, bToGoalY) || 1;
      const dirX = bToGoalX / bToGoalLen;
      const dirY = bToGoalY / bToGoalLen;

      // Ideal contact point on back of ball
      const contactDist = puck.radius + ball.radius - 2;
      const aimX = ball.x - dirX * contactDist;
      const aimY = ball.y - dirY * contactDist;

      const shotAngle = Math.atan2(aimY - puck.y, aimX - puck.x);
      const powerScales = difficulty === 'easy' ? [0.75] : [0.7, 0.98];

      for (const pwr of powerScales) {
        const speed = PHYSICS.maxShotSpeed * pwr;
        const vx = Math.cos(shotAngle) * speed;
        const vy = Math.sin(shotAngle) * speed;

        const sim = simulateCandidateShot(bodies, idx, vx, vy, 95);
        let score = evaluateSimulation(sim, ball, dangerOnRight);

        // Slight preference for closer, cleaner strikes
        score -= distToBall * 0.05;

        if (score > bestScore) {
          bestScore = score;
          bestShot = { puckIndex: idx, angle: shotAngle, power: pwr };
        }
      }
    }

    // 2. Direct strike toward ball center (great for clears or scrambles)
    const directAngle = Math.atan2(ball.y - puck.y, ball.x - puck.x);
    const directSpeed = PHYSICS.maxShotSpeed * 0.88;
    const directSim = simulateCandidateShot(
      bodies,
      idx,
      Math.cos(directAngle) * directSpeed,
      Math.sin(directAngle) * directSpeed,
      90
    );
    let directScore = evaluateSimulation(directSim, ball, dangerOnRight) - distToBall * 0.04;
    if (directScore > bestScore) {
      bestScore = directScore;
      bestShot = { puckIndex: idx, angle: directAngle, power: 0.88 };
    }
  }

  if (!bestShot) {
    const fallbackIdx = botPuckIndices[0];
    const p = bodies[fallbackIdx];
    bestShot = {
      puckIndex: fallbackIdx,
      angle: Math.atan2(ball.y - p.y, ball.x - p.x),
      power: 0.75,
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
    // Bot scores in left goal!
    return 10000 - sim.frames * 5;
  }
  if (sim.goalTeam === 'left') {
    // Own goal - heavily penalize
    return -10000;
  }

  const b = sim.ball;
  let score = 0;

  // Reward advancing ball toward left goal
  const distGoalBefore = Math.hypot(origBall.x - PITCH_BOUNDS.left, origBall.y - PITCH_BOUNDS.centerY);
  const distGoalAfter = Math.hypot(b.x - PITCH_BOUNDS.left, b.y - PITCH_BOUNDS.centerY);
  score += (distGoalBefore - distGoalAfter) * 2.2;

  // Penalize pushing ball near own right goal
  const distOwnGoal = Math.hypot(b.x - PITCH_BOUNDS.right, b.y - PITCH_BOUNDS.centerY);
  if (distOwnGoal < 140) {
    score -= (140 - distOwnGoal) * 3.5;
  }

  // Bonus if ball was in danger and got cleared left
  if (dangerOnRight && b.x < origBall.x - 60) {
    score += 180;
  }

  // Reward shots aligned near goal Y-window
  if (b.x < PITCH_BOUNDS.left + 130 && b.y > PITCH_BOUNDS.goalTop && b.y < PITCH_BOUNDS.goalBottom) {
    score += 140;
  }

  return score;
}
