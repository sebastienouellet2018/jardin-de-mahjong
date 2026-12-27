// Procedural Web Audio API sound synthesizer hardened for iOS Safari & iPadOS PWAs.
// Handles iOS-specific 'interrupted' AudioContext state when switching apps and returning.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this._needsRecovery = false;

    if (typeof window !== 'undefined') {
      const recover = () => this.unlock();
      window.addEventListener('touchstart', recover, { capture: true, passive: true });
      window.addEventListener('mousedown', recover, { capture: true, passive: true });
      window.addEventListener('pageshow', () => {
        this._needsRecovery = true;
        this.unlock();
      });
      window.addEventListener('focus', () => {
        if (this.ctx && this.ctx.state !== 'running') {
          this.unlock();
        }
      });
    }
  }

  onVisibilityChange(hidden) {
    if (hidden) {
      this._needsRecovery = true;
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      this._needsRecovery = true;
      this.unlock();
    }
  }

  _createContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    ctx.onstatechange = () => {
      if (ctx.state === 'interrupted') {
        this._needsRecovery = true;
      }
    };
    return ctx;
  }

  _primeIosOutput(ctx) {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if context is not yet ready
    }
  }

  unlock() {
    if (!this.enabled) return;

    // On iOS Safari, an AudioContext returning from another app can get stuck in 'interrupted'
    // or 'closed' state. Recreating it inside a user gesture reliably restores sound.
    if (this.ctx && (this.ctx.state === 'closed' || (this._needsRecovery && this.ctx.state === 'interrupted'))) {
      const old = this.ctx;
      this.ctx = null;
      old.close().catch(() => {});
    }

    if (!this.ctx) {
      this.ctx = this._createContext();
    }
    if (!this.ctx) return;

    if (this.ctx.state !== 'running') {
      const ctx = this.ctx;
      ctx.resume().then(() => {
        if (this.ctx === ctx && ctx.state === 'running') {
          this._needsRecovery = false;
          this._primeIosOutput(ctx);
        }
      }).catch(() => {
        // Fallback: replace wedged AudioContext on next gesture
        if (this.ctx === ctx) {
          this.ctx = null;
          ctx.close().catch(() => {});
        }
      });
    } else if (this._needsRecovery) {
      this._needsRecovery = false;
      this._primeIosOutput(this.ctx);
    }
  }

  play(name) {
    if (!this.enabled) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    if (ctx.state === 'running') {
      this._schedule(ctx, name);
      return;
    }

    // Wait for iOS resume() promise so the first tap after returning from another app is heard
    ctx.resume().then(() => {
      if (this.enabled && this.ctx === ctx && ctx.state === 'running') {
        this._needsRecovery = false;
        this._schedule(ctx, name);
      }
    }).catch(() => {
      // Last-resort rebuild if iOS wedged the old context after backgrounding
      if (this.ctx === ctx) {
        const fresh = this._createContext();
        this.ctx = fresh;
        ctx.close().catch(() => {});
        if (fresh) {
          fresh.resume().then(() => {
            if (this.enabled && fresh.state === 'running') this._schedule(fresh, name);
          }).catch(() => {});
        }
      }
    });
  }

  _schedule(ctx, name) {
    const now = ctx.currentTime;

    switch (name) {
      case 'select':
        this._ivoryClick(ctx, now, 1850, 3400, 0.065, 0.22);
        break;
      case 'deselect':
        this._ivoryClick(ctx, now, 1300, 2400, 0.055, 0.16);
        break;
      case 'blocked':
        this._thud(ctx, now, 180, 0.10, 0.22);
        break;
      case 'match':
        this._ivoryClick(ctx, now, 1920, 3650, 0.06, 0.22);
        this._ivoryClick(ctx, now + 0.044, 2250, 4100, 0.06, 0.25);
        this._tone(ctx, now + 0.065, 783.99, 0.26, 0.12);
        this._tone(ctx, now + 0.065, 1174.66, 0.26, 0.09);
        break;
      case 'undo':
        this._ivoryClick(ctx, now, 1450, 2500, 0.05, 0.17);
        this._ivoryClick(ctx, now + 0.055, 1120, 2100, 0.055, 0.19);
        break;
      case 'hint':
        for (const f of [587.33, 880, 1174.66]) this._tone(ctx, now, f, 0.36, 0.11);
        break;
      case 'shuffle':
        for (let i = 0; i < 7; i++) {
          this._ivoryClick(ctx, now + i * 0.046, 1520 + (i % 4) * 240, 2900 + i * 160, 0.05, 0.15);
        }
        break;
      case 'victory': {
        const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        notes.forEach((f, idx) => this._tone(ctx, now + idx * 0.085, f, 0.45, 0.14));
        break;
      }
      case 'timeup': {
        const bells = [659.25, 783.99, 1046.5];
        bells.forEach((f, idx) => {
          this._tone(ctx, now + idx * 0.22, f, 0.55, 0.18);
          this._tone(ctx, now + idx * 0.22, f * 2, 0.35, 0.07);
        });
        break;
      }
      default:
        break;
    }
  }

  _ivoryClick(ctx, start, f1, f2, dur, gainVal) {
    for (const [freq, weight] of [[f1, 0.65], [f2, 0.35]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gainVal * weight, start + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    }
  }

  _thud(ctx, start, freq, dur, gainVal) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.58, start + dur);
    g.gain.setValueAtTime(gainVal, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  _tone(ctx, start, freq, dur, gainVal) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainVal, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}
