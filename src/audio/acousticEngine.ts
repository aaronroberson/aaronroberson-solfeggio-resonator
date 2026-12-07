import type { WaveformType } from '../data/frequencies';

export interface AudioTelemetry {
  rms: number;
  peak: number;
  isPlaying: boolean;
}

export class AcousticEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;

  private mainOscLeft: OscillatorNode | null = null;
  private mainOscRight: OscillatorNode | null = null;
  private harmonic2Osc: OscillatorNode | null = null;
  private harmonic3Osc: OscillatorNode | null = null;

  private leftPanner: StereoPannerNode | null = null;
  private rightPanner: StereoPannerNode | null = null;
  private harmonic2Gain: GainNode | null = null;
  private harmonic3Gain: GainNode | null = null;

  private timeDomainBuf = new Uint8Array(512);
  private _isPlaying = false;
  private _frequency = 528;
  private _volume = 0.35;
  private _waveform: WaveformType = 'sine';
  private _harmonicMix = 0.22;
  private _binauralDetuneHz = 0;

  public get isPlaying(): boolean {
    return this._isPlaying;
  }

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3600;
    filter.Q.value = 0.7;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.82;
    this.timeDomainBuf = new Uint8Array(analyser.fftSize);

    filter.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Dual stereo fundamental oscillators (supports pure mono when detune = 0, or gentle binaural beat)
    const leftPanner = ctx.createStereoPanner();
    leftPanner.pan.value = -0.35;
    const rightPanner = ctx.createStereoPanner();
    rightPanner.pan.value = 0.35;

    const leftGain = ctx.createGain();
    leftGain.gain.value = 0.5;
    const rightGain = ctx.createGain();
    rightGain.gain.value = 0.5;

    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();

    // Harmonic overtone stack (2nd and 3rd integer partials)
    const h2Gain = ctx.createGain();
    const h3Gain = ctx.createGain();
    const h2Osc = ctx.createOscillator();
    const h3Osc = ctx.createOscillator();

    h2Osc.type = 'sine';
    h3Osc.type = 'sine';

    oscL.connect(leftGain);
    leftGain.connect(leftPanner);
    leftPanner.connect(filter);

    oscR.connect(rightGain);
    rightGain.connect(rightPanner);
    rightPanner.connect(filter);

    h2Osc.connect(h2Gain);
    h2Gain.connect(filter);

    h3Osc.connect(h3Gain);
    h3Gain.connect(filter);

    oscL.start();
    oscR.start();
    h2Osc.start();
    h3Osc.start();

    this.masterGain = masterGain;
    this.filterNode = filter;
    this.analyser = analyser;
    this.mainOscLeft = oscL;
    this.mainOscRight = oscR;
    this.harmonic2Osc = h2Osc;
    this.harmonic3Osc = h3Osc;
    this.leftPanner = leftPanner;
    this.rightPanner = rightPanner;
    this.harmonic2Gain = h2Gain;
    this.harmonic3Gain = h3Gain;

    this.applyWaveform(this._waveform);
    this.applyFrequency(this._frequency, true);
    this.applyHarmonics(this._harmonicMix, true);

    return ctx;
  }

  private mapOscType(waveform: WaveformType): OscillatorType {
    if (waveform === 'sine') return 'sine';
    if (waveform === 'triangle') return 'triangle';
    return 'sawtooth';
  }

  private applyWaveform(waveform: WaveformType) {
    this._waveform = waveform;
    const type = this.mapOscType(waveform);
    if (this.mainOscLeft) this.mainOscLeft.type = type;
    if (this.mainOscRight) this.mainOscRight.type = type;
    if (this.filterNode && this.ctx) {
      const cutoff = waveform === 'soft-saw' ? Math.min(2800, this._frequency * 4.5) : 5200;
      this.filterNode.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.04);
    }
  }

  private applyFrequency(freqHz: number, immediate = false) {
    this._frequency = freqHz;
    if (!this.ctx || !this.mainOscLeft || !this.mainOscRight || !this.harmonic2Osc || !this.harmonic3Osc) {
      return;
    }

    const now = this.ctx.currentTime;
    const halfDetune = this._binauralDetuneHz * 0.5;
    const leftFreq = Math.max(20, freqHz - halfDetune);
    const rightFreq = Math.max(20, freqHz + halfDetune);

    if (this.leftPanner && this.rightPanner) {
      const panSpread = this._binauralDetuneHz > 0.05 ? 0.65 : 0;
      this.leftPanner.pan.setTargetAtTime(-panSpread, now, 0.03);
      this.rightPanner.pan.setTargetAtTime(panSpread, now, 0.03);
    }

    if (immediate) {
      this.mainOscLeft.frequency.setValueAtTime(leftFreq, now);
      this.mainOscRight.frequency.setValueAtTime(rightFreq, now);
      this.harmonic2Osc.frequency.setValueAtTime(freqHz * 2, now);
      this.harmonic3Osc.frequency.setValueAtTime(freqHz * 3, now);
    } else {
      this.mainOscLeft.frequency.setTargetAtTime(leftFreq, now, 0.025);
      this.mainOscRight.frequency.setTargetAtTime(rightFreq, now, 0.025);
      this.harmonic2Osc.frequency.setTargetAtTime(freqHz * 2, now, 0.025);
      this.harmonic3Osc.frequency.setTargetAtTime(freqHz * 3, now, 0.025);
    }

    if (this.filterNode && this._waveform === 'soft-saw') {
      this.filterNode.frequency.setTargetAtTime(Math.min(2800, freqHz * 4.5), now, 0.04);
    }
  }

  private applyHarmonics(mix: number, immediate = false) {
    this._harmonicMix = mix;
    if (!this.ctx || !this.harmonic2Gain || !this.harmonic3Gain) return;
    const now = this.ctx.currentTime;
    const g2 = mix * 0.24;
    const g3 = mix * 0.11;
    if (immediate) {
      this.harmonic2Gain.gain.setValueAtTime(g2, now);
      this.harmonic3Gain.gain.setValueAtTime(g3, now);
    } else {
      this.harmonic2Gain.gain.setTargetAtTime(g2, now, 0.04);
      this.harmonic3Gain.gain.setTargetAtTime(g3, now, 0.04);
    }
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this._isPlaying = true;
    if (this.masterGain) {
      const now = ctx.currentTime;
      const targetGain = Math.max(0, Math.min(0.65, this._volume * 0.55));
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(targetGain, now, 0.045);
    }
  }

  public pause(): void {
    this._isPlaying = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.055);
    }
  }

  public setFrequency(freqHz: number): void {
    this.applyFrequency(freqHz, false);
  }

  public setVolume(volume: number): void {
    this._volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && this._isPlaying) {
      const targetGain = Math.max(0, Math.min(0.65, this._volume * 0.55));
      this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.03);
    }
  }

  public setWaveform(waveform: WaveformType): void {
    this.applyWaveform(waveform);
  }

  public setHarmonicMix(mix: number): void {
    this.applyHarmonics(Math.max(0, Math.min(1, mix)), false);
  }

  public setBinauralDetune(detuneHz: number): void {
    this._binauralDetuneHz = Math.max(0, Math.min(12, detuneHz));
    this.applyFrequency(this._frequency, false);
  }

  public getWaveformSamples(outBuffer: Float32Array): AudioTelemetry {
    if (!this.analyser || !this._isPlaying) {
      outBuffer.fill(0);
      return { rms: 0, peak: 0, isPlaying: false };
    }

    this.analyser.getByteTimeDomainData(this.timeDomainBuf);
    let sumSq = 0;
    let peak = 0;
    const len = Math.min(outBuffer.length, this.timeDomainBuf.length);
    for (let i = 0; i < len; i++) {
      const normalized = (this.timeDomainBuf[i] - 128) / 128;
      outBuffer[i] = normalized;
      sumSq += normalized * normalized;
      const absVal = Math.abs(normalized);
      if (absVal > peak) peak = absVal;
    }

    return {
      rms: Math.sqrt(sumSq / Math.max(1, len)),
      peak,
      isPlaying: true,
    };
  }

  public dispose(): void {
    if (this.ctx) {
      try {
        this.mainOscLeft?.stop();
        this.mainOscRight?.stop();
        this.harmonic2Osc?.stop();
        this.harmonic3Osc?.stop();
        void this.ctx.close();
      } catch {
        // Ignore already-closed audio context errors
      }
      this.ctx = null;
    }
  }
}
