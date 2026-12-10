import Phaser from 'phaser';
import {
  BOT_OPPONENTS,
  FORMATIONS,
  PHYSICS,
  PITCH,
  PITCH_BOUNDS,
  TEAM_KITS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants.js';
import {
  generateArenaTexture,
  generateBallTexture,
  generateGlowTexture,
  generatePuckTexture,
} from './textures.js';
import { stepPhysics } from './physics.js';
import { computeBotShot } from './ai.js';
import { soundEngine } from '../audio/soundEngine.js';

export class MatchScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MatchScene' });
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
    this.currentTurn = 'left'; // 'left' | 'right'
    this.scores = { left: 0, right: 0 };
    this.turnTimer = PHYSICS.turnSeconds;
    this.lastTickSecond = -1;

    this.bodies = [];
    this.arenaSprite = null;
    this.aimGraphics = null;
    this.dragState = null;

    // KaiOS D-pad / keyboard aiming state
    this.kaiSelectedPuckIdx = 0;
    this.kaiAimAngle = 0;
    this.kaiAimPower = 0.72;
    this.keysHeld = new Set();
    this.botTimerEvent = null;
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks || {};
  }

  create() {
    generateBallTexture(this);
    generateGlowTexture(this);

    const arenaTex = generateArenaTexture(this, this.matchConfig.arena);
    this.arenaSprite = this.add.image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, arenaTex).setDepth(0);

    this.aimGraphics = this.add.graphics().setDepth(15);

    this._createEntities();
    this._setupPointerInput();
    this._setupKeyboardInput();

    // Render initial preview formation behind title screen
    this.applyFormationPositions('left');
  }

  _createEntities() {
    // Clean up any existing sprites
    this.bodies.forEach((b) => {
      if (b.glowSprite) b.glowSprite.destroy();
      if (b.sprite) b.sprite.destroy();
    });
    this.bodies = [];

    const leftTex = generatePuckTexture(this, this.matchConfig.leftKit);
    const rightTex = generatePuckTexture(this, this.matchConfig.rightKit);

    // 5 Left Team Pucks
    for (let i = 0; i < 5; i++) {
      const glow = this.add
        .image(0, 0, 'turn_glow')
        .setDepth(4)
        .setTint(TEAM_KITS[this.matchConfig.leftKit]?.glow || 0x38bdf8)
        .setVisible(false);
      const sprite = this.add.image(0, 0, leftTex).setDepth(10);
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
        sprite,
        glowSprite: glow,
      });
    }

    // 5 Right Team Pucks
    for (let i = 0; i < 5; i++) {
      const glow = this.add
        .image(0, 0, 'turn_glow')
        .setDepth(4)
        .setTint(TEAM_KITS[this.matchConfig.rightKit]?.glow || 0xa7f3d0)
        .setVisible(false);
      const sprite = this.add.image(0, 0, rightTex).setDepth(10);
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
        sprite,
        glowSprite: glow,
      });
    }

    // Toy Soccer Ball
    const ballSprite = this.add.image(PITCH_BOUNDS.centerX, PITCH_BOUNDS.centerY, 'toy_ball').setDepth(12);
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
      sprite: ballSprite,
      glowSprite: null,
    });
  }

  startMatch(config) {
    this.matchConfig = { ...this.matchConfig, ...config };
    this.scores = { left: 0, right: 0 };

    if (this.botTimerEvent) {
      this.botTimerEvent.remove(false);
      this.botTimerEvent = null;
    }

    // Update arena & puck textures if user changed stadium or kit
    const arenaTex = generateArenaTexture(this, this.matchConfig.arena);
    this.arenaSprite.setTexture(arenaTex);

    const leftTex = generatePuckTexture(this, this.matchConfig.leftKit);
    const rightTex = generatePuckTexture(this, this.matchConfig.rightKit);
    this.bodies.forEach((b) => {
      if (!b.isBall) {
        b.sprite.setTexture(b.team === 'left' ? leftTex : rightTex);
        const kitKey = b.team === 'left' ? this.matchConfig.leftKit : this.matchConfig.rightKit;
        b.glowSprite.setTint(TEAM_KITS[kitKey]?.glow || 0xa7f3d0);
      }
    });

    this.applyFormationPositions('left');
    this._beginTurn('left');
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

    for (const b of this.bodies) {
      b.vx = 0;
      b.vy = 0;
      if (b.isBall) {
        b.x = PITCH_BOUNDS.centerX;
        b.y = PITCH_BOUNDS.centerY;
      } else if (b.team === 'left') {
        const slot = leftForm.slots[b.slotIndex];
        b.x = PITCH_BOUNDS.left + 20 + slot.x * halfW;
        b.y = PITCH_BOUNDS.centerY + slot.y * halfH;
      } else {
        const slot = rightForm.slots[b.slotIndex];
        b.x = PITCH_BOUNDS.right - 20 - slot.x * halfW;
        b.y = PITCH_BOUNDS.centerY + slot.y * halfH;
      }
      b.sprite.setPosition(b.x, b.y);
      if (b.glowSprite) b.glowSprite.setPosition(b.x, b.y);
    }

    // Nudge kickoff team's forward slightly closer or keep clean center kickoff
    if (kickoffTeam === 'right') {
      const striker = this.bodies.find((b) => b.team === 'right' && b.slotIndex === 4);
      if (striker && striker.x > PITCH_BOUNDS.centerX + 55) {
        striker.x -= 12;
      }
    }
    this._syncSprites();
  }

  pauseMatch() {
    if (this.state === 'PAUSED' || this.state === 'IDLE' || this.state === 'GAME_OVER') return;
    this.prePauseState = this.state;
    this.state = 'PAUSED';
    this.dragState = null;
    this.aimGraphics.clear();
  }

  resumeMatch() {
    if (this.state !== 'PAUSED') return;
    this.state = this.prePauseState;
    if (this.state === 'AIMING' && this._isBotTurn()) {
      this._scheduleBotShot();
    }
  }

  stopToTitle() {
    if (this.botTimerEvent) {
      this.botTimerEvent.remove(false);
      this.botTimerEvent = null;
    }
    this.state = 'IDLE';
    this.dragState = null;
    this.aimGraphics.clear();
    this._hideAllGlows();
    this.applyFormationPositions('left');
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

    this._selectBestDefaultPuck(team);

    if (this.callbacks.onTurnChange) {
      this.callbacks.onTurnChange(team, this._isBotTurn());
    }

    if (this._isBotTurn()) {
      this._scheduleBotShot();
    }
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

  _scheduleBotShot() {
    if (this.botTimerEvent) {
      this.botTimerEvent.remove(false);
    }
    const bot = BOT_OPPONENTS[this.matchConfig.difficulty] || BOT_OPPONENTS.normal;
    this.botTimerEvent = this.time.delayedCall(bot.thinkMs, () => {
      this.botTimerEvent = null;
      if (this.state !== 'AIMING' || !this._isBotTurn()) return;
      const shot = computeBotShot(this.bodies, this.matchConfig.difficulty);
      const puck = this.bodies[shot.puckIndex];
      this.kaiSelectedPuckIdx = shot.puckIndex;
      puck.vx = shot.vx;
      puck.vy = shot.vy;
      soundEngine.playFlick(shot.power);
      this._enterSimulating();
    });
  }

  _enterSimulating() {
    this.state = 'SIMULATING';
    this.dragState = null;
    this.aimGraphics.clear();
    this._hideAllGlows();
  }

  _hideAllGlows() {
    for (const b of this.bodies) {
      if (b.glowSprite) b.glowSprite.setVisible(false);
    }
  }

  _setupPointerInput() {
    this.input.on('pointerdown', (pointer) => {
      soundEngine.init();
      if (this.state !== 'AIMING' || this._isBotTurn()) return;

      let closest = null;
      let closestDist = PHYSICS.puckRadius * 1.55;

      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (!b.isBall && b.team === this.currentTurn) {
          const d = Math.hypot(pointer.x - b.x, pointer.y - b.y);
          if (d <= closestDist) {
            closestDist = d;
            closest = i;
          }
        }
      }

      if (closest !== null) {
        this.kaiSelectedPuckIdx = closest;
        this.dragState = {
          puckIndex: closest,
          pullX: 0,
          pullY: 0,
        };
        soundEngine.playSelect();
      }
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.dragState || this.state !== 'AIMING') return;
      const puck = this.bodies[this.dragState.puckIndex];
      let dx = puck.x - pointer.x;
      let dy = puck.y - pointer.y;
      const len = Math.hypot(dx, dy);
      if (len > PHYSICS.maxPullDist) {
        dx = (dx / len) * PHYSICS.maxPullDist;
        dy = (dy / len) * PHYSICS.maxPullDist;
      }
      this.dragState.pullX = dx;
      this.dragState.pullY = dy;
    });

    this.input.on('pointerup', () => {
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
      }
    });
  }

  _setupKeyboardInput() {
    this.input.keyboard.on('keydown', (ev) => {
      if (this.state !== 'AIMING' || this._isBotTurn()) return;
      // Ignore keys if user is typing in an input or modal is open
      if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;

      soundEngine.init();
      const k = ev.key;

      if (k === 'Tab' || k === '0' || k === '*' || k === '#' || k === 'c' || k === 'C') {
        ev.preventDefault();
        this._cycleSelectedPuck(1);
        if (this.callbacks.onKeypadUsed) this.callbacks.onKeypadUsed();
        return;
      }

      if (k === 'Enter' || k === '5' || k === ' ') {
        ev.preventDefault();
        this._fireKaiShot();
        if (this.callbacks.onKeypadUsed) this.callbacks.onKeypadUsed();
        return;
      }

      if (
        k === 'ArrowLeft' ||
        k === 'ArrowRight' ||
        k === 'ArrowUp' ||
        k === 'ArrowDown' ||
        k === '4' ||
        k === '6' ||
        k === '2' ||
        k === '8' ||
        k === 'a' ||
        k === 'd' ||
        k === 'w' ||
        k === 's'
      ) {
        ev.preventDefault();
        this.keysHeld.add(k);
        if (this.callbacks.onKeypadUsed) this.callbacks.onKeypadUsed();
      }
    });

    this.input.keyboard.on('keyup', (ev) => {
      this.keysHeld.delete(ev.key);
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
    this.aimGraphics.clear();
    this._hideAllGlows();
    this.scores[scoringTeam] += 1;

    soundEngine.playGoal();
    this._spawnGoalConfetti(scoringTeam);
    this.cameras.main.shake(220, 0.008);

    if (this.callbacks.onGoal) {
      this.callbacks.onGoal(scoringTeam, { ...this.scores });
    }

    const wonMatch = this.scores[scoringTeam] >= this.matchConfig.goalsToWin;
    this.time.delayedCall(1700, () => {
      if (this.state === 'IDLE') return;
      if (wonMatch) {
        this.state = 'GAME_OVER';
        soundEngine.playWin();
        if (this.callbacks.onMatchOver) {
          this.callbacks.onMatchOver(scoringTeam, { ...this.scores });
        }
      } else {
        const nextKickoff = scoringTeam === 'left' ? 'right' : 'left';
        this.applyFormationPositions(nextKickoff);
        this._beginTurn(nextKickoff);
      }
    });
  }

  _spawnGoalConfetti(scoringTeam) {
    const gx = scoringTeam === 'left' ? PITCH_BOUNDS.right : PITCH_BOUNDS.left;
    const gy = PITCH_BOUNDS.centerY;
    const colors = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x4ade80, 0xffffff];

    for (let i = 0; i < 24; i++) {
      const piece = this.add
        .rectangle(gx, gy + (Math.random() - 0.5) * 90, 9, 6, colors[i % colors.length])
        .setDepth(30);
      const angle = (scoringTeam === 'left' ? Math.PI : 0) + (Math.random() - 0.5) * 1.9;
      const dist = 60 + Math.random() * 140;
      this.tweens.add({
        targets: piece,
        x: gx + Math.cos(angle) * dist,
        y: gy + Math.sin(angle) * dist,
        angle: (Math.random() - 0.5) * 360,
        alpha: 0,
        duration: 750 + Math.random() * 350,
        ease: 'Cubic.easeOut',
        onComplete: () => piece.destroy(),
      });
    }
  }

  update(time, delta) {
    const dt = delta / 1000;

    if (this.state === 'AIMING') {
      // Turn countdown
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
        if (this.botTimerEvent) {
          this.botTimerEvent.remove(false);
          this.botTimerEvent = null;
        }
        if (this.callbacks.onTimeout) {
          this.callbacks.onTimeout(this.currentTurn, this._isBotTurn());
        }
        const nextTeam = this.currentTurn === 'left' ? 'right' : 'left';
        this._beginTurn(nextTeam);
        return;
      }

      // Process held KaiOS D-pad / keyboard keys
      if (!this._isBotTurn()) {
        const rotSpeed = 2.45 * dt;
        const pwrSpeed = 0.72 * dt;
        if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('4') || this.keysHeld.has('a')) {
          this.kaiAimAngle -= rotSpeed;
        }
        if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('6') || this.keysHeld.has('d')) {
          this.kaiAimAngle += rotSpeed;
        }
        if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('2') || this.keysHeld.has('w')) {
          this.kaiAimPower = Math.min(1, this.kaiAimPower + pwrSpeed);
        }
        if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('8') || this.keysHeld.has('s')) {
          this.kaiAimPower = Math.max(0.2, this.kaiAimPower - pwrSpeed);
        }
      }

      this._updateGlows(time);
      this._drawAimGuides();
    } else if (this.state === 'SIMULATING' || this.state === 'GOAL_CELEBRATION') {
      const { anyMoving, events } = stepPhysics(this.bodies, dt, true);

      if (events.puckHits > 0) soundEngine.playClack(events.puckHits);
      if (events.wallHits > 0) soundEngine.playWallBounce(events.wallHits);
      if (events.postHit) soundEngine.playPostClang();

      this._syncSprites(dt);

      if (this.state === 'SIMULATING' && events.goalTeam) {
        this._handleGoal(events.goalTeam);
        return;
      }

      if (this.state === 'SIMULATING' && !anyMoving) {
        const nextTeam = this.currentTurn === 'left' ? 'right' : 'left';
        this._beginTurn(nextTeam);
      }
    }
  }

  _updateGlows(time) {
    const pulse = 0.96 + Math.sin(time * 0.007) * 0.06;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.glowSprite) continue;
      if (b.team === this.currentTurn) {
        b.glowSprite.setVisible(true);
        b.glowSprite.setPosition(b.x, b.y);
        b.glowSprite.setScale(i === this.kaiSelectedPuckIdx && !this._isBotTurn() ? pulse * 1.08 : pulse * 0.94);
      } else {
        b.glowSprite.setVisible(false);
      }
    }
  }

  _drawAimGuides() {
    this.aimGraphics.clear();
    if (this._isBotTurn()) return;

    // 1. If mouse/touch dragging
    if (this.dragState) {
      const puck = this.bodies[this.dragState.puckIndex];
      const pullDist = Math.hypot(this.dragState.pullX, this.dragState.pullY);
      const powerRatio = Math.min(1, pullDist / PHYSICS.maxPullDist);
      const angle = Math.atan2(this.dragState.pullY, this.dragState.pullX);

      this._renderAimVisual(puck, angle, powerRatio, pullDist >= PHYSICS.minPullDist);
      return;
    }

    // 2. Otherwise show subtle KaiOS / active selection ring + directional preview
    const sel = this.bodies[this.kaiSelectedPuckIdx];
    if (sel && sel.team === this.currentTurn) {
      this._renderAimVisual(sel, this.kaiAimAngle, this.kaiAimPower, true, true);
    }
  }

  _renderAimVisual(puck, angle, powerRatio, isReady, isKeyboardCursor = false) {
    const g = this.aimGraphics;
    const color = !isReady
      ? 0x94a3b8
      : powerRatio < 0.45
        ? 0x84cc16
        : powerRatio < 0.8
          ? 0xfacc15
          : 0xef4444;

    // Power ring around puck
    g.lineStyle(isKeyboardCursor ? 3 : 4, color, isKeyboardCursor ? 0.82 : 0.95);
    g.strokeCircle(puck.x, puck.y, puck.radius + 5 + powerRatio * 14);

    if (!isReady) return;

    // Forward dotted aim line & arrowhead
    const arrowLen = 36 + powerRatio * 100;
    const endX = puck.x + Math.cos(angle) * arrowLen;
    const endY = puck.y + Math.sin(angle) * arrowLen;

    // Cartoon dark outline behind aim dots
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const dx = puck.x + Math.cos(angle) * (puck.radius + 8 + t * (arrowLen - puck.radius - 8));
      const dy = puck.y + Math.sin(angle) * (puck.radius + 8 + t * (arrowLen - puck.radius - 8));
      const dotR = 4.2 - t * 1.4;
      g.fillStyle(0x1e293b, 0.85);
      g.fillCircle(dx, dy, dotR + 1.5);
      g.fillStyle(color, 1);
      g.fillCircle(dx, dy, dotR);
    }

    // Arrowhead
    const headLen = 12;
    const a1 = angle + Math.PI * 0.78;
    const a2 = angle - Math.PI * 0.78;
    g.fillStyle(0x1e293b, 0.9);
    g.fillTriangle(
      endX + Math.cos(angle) * 5,
      endY + Math.sin(angle) * 5,
      endX + Math.cos(a1) * (headLen + 2),
      endY + Math.sin(a1) * (headLen + 2),
      endX + Math.cos(a2) * (headLen + 2),
      endY + Math.sin(a2) * (headLen + 2)
    );
    g.fillStyle(color, 1);
    g.fillTriangle(
      endX + Math.cos(angle) * 2,
      endY + Math.sin(angle) * 2,
      endX + Math.cos(a1) * headLen,
      endY + Math.sin(a1) * headLen,
      endX + Math.cos(a2) * headLen,
      endY + Math.sin(a2) * headLen
    );

    // If dragging, also draw slingshot tail
    if (!isKeyboardCursor && this.dragState) {
      const tailX = puck.x - this.dragState.pullX;
      const tailY = puck.y - this.dragState.pullY;
      g.lineStyle(4, 0xffffff, 0.75);
      g.lineBetween(puck.x, puck.y, tailX, tailY);
      g.fillStyle(color, 0.95);
      g.fillCircle(tailX, tailY, 7);
      g.lineStyle(2, 0x1e293b, 1);
      g.strokeCircle(tailX, tailY, 7);
    }
  }

  _syncSprites(dt = 0) {
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      b.sprite.setPosition(b.x, b.y);
      if (b.isBall && dt > 0) {
        const speed = Math.hypot(b.vx, b.vy);
        b.sprite.rotation += (speed * dt) / (b.radius * 1.2);
      }
      if (b.glowSprite) {
        b.glowSprite.setPosition(b.x, b.y);
      }
    }
  }
}
