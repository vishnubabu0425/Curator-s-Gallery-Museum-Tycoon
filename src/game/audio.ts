// Zero-asset procedural Web Audio synthesizer for Curator's Gallery

class MuseumAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientTimer: number | null = null;
  private chordIndex = 0;

  // Warm D major / F# minor museum chamber progression (Hz)
  private readonly chords = [
    [293.66, 369.99, 440.0, 587.33], // Dmaj
    [246.94, 293.66, 369.99, 493.88], // Bm
    [196.0, 246.94, 293.66, 392.0], // Gmaj
    [220.0, 277.18, 329.63, 440.0], // Amaj
  ];

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.startAmbient();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) this.unlock();
    return this.muted;
  }

  public startAmbient(): void {
    if (this.ambientTimer !== null || typeof window === 'undefined') return;
    this.ambientTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const chord = this.chords[this.chordIndex % this.chords.length];
      this.chordIndex++;
      // Soft plucked harp arpeggio
      chord.forEach((freq, i) => {
        this.playTone(freq, 2.6, 0.018, 'triangle', i * 0.42);
      });
    }, 3400);
  }

  public stopAmbient(): void {
    if (this.ambientTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0,
    endFreq?: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  public playPlace(hasSynergy: boolean): void {
    this.playTone(170, 0.14, 0.08, 'sine', 0, 95);
    this.playTone(523.25, 0.25, 0.055, 'triangle', 0.04);
    if (hasSynergy) {
      this.playTone(659.25, 0.3, 0.055, 'triangle', 0.11);
      this.playTone(783.99, 0.42, 0.06, 'sine', 0.19);
    }
  }

  public playSell(): void {
    this.playTone(660, 0.12, 0.045, 'triangle', 0);
    this.playTone(880, 0.22, 0.045, 'sine', 0.08);
  }

  public playRotate(): void {
    this.playTone(460, 0.07, 0.035, 'triangle', 0, 560);
  }

  public playError(): void {
    this.playTone(190, 0.18, 0.06, 'sawtooth', 0, 140);
  }

  public playCoin(): void {
    this.playTone(880, 0.12, 0.035, 'sine', 0);
    this.playTone(1174.66, 0.2, 0.032, 'sine', 0.065);
  }

  public playShutter(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  public playRest(): void {
    this.playTone(392, 0.4, 0.025, 'sine', 0);
    this.playTone(493.88, 0.5, 0.022, 'sine', 0.1);
  }

  public playStep(): void {
    this.playTone(125 + Math.random() * 20, 0.045, 0.015, 'triangle', 0, 80);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.6, 0.06, 'triangle', i * 0.12);
    });
  }

  public playGameOver(): void {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, 0.5, 0.055, 'triangle', i * 0.16);
    });
  }
}

export const museumAudio = new MuseumAudio();
