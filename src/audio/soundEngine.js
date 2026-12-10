// Lightweight Web Audio API cartoon toy sound effects (zero external assets for KaiOS)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', gainPeak = 0.14, delay = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playFlick(powerRatio = 0.7) {
    const base = 240 + powerRatio * 140;
    this._tone(base, base * 1.65, 0.09, 'triangle', 0.14);
  }

  playClack(intensity = 0.6) {
    const gain = Math.min(0.22, 0.04 + intensity * 0.16);
    const pitch = 380 + intensity * 260;
    this._tone(pitch, 120, 0.055, 'triangle', gain);
  }

  playWallBounce(intensity = 0.5) {
    const gain = Math.min(0.16, 0.03 + intensity * 0.12);
    this._tone(190, 85, 0.06, 'sine', gain);
  }

  playPostClang() {
    this._tone(780, 620, 0.14, 'square', 0.08);
  }

  playSelect() {
    this._tone(520, 660, 0.045, 'sine', 0.07);
  }

  playWhistle() {
    this._tone(2350, 2500, 0.14, 'sine', 0.07, 0);
    this._tone(2450, 2280, 0.22, 'sine', 0.07, 0.16);
  }

  playGoal() {
    this.playWhistle();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone(n, n, 0.16, 'triangle', 0.12, 0.18 + idx * 0.09);
    });
  }

  playTick() {
    this._tone(880, 740, 0.04, 'sine', 0.05);
  }

  playTimeout() {
    this._tone(220, 140, 0.24, 'sawtooth', 0.08);
  }

  playWin() {
    const fanfare = [523.25, 659.25, 783.99, 659.25, 1046.5];
    fanfare.forEach((n, i) => {
      this._tone(n, n, i === 4 ? 0.35 : 0.14, 'triangle', 0.13, i * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine();
