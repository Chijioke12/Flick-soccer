import {
  BOT_OPPONENTS,
  FORMATIONS,
  PHYSICS,
  PITCH,
  PITCH_BOUNDS,
  TEAM_KITS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  mapDpadDirection,
} from './constants.js';
import { SPRITE_PATHS } from './textures.js';
import { stepPhysics } from './physics.js';
import { computeBotShot } from './ai.js';
import { soundEngine } from '../audio/soundEngine.js';

function createTintedGlow(img, colorInt) {
  const w = img.naturalWidth || img.width || 76;
  const h = img.naturalHeight || img.height || 76;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0, w, h);
  octx.globalCompositeOperation = 'source-in';
  const hex = `#${colorInt.toString(16).padStart(6, '0')}`;
  octx.fillStyle = hex;
  octx.fillRect(0, 0, w, h);
  return off;
}

export class MatchScene {
  constructor(stageElement) {
    this.stageEl = stageElement;
    this.canvas = document.createElement('canvas');
    this.canvas.width = WORLD_WIDTH;
    this.canvas.height = WORLD_HEIGHT;
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.stageEl.innerHTML = '';
    this.stageEl.appendChild(this.canvas);

    this.callbacks = {};
    this.matchConfig = {
      mode: 'ai',
      difficulty: 'normal',
      goalsToWin: 2,
      arena: 'golden',
      leftKit: 'blue',
      rightKit: 'red',
      leftFormation: 'classic',
      rightFormation: 'classic',
    };

    this.state = 'IDLE'; // IDLE | AIMING | SIMULATING | GOAL_CELEBRATION | PAUSED | GAME_OVER
    this.prePauseState = 'AIMING';
    this.currentTurn = 'left';
    this.scores = { left: 0, right: 0 };
    this.turnTimer = PHYSICS.turnSeconds;
    this.lastTickSecond = -1;

    this.bodies = [];
    this.dragState = null;

    this.kaiSelectedPuckIdx = 0;
    this.kaiAimAngle = 0;
    this.kaiAimPower = 0.72;
    this.dirsHeld = new Set();
    this.useCCW = false;

    this.botDelayRemaining = 0;
    this.goalTimerRemaining = 0;
    this.pendingGoalWinner = null;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.confetti = [];

    this.images = {};
    this.tintedGlows = {};
    this.needsRedraw = true;
    this.rafId = 0;
    this.lastFrameTime = 0;

    this._createBodies();
    this._preloadSprites();
    this._setupPointerInput();
    this._setupKeyboardInput();
    this.applyFormationPositions('left');
    this.resize();
    this._startLoop();
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks || {};
  }

  setDpadCCW(enabled) {
    this.useCCW = !!enabled;
    this.dirsHeld.clear();
  }

  resize() {
    if (!this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    const availW = rect.width || window.innerWidth || 320;
    const availH = rect.height || window.innerHeight || 200;
    const scale = Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT);
    const cssW = Math.max(1, Math.floor(WORLD_WIDTH * scale));
    const cssH = Math.max(1, Math.floor(WORLD_HEIGHT * scale));
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.needsRedraw = true;
  }

  _preloadSprites() {
    const keys = Object.keys(SPRITE_PATHS);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const img = new Image();
      img.onload = () => {
        if (key === 'turn_glow') {
          this._buildTintedGlows(img);
        }
        this.needsRedraw = true;
      };
      img.src = SPRITE_PATHS[key];
      this.images[key] = img;
    }
  }

  _buildTintedGlows(glowImg) {
    const kits = Object.keys(TEAM_KITS);
    for (let i = 0; i < kits.length; i++) {
      const kitKey = kits[i];
      this.tintedGlows[kitKey] = createTintedGlow(glowImg, TEAM_KITS[kitKey].glow);
    }
  }

  _createBodies() {
    this.bodies = [];
    for (let i = 0; i < 5; i++) {
      this.bodies.push({
        id: `L${i}`,
        team: 'left',
        slotIndex: i,
        isBall: false,
        x: PITCH_BOUNDS.centerX - 100,
        y: PITCH_BOUNDS.centerY,
        vx: 0,
        vy: 0,
        radius: PHYSICS.puckRadius,
        mass: PHYSICS.puckMass,
        rotation: 0,
      });
    }
    for (let i = 0; i < 5; i++) {
      this.bodies.push({
        id: `R${i}`,
        team: 'right',
        slotIndex: i,
        isBall: false,
        x: PITCH_BOUNDS.centerX + 100,
        y: PITCH_BOUNDS.centerY,
        vx: 0,
        vy: 0,
        radius: PHYSICS.puckRadius,
        mass: PHYSICS.puckMass,
        rotation: 0,
      });
    }
    this.bodies.push({
      id: 'BALL',
      team: null,
      isBall: true,
      x: PITCH_BOUNDS.centerX,
      y: PITCH_BOUNDS.centerY,
      vx: 0,
      vy: 0,
      radius: PHYSICS.ballRadius,
      mass: PHYSICS.ballMass,
      rotation: 0,
    });
  }

  startMatch(config) {
    this.matchConfig = { ...this.matchConfig, ...config };
    this.scores = { left: 0, right: 0 };
    this.dirsHeld.clear();
    this.botDelayRemaining = 0;
    this.goalTimerRemaining = 0;
    this.pendingGoalWinner = null;
    this.confetti = [];
    this.shakeTime = 0;

    this.resize();
    this.applyFormationPositions('left');
    this._beginTurn('left');
    this.needsRedraw = true;
    soundEngine.playWhistle();
  }

  setFormation(team, formationId) {
    if (team === 'left') {
      this.matchConfig.leftFormation = formationId;
    } else {
      this.matchConfig.rightFormation = formationId;
    }
  }

  applyFormationPositions(kickoffTeam = 'left') {
    const halfW = PITCH.width / 2 - 22;
    const halfH = PITCH.height / 2 - 36;
    const leftForm = FORMATIONS[this.matchConfig.leftFormation] || FORMATIONS.classic;
    const rightForm = FORMATIONS[this.matchConfig.rightFormation] || FORMATIONS.classic;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      b.vx = 0;
      b.vy = 0;
      if (b.isBall) {
        b.x = PITCH_BOUNDS.centerX;
        b.y = PITCH_BOUNDS.centerY;
        b.rotation = 0;
      } else if (b.team === 'left') {
        const slot = leftForm.slots[b.slotIndex];
        b.x = PITCH_BOUNDS.left + 20 + slot.x * halfW;
        b.y = PITCH_BOUNDS.centerY + slot.y * halfH;
      } else {
        const slot = rightForm.slots[b.slotIndex];
        b.x = PITCH_BOUNDS.right - 20 - slot.x * halfW;
        b.y = PITCH_BOUNDS.centerY + slot.y * halfH;
      }
    }

    if (kickoffTeam === 'right') {
      const striker = this.bodies.find((b) => b.team === 'right' && b.slotIndex === 4);
      if (striker && striker.x > PITCH_BOUNDS.centerX + 55) {
        striker.x -= 12;
      }
    }
    this.needsRedraw = true;
  }

  pauseMatch() {
    if (this.state === 'PAUSED' || this.state === 'IDLE' || this.state === 'GAME_OVER') return;
    this.prePauseState = this.state;
    this.state = 'PAUSED';
    this.dragState = null;
    this.dirsHeld.clear();
    this.needsRedraw = true;
  }

  resumeMatch() {
    if (this.state !== 'PAUSED') return;
    this.state = this.prePauseState;
    this.dirsHeld.clear();
    this.lastFrameTime = performance.now();
    this.needsRedraw = true;
  }

  stopToTitle() {
    this.botDelayRemaining = 0;
    this.goalTimerRemaining = 0;
    this.pendingGoalWinner = null;
    this.confetti = [];
    this.shakeTime = 0;
    this.state = 'IDLE';
    this.dragState = null;
    this.dirsHeld.clear();
    this.applyFormationPositions('left');
    this.needsRedraw = true;
  }

  fireCurrentShotFromUI() {
    if (this.state === 'AIMING' && !this._isBotTurn()) {
      this._fireKaiShot();
    }
  }

  cyclePuckFromUI(dir = 1) {
    if (this.state === 'AIMING' && !this._isBotTurn()) {
      this._cycleSelectedPuck(dir);
    }
  }

  _isBotTurn() {
    return this.matchConfig.mode === 'ai' && this.currentTurn === 'right';
  }

  _beginTurn(team) {
    this.currentTurn = team;
    this.state = 'AIMING';
    this.turnTimer = PHYSICS.turnSeconds;
    this.lastTickSecond = -1;
    this.dragState = null;
    this.botDelayRemaining = 0;

    this._selectBestDefaultPuck(team);

    if (this.callbacks.onTurnChange) {
      this.callbacks.onTurnChange(team, this._isBotTurn());
    }
    this._emitAimTelemetry();

    if (this._isBotTurn()) {
      const bot = BOT_OPPONENTS[this.matchConfig.difficulty] || BOT_OPPONENTS.normal;
      this.botDelayRemaining = bot.thinkMs / 1000;
    }
    this.needsRedraw = true;
  }

  _emitAimTelemetry() {
    if (!this.callbacks.onAimUpdate) return;
    const puck = this.bodies[this.kaiSelectedPuckIdx];
    const slotNum = puck ? puck.slotIndex + 1 : 1;
    const pct = Math.round(this.kaiAimPower * 100);
    this.callbacks.onAimUpdate(slotNum, pct, this._isBotTurn());
  }

  _selectBestDefaultPuck(team) {
    const ball = this.bodies.find((b) => b.isBall);
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.isBall && b.team === team) {
        const d = Math.hypot(ball.x - b.x, ball.y - b.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
    }

    this.kaiSelectedPuckIdx = bestIdx;
    const sel = this.bodies[bestIdx];
    this.kaiAimAngle = Math.atan2(ball.y - sel.y, ball.x - sel.x);
    this.kaiAimPower = 0.72;
  }

  _executeBotShot() {
    if (this.state !== 'AIMING' || !this._isBotTurn()) return;
    const shot = computeBotShot(this.bodies, this.matchConfig.difficulty);
    const puck = this.bodies[shot.puckIndex];
    this.kaiSelectedPuckIdx = shot.puckIndex;
    puck.vx = shot.vx;
    puck.vy = shot.vy;
    soundEngine.playFlick(shot.power);
    this._enterSimulating();
  }

  _enterSimulating() {
    this.state = 'SIMULATING';
    this.dragState = null;
    this.dirsHeld.clear();
    this.needsRedraw = true;
  }

  _toWorldCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    return {
      x: ((clientX - rect.left) / w) * WORLD_WIDTH,
      y: ((clientY - rect.top) / h) * WORLD_HEIGHT,
    };
  }

  _setupPointerInput() {
    const handleDown = (clientX, clientY) => {
      soundEngine.init();
      if (this.state !== 'AIMING' || this._isBotTurn()) return;
      if (this.callbacks.isModalOpen && this.callbacks.isModalOpen()) return;

      const pt = this._toWorldCoords(clientX, clientY);
      let closest = null;
      let closestDist = PHYSICS.puckRadius * 1.55;

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (!b.isBall && b.team === this.currentTurn) {
          const d = Math.hypot(pt.x - b.x, pt.y - b.y);
          if (d <= closestDist) {
            closestDist = d;
            closest = i;
          }
        }
      }

      if (closest !== null) {
        this.kaiSelectedPuckIdx = closest;
        this.dragState = { puckIndex: closest, pullX: 0, pullY: 0 };
        this._emitAimTelemetry();
        this.needsRedraw = true;
        soundEngine.playSelect();
      }
    };

    const handleMove = (clientX, clientY) => {
      if (!this.dragState || this.state !== 'AIMING') return;
      const pt = this._toWorldCoords(clientX, clientY);
      const puck = this.bodies[this.dragState.puckIndex];
      let dx = puck.x - pt.x;
      let dy = puck.y - pt.y;
      const len = Math.hypot(dx, dy);
      if (len > PHYSICS.maxPullDist) {
        dx = (dx / len) * PHYSICS.maxPullDist;
        dy = (dy / len) * PHYSICS.maxPullDist;
      }
      this.dragState.pullX = dx;
      this.dragState.pullY = dy;
      this.kaiAimPower = Math.max(0.2, Math.min(1, len / PHYSICS.maxPullDist));
      this._emitAimTelemetry();
      this.needsRedraw = true;
    };

    const handleUp = () => {
      if (!this.dragState || this.state !== 'AIMING') {
        this.dragState = null;
        return;
      }

      const { puckIndex, pullX, pullY } = this.dragState;
      const pullDist = Math.hypot(pullX, pullY);
      this.dragState = null;

      if (pullDist >= PHYSICS.minPullDist) {
        const powerRatio = Math.min(1, pullDist / PHYSICS.maxPullDist);
        const speed = powerRatio * PHYSICS.maxShotSpeed;
        const puck = this.bodies[puckIndex];
        puck.vx = (pullX / pullDist) * speed;
        puck.vy = (pullY / pullDist) * speed;
        soundEngine.playFlick(powerRatio);
        this._enterSimulating();
      } else {
        this.needsRedraw = true;
      }
    };

    this.canvas.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      handleDown(ev.clientX, ev.clientY);
    });
    window.addEventListener('mousemove', (ev) => {
      if (this.dragState) handleMove(ev.clientX, ev.clientY);
    });
    window.addEventListener('mouseup', () => {
      if (this.dragState) handleUp();
    });

    this.canvas.addEventListener(
      'touchstart',
      (ev) => {
        if (ev.touches && ev.touches.length > 0) {
          ev.preventDefault();
          const t = ev.touches[0];
          handleDown(t.clientX, t.clientY);
        }
      },
      { passive: false }
    );
    window.addEventListener(
      'touchmove',
      (ev) => {
        if (this.dragState && ev.touches && ev.touches.length > 0) {
          ev.preventDefault();
          const t = ev.touches[0];
          handleMove(t.clientX, t.clientY);
        }
      },
      { passive: false }
    );
    window.addEventListener('touchend', () => {
      if (this.dragState) handleUp();
    });
    window.addEventListener('touchcancel', () => {
      if (this.dragState) {
        this.dragState = null;
        this.needsRedraw = true;
      }
    });
  }

  _setupKeyboardInput() {
    window.addEventListener('keydown', (ev) => {
      if (this.state !== 'AIMING' || this._isBotTurn()) return;
      if (this.callbacks.isModalOpen && this.callbacks.isModalOpen()) return;

      soundEngine.init();
      const k = ev.key;

      if (k === '0' || k === '*' || k === '1' || k === '3' || k === 'Tab') {
        ev.preventDefault();
        this._cycleSelectedPuck(k === '1' ? -1 : 1);
        return;
      }

      if (k === 'Enter' || k === '5' || k === ' ') {
        ev.preventDefault();
        this._fireKaiShot();
        return;
      }

      const dir = mapDpadDirection(k, this.useCCW);
      if (dir) {
        ev.preventDefault();
        this.dirsHeld.add(dir);
      }
    });

    window.addEventListener('keyup', (ev) => {
      const dir = mapDpadDirection(ev.key, this.useCCW);
      if (dir) {
        this.dirsHeld.delete(dir);
      }
    });
  }

  _cycleSelectedPuck(dir = 1) {
    const indices = [];
    for (let i = 0; i < this.bodies.length; i++) {
      if (!this.bodies[i].isBall && this.bodies[i].team === this.currentTurn) {
        indices.push(i);
      }
    }
    const pos = indices.indexOf(this.kaiSelectedPuckIdx);
    const nextPos = (pos + dir + indices.length) % indices.length;
    this.kaiSelectedPuckIdx = indices[nextPos];

    const ball = this.bodies.find((b) => b.isBall);
    const puck = this.bodies[this.kaiSelectedPuckIdx];
    this.kaiAimAngle = Math.atan2(ball.y - puck.y, ball.x - puck.x);
    this._emitAimTelemetry();
    this.needsRedraw = true;
    soundEngine.playSelect();
  }

  _fireKaiShot() {
    const puck = this.bodies[this.kaiSelectedPuckIdx];
    if (!puck || puck.team !== this.currentTurn) return;
    const speed = PHYSICS.maxShotSpeed * this.kaiAimPower;
    puck.vx = Math.cos(this.kaiAimAngle) * speed;
    puck.vy = Math.sin(this.kaiAimAngle) * speed;
    soundEngine.playFlick(this.kaiAimPower);
    this._enterSimulating();
  }

  _handleGoal(scoringTeam) {
    this.state = 'GOAL_CELEBRATION';
    this.scores[scoringTeam] += 1;

    soundEngine.playGoal();
    this._spawnGoalConfetti(scoringTeam);
    this.shakeTime = 0.22;
    this.shakeIntensity = 7;

    if (this.callbacks.onGoal) {
      this.callbacks.onGoal(scoringTeam, { ...this.scores });
    }

    this.pendingGoalWinner = scoringTeam;
    this.goalTimerRemaining = 1.7;
    this.needsRedraw = true;
  }

  _spawnGoalConfetti(scoringTeam) {
    const gx = scoringTeam === 'left' ? PITCH_BOUNDS.right : PITCH_BOUNDS.left;
    const gy = PITCH_BOUNDS.centerY;
    const colors = ['#facc15', '#38bdf8', '#f43f5e', '#4ade80', '#ffffff'];

    for (let i = 0; i < 24; i++) {
      const angle = (scoringTeam === 'left' ? Math.PI : 0) + (Math.random() - 0.5) * 1.9;
      const dist = 60 + Math.random() * 140;
      const maxLife = 0.75 + Math.random() * 0.35;
      this.confetti.push({
        x: gx,
        y: gy + (Math.random() - 0.5) * 90,
        vx: (Math.cos(angle) * dist) / maxLife,
        vy: (Math.sin(angle) * dist) / maxLife,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 8,
        life: 0,
        maxLife,
        color: colors[i % colors.length],
      });
    }
  }

  _startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this._update(now, dt);
      if (this.needsRedraw) {
        this._render(now);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  _update(timeMs, dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      this.needsRedraw = true;
    }

    if (this.confetti.length > 0) {
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const c = this.confetti[i];
        c.life += dt;
        if (c.life >= c.maxLife) {
          this.confetti.splice(i, 1);
          continue;
        }
        const damp = Math.pow(0.94, dt * 60);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= damp;
        c.vy *= damp;
        c.angle += c.vAngle * dt;
      }
      this.needsRedraw = true;
    }

    if (this.state === 'IDLE' || this.state === 'PAUSED' || this.state === 'GAME_OVER') {
      return;
    }

    if (this.state === 'GOAL_CELEBRATION') {
      const { events } = stepPhysics(this.bodies, dt, false);
      if (events && events.puckHits > 0) soundEngine.playClack(events.puckHits);
      this._advanceBallRotation(dt);
      this.needsRedraw = true;

      this.goalTimerRemaining -= dt;
      if (this.goalTimerRemaining <= 0) {
        const scorer = this.pendingGoalWinner;
        this.pendingGoalWinner = null;
        if (this.scores[scorer] >= this.matchConfig.goalsToWin) {
          this.state = 'GAME_OVER';
          soundEngine.playWin();
          if (this.callbacks.onMatchOver) {
            this.callbacks.onMatchOver(scorer, { ...this.scores });
          }
        } else {
          const nextKickoff = scorer === 'left' ? 'right' : 'left';
          this.applyFormationPositions(nextKickoff);
          this._beginTurn(nextKickoff);
        }
      }
      return;
    }

    if (this.state === 'AIMING') {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      const secCeil = Math.ceil(this.turnTimer);
      if (secCeil <= 4 && secCeil > 0 && secCeil !== this.lastTickSecond) {
        this.lastTickSecond = secCeil;
        soundEngine.playTick();
      }
      if (this.callbacks.onTimerTick) {
        this.callbacks.onTimerTick(this.turnTimer, PHYSICS.turnSeconds, this.currentTurn);
      }

      if (this.turnTimer <= 0) {
        soundEngine.playTimeout();
        this.botDelayRemaining = 0;
        if (this.callbacks.onTimeout) {
          this.callbacks.onTimeout(this.currentTurn, this._isBotTurn());
        }
        const nextTeam = this.currentTurn === 'left' ? 'right' : 'left';
        this._beginTurn(nextTeam);
        return;
      }

      if (this._isBotTurn()) {
        this.botDelayRemaining -= dt;
        if (this.botDelayRemaining <= 0) {
          this._executeBotShot();
          return;
        }
      } else {
        const rotSpeed = 2.4 * dt;
        const pwrSpeed = 0.72 * dt;
        let changed = false;
        if (this.dirsHeld.has('Left')) {
          this.kaiAimAngle -= rotSpeed;
          changed = true;
        }
        if (this.dirsHeld.has('Right')) {
          this.kaiAimAngle += rotSpeed;
          changed = true;
        }
        if (this.dirsHeld.has('Up')) {
          this.kaiAimPower = Math.min(1, this.kaiAimPower + pwrSpeed);
          changed = true;
        }
        if (this.dirsHeld.has('Down')) {
          this.kaiAimPower = Math.max(0.25, this.kaiAimPower - pwrSpeed);
          changed = true;
        }
        if (changed) {
          this._emitAimTelemetry();
        }
      }

      // Redraw aiming pulse cleanly
      this.needsRedraw = true;
    } else if (this.state === 'SIMULATING') {
      const { anyMoving, events, goalTeam } = stepPhysics(this.bodies, dt, true);

      if (events.puckHits > 0) soundEngine.playClack(events.puckHits);
      if (events.wallHits > 0) soundEngine.playWallBounce(events.wallHits);
      if (events.postHit) soundEngine.playPostClang();

      this._advanceBallRotation(dt);
      this.needsRedraw = true;

      if (goalTeam) {
        this._handleGoal(goalTeam);
        return;
      }

      if (!anyMoving) {
        const nextTeam = this.currentTurn === 'left' ? 'right' : 'left';
        this._beginTurn(nextTeam);
      }
    }
  }

  _advanceBallRotation(dt) {
    const ball = this.bodies[this.bodies.length - 1];
    if (ball && ball.isBall && (ball.vx !== 0 || ball.vy !== 0)) {
      const speed = Math.hypot(ball.vx, ball.vy);
      ball.rotation += (speed * dt) / (ball.radius * 1.2);
    }
  }

  _render(timeMs) {
    const ctx = this.ctx;
    if (!ctx) return;

    this.needsRedraw = this.state === 'AIMING' || this.state === 'SIMULATING' || this.confetti.length > 0;

    ctx.save();
    if (this.shakeTime > 0) {
      const sx = (Math.random() * 2 - 1) * this.shakeIntensity;
      const sy = (Math.random() * 2 - 1) * this.shakeIntensity;
      ctx.translate(sx, sy);
    }

    // 1. Arena background
    const arenaImg = this.images[`arena_${this.matchConfig.arena}`];
    if (arenaImg && arenaImg.complete && arenaImg.naturalWidth > 0) {
      ctx.drawImage(arenaImg, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    } else {
      ctx.fillStyle = '#232018';
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // 2. Turn glow indicators
    if (this.state === 'AIMING') {
      const pulse = 0.96 + Math.sin(timeMs * 0.007) * 0.06;
      const activeKit =
        this.currentTurn === 'left' ? this.matchConfig.leftKit : this.matchConfig.rightKit;
      const glowAsset = this.tintedGlows[activeKit] || this.images.turn_glow;
      if (glowAsset) {
        const gw = glowAsset.width || glowAsset.naturalWidth || 76;
        const gh = glowAsset.height || glowAsset.naturalHeight || 76;
        for (let i = 0; i < this.bodies.length; i++) {
          const b = this.bodies[i];
          if (b.isBall || b.team !== this.currentTurn) continue;
          const sc =
            i === this.kaiSelectedPuckIdx && !this._isBotTurn() ? pulse * 1.1 : pulse * 0.94;
          const dw = gw * sc;
          const dh = gh * sc;
          ctx.drawImage(glowAsset, b.x - dw / 2, b.y - dh / 2, dw, dh);
        }
      }
    }

    // 3. Pucks & Ball
    const leftImg = this.images[`puck_${this.matchConfig.leftKit}`];
    const rightImg = this.images[`puck_${this.matchConfig.rightKit}`];
    const ballImg = this.images.toy_ball;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.isBall) {
        if (ballImg && ballImg.complete && ballImg.naturalWidth > 0) {
          const bw = ballImg.naturalWidth;
          const bh = ballImg.naturalHeight;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rotation);
          ctx.drawImage(ballImg, -bw / 2, -bh / 2);
          ctx.restore();
        }
      } else {
        const img = b.team === 'left' ? leftImg : rightImg;
        if (img && img.complete && img.naturalWidth > 0) {
          const pw = img.naturalWidth;
          const ph = img.naturalHeight;
          ctx.drawImage(img, b.x - pw / 2, b.y - ph / 2);
        }
      }
    }

    // 4. Aim guides
    if (this.state === 'AIMING' && !this._isBotTurn()) {
      if (this.dragState) {
        const puck = this.bodies[this.dragState.puckIndex];
        const pullDist = Math.hypot(this.dragState.pullX, this.dragState.pullY);
        const powerRatio = Math.min(1, pullDist / PHYSICS.maxPullDist);
        const angle = Math.atan2(this.dragState.pullY, this.dragState.pullX);
        this._renderAimVisual(ctx, puck, angle, powerRatio, pullDist >= PHYSICS.minPullDist, false);
      } else {
        const sel = this.bodies[this.kaiSelectedPuckIdx];
        if (sel && sel.team === this.currentTurn) {
          this._renderAimVisual(ctx, sel, this.kaiAimAngle, this.kaiAimPower, true, true);
        }
      }
    }

    // 5. Confetti
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.fillRect(-4.5, -3, 9, 6);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderAimVisual(ctx, puck, angle, powerRatio, isReady, isKeyboardCursor) {
    const color = !isReady
      ? '#94a3b8'
      : powerRatio < 0.45
        ? '#84cc16'
        : powerRatio < 0.8
          ? '#facc15'
          : '#ef4444';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = isKeyboardCursor ? 3.5 : 4;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.radius + 5 + powerRatio * 14, 0, Math.PI * 2);
    ctx.stroke();

    if (!isReady) {
      ctx.restore();
      return;
    }

    const arrowLen = 38 + powerRatio * 102;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const endX = puck.x + cosA * arrowLen;
    const endY = puck.y + sinA * arrowLen;

    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const dist = puck.radius + 8 + t * (arrowLen - puck.radius - 8);
      const dx = puck.x + cosA * dist;
      const dy = puck.y + sinA * dist;
      const dotR = 4.4 - t * 1.4;

      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(dx, dy, dotR + 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    const headLen = 13;
    const a1 = angle + Math.PI * 0.78;
    const a2 = angle - Math.PI * 0.78;

    ctx.globalAlpha = 0.92;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(endX + cosA * 5, endY + sinA * 5);
    ctx.lineTo(endX + Math.cos(a1) * (headLen + 2), endY + Math.sin(a1) * (headLen + 2));
    ctx.lineTo(endX + Math.cos(a2) * (headLen + 2), endY + Math.sin(a2) * (headLen + 2));
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(endX + cosA * 2, endY + sinA * 2);
    ctx.lineTo(endX + Math.cos(a1) * headLen, endY + Math.sin(a1) * headLen);
    ctx.lineTo(endX + Math.cos(a2) * headLen, endY + Math.sin(a2) * headLen);
    ctx.closePath();
    ctx.fill();

    if (!isKeyboardCursor && this.dragState) {
      const tailX = puck.x - this.dragState.pullX;
      const tailY = puck.y - this.dragState.pullY;

      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(puck.x, puck.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(tailX, tailY, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }
}
