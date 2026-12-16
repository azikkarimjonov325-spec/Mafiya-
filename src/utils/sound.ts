class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    freqEnd?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardSlide() {
    this.tone(420, 0.09, 'triangle', 0.1, 0, 210);
    this.tone(680, 0.06, 'sine', 0.06, 0.02, 520);
  }

  playCardDraw() {
    this.tone(280, 0.08, 'sine', 0.08, 0, 440);
  }

  playUnoShout() {
    this.tone(523.25, 0.14, 'triangle', 0.14, 0);
    this.tone(659.25, 0.14, 'triangle', 0.14, 0.08);
    this.tone(783.99, 0.24, 'triangle', 0.16, 0.16);
  }

  playPenalty() {
    this.tone(240, 0.16, 'sawtooth', 0.08, 0, 140);
    this.tone(170, 0.22, 'sawtooth', 0.08, 0.12, 95);
  }

  playTurnChime() {
    this.tone(587.33, 0.14, 'sine', 0.09, 0);
    this.tone(880, 0.18, 'sine', 0.08, 0.09);
  }

  playTimerTick() {
    this.tone(920, 0.04, 'square', 0.03, 0);
  }

  playNightBell() {
    this.tone(220, 0.55, 'sine', 0.12, 0, 196);
    this.tone(330, 0.45, 'triangle', 0.05, 0.05, 293.66);
  }

  playDayChime() {
    this.tone(440, 0.16, 'sine', 0.09, 0);
    this.tone(554.37, 0.18, 'sine', 0.09, 0.1);
    this.tone(659.25, 0.28, 'sine', 0.1, 0.2);
  }

  playElimination() {
    this.tone(130, 0.35, 'triangle', 0.15, 0, 58);
  }

  playWinFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.26, 'triangle', 0.12, idx * 0.1);
    });
  }

  playClick() {
    this.tone(540, 0.045, 'sine', 0.05, 0, 420);
  }
}

export const soundFX = new SoundEngine();
