/**
 * Optional contextual sound, synthesised with the Web Audio API (no audio
 * files). Muted by default; the AudioContext is only created after the
 * visitor enables sound, which also satisfies browser autoplay policies.
 */
export type SoundName = 'door' | 'switch' | 'chime' | 'whoosh' | 'mechanism' | 'water';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private engineHum: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  enabled = false;

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private noiseBuffer(ctx: AudioContext, seconds: number, brown = false): AudioBuffer {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else data[i] = white;
    }
    return buffer;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopAmbient();
      this.setEngine(0);
      void this.ctx?.suspend();
    } else this.ensure();
  }

  play(name: SoundName): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.connect(this.master);
    if (name === 'switch' || name === 'chime') {
      const osc = ctx.createOscillator();
      osc.type = name === 'chime' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(name === 'chime' ? 880 : 1400, now);
      if (name === 'chime') osc.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(name === 'chime' ? 0.25 : 0.18, now + 0.01);
      out.gain.exponentialRampToValueAtTime(0.0001, now + (name === 'chime' ? 0.6 : 0.08));
      osc.connect(out);
      osc.start(now);
      osc.stop(now + 0.7);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 1.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const duration = name === 'door' ? 0.55 : name === 'mechanism' ? 1.1 : 0.4;
    filter.frequency.setValueAtTime(name === 'whoosh' ? 600 : name === 'mechanism' ? 220 : 900, now);
    filter.frequency.exponentialRampToValueAtTime(name === 'whoosh' ? 2400 : 300, now + duration);
    filter.Q.value = name === 'mechanism' ? 4 : 0.8;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(name === 'mechanism' ? 0.2 : 0.35, now + 0.04);
    out.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter).connect(out);
    src.start(now);
    src.stop(now + duration + 0.05);
  }

  /** Gentle sea ambience (filtered brown noise with slow swells). */
  startAmbient(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.ambient) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(ctx, 6, true);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0.12;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.ambient = { source, gain };
  }

  stopAmbient(): void {
    if (!this.ambient) return;
    try {
      this.ambient.source.stop();
    } catch {
      /* already stopped */
    }
    this.ambient = null;
  }

  /** Engine hum for the sailing experience; level 0 stops it. */
  setEngine(level: number): void {
    const ctx = level > 0 ? this.ensure() : this.ctx;
    if (!ctx || !this.master) return;
    if (!this.engineHum && level > 0) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter).connect(gain).connect(this.master);
      osc.start();
      this.engineHum = { osc, gain, filter };
    }
    if (this.engineHum) {
      const t = ctx.currentTime;
      this.engineHum.osc.frequency.setTargetAtTime(38 + level * 52, t, 0.4);
      this.engineHum.filter.frequency.setTargetAtTime(140 + level * 260, t, 0.4);
      this.engineHum.gain.gain.setTargetAtTime(level > 0 ? 0.05 + level * 0.06 : 0, t, 0.3);
    }
  }
}

export const sound = new SoundEngine();
