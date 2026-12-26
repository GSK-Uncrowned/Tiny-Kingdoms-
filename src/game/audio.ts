import { GameEventType } from './types';

class ToyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed = new Map<GameEventType, number>();

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(event: GameEventType) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    const minInterval = event === 'arrow' || event === 'sword' || event === 'pop' ? 95 : 55;
    const prev = this.lastPlayed.get(event) ?? 0;
    if (nowMs - prev < minInterval) return;
    this.lastPlayed.set(event, nowMs);

    const t = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    switch (event) {
      case 'place':
        this.playClack(t, 420 * jitter, 0.12);
        this.playClack(t + 0.04, 620 * jitter, 0.07);
        break;
      case 'refund':
        this.playTone(t, 520, 780, 0.11, 'triangle', 0.08);
        break;
      case 'gate_open':
        this.playTone(t, 160, 260, 0.18, 'sawtooth', 0.055);
        this.playClack(t + 0.15, 290, 0.08);
        break;
      case 'gate_close':
        this.playTone(t, 250, 115, 0.18, 'sawtooth', 0.06);
        this.playClack(t + 0.14, 150, 0.14);
        break;
      case 'cannon':
        this.playNoiseBurst(t, 0.18, 220, 0.16);
        this.playTone(t, 145 * jitter, 42, 0.22, 'sine', 0.22);
        break;
      case 'catapult':
        this.playTone(t, 210 * jitter, 420 * jitter, 0.14, 'triangle', 0.09);
        this.playNoiseBurst(t + 0.03, 0.08, 480, 0.05);
        break;
      case 'arrow':
        this.playTone(t, 640 * jitter, 320 * jitter, 0.065, 'triangle', 0.035);
        break;
      case 'bolt':
        this.playTone(t, 520 * jitter, 200 * jitter, 0.085, 'sawtooth', 0.045);
        break;
      case 'orb':
        this.playTone(t, 380 * jitter, 760 * jitter, 0.12, 'sine', 0.05);
        break;
      case 'sword':
        this.playTone(t, 1150 * jitter, 720 * jitter, 0.055, 'square', 0.022);
        break;
      case 'explosion':
        this.playNoiseBurst(t, 0.28, 180, 0.18);
        this.playTone(t, 115 * jitter, 32, 0.3, 'sine', 0.24);
        break;
      case 'coin':
        this.playTone(t, 880 * jitter, 1320 * jitter, 0.09, 'sine', 0.06);
        this.playTone(t + 0.055, 1320 * jitter, 1760 * jitter, 0.12, 'sine', 0.055);
        break;
      case 'crumble':
        this.playNoiseBurst(t, 0.22, 320, 0.12);
        this.playClack(t, 240 * jitter, 0.12);
        this.playClack(t + 0.06, 170 * jitter, 0.09);
        break;
      case 'crown':
        this.playTone(t, 523.25, 523.25, 0.11, 'triangle', 0.08);
        this.playTone(t + 0.1, 659.25, 659.25, 0.11, 'triangle', 0.08);
        this.playTone(t + 0.2, 783.99, 1046.5, 0.24, 'triangle', 0.09);
        break;
      case 'curtain_drop':
        this.playTone(t, 392, 523.25, 0.14, 'triangle', 0.1);
        this.playTone(t + 0.13, 523.25, 659.25, 0.14, 'triangle', 0.1);
        this.playTone(t + 0.26, 659.25, 783.99, 0.28, 'triangle', 0.11);
        break;
      case 'eliminate':
        this.playNoiseBurst(t, 0.35, 140, 0.18);
        this.playTone(t, 280, 95, 0.42, 'sawtooth', 0.09);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.playTone(t + idx * 0.12, freq, freq, 0.28, 'triangle', 0.11);
        });
        break;
      case 'defeat':
        [392, 349.23, 311.13, 261.63].forEach((freq, idx) => {
          this.playTone(t + idx * 0.16, freq, freq * 0.96, 0.32, 'triangle', 0.09);
        });
        break;
      case 'pop':
        this.playTone(t, 320 * jitter, 680 * jitter, 0.055, 'sine', 0.04);
        break;
      case 'upgrade':
        this.playTone(t, 523.25, 659.25, 0.09, 'triangle', 0.09);
        this.playTone(t + 0.08, 659.25, 783.99, 0.1, 'triangle', 0.095);
        this.playTone(t + 0.16, 783.99, 1046.5, 0.22, 'triangle', 0.11);
        break;
      case 'boss_drop':
        this.playNoiseBurst(t, 0.42, 160, 0.25);
        this.playTone(t, 120, 34, 0.42, 'sine', 0.28);
        this.playTone(t + 0.08, 196, 261.63, 0.3, 'sawtooth', 0.055);
        break;
      case 'sudden_death':
        this.playTone(t, 196, 196, 0.22, 'sawtooth', 0.075);
        this.playTone(t + 0.22, 246.94, 246.94, 0.22, 'sawtooth', 0.08);
        this.playTone(t + 0.44, 293.66, 392, 0.5, 'sawtooth', 0.095);
        break;
      case 'golden_strike':
        this.playNoiseBurst(t, 0.38, 260, 0.24);
        this.playTone(t, 920, 62, 0.44, 'sawtooth', 0.12);
        this.playTone(t, 140, 30, 0.45, 'sine', 0.25);
        break;
    }
  }

  private playClack(startTime: number, freq: number, vol: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.38, startTime + 0.055);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.065);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.07);
  }

  private playTone(
    startTime: number,
    fromFreq: number,
    toFreq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
  ) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), startTime + duration);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private playNoiseBurst(startTime: number, duration: number, filterFreq: number, vol: number) {
    if (!this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}

export const toyAudio = new ToyAudioEngine();
