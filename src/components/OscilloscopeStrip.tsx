import { useEffect, useRef } from 'react';
import type { WaveformType } from '../data/frequencies';

interface OscilloscopeStripProps {
  frequencyHz: number;
  isPlaying: boolean;
  waveform: WaveformType;
  harmonicMix: number;
  getWaveformSamples: (out: Float32Array) => { rms: number; peak: number; isPlaying: boolean };
}

export function OscilloscopeStrip({
  frequencyHz,
  isPlaying,
  waveform,
  harmonicMix,
  getWaveformSamples,
}: OscilloscopeStripProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ frequencyHz, isPlaying, waveform, harmonicMix, getWaveformSamples });
  propsRef.current = { frequencyHz, isPlaying, waveform, harmonicMix, getWaveformSamples };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const samples = new Float32Array(256);
    let animId = 0;
    let phase = 0;

    const draw = () => {
      const { frequencyHz: freq, isPlaying: playing, waveform: wf, harmonicMix: harm, getWaveformSamples: readAudio } =
        propsRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || 320;
      const height = canvas.clientHeight || 52;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();

      const telemetry = readAudio(samples);
      const hasLiveSignal = playing && telemetry.isPlaying && telemetry.peak > 0.002;

      ctx.beginPath();
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = playing ? '#06B6D4' : '#64748B';

      const cyclesOnScreen = 1.6 + (freq / 1200) * 4.4;
      phase += playing ? 0.065 : 0.015;

      // Trigger zero-crossing alignment when live audio is present
      let startOffset = 0;
      if (hasLiveSignal) {
        for (let i = 1; i < samples.length / 2; i++) {
          if (samples[i - 1] < 0 && samples[i] >= 0) {
            startOffset = i;
            break;
          }
        }
      }

      const midY = height * 0.5;
      const ampScale = height * (playing ? 0.42 : 0.28);

      for (let x = 0; x <= width; x += 2) {
        const t = x / width;
        let yNorm = 0;

        if (hasLiveSignal) {
          const sampleIdx = Math.min(samples.length - 1, startOffset + Math.floor(t * (samples.length * 0.5)));
          yNorm = samples[sampleIdx] * 1.6;
        } else {
          const theta = t * cyclesOnScreen * Math.PI * 2 + phase;
          if (wf === 'sine') {
            yNorm = Math.sin(theta);
          } else if (wf === 'triangle') {
            yNorm = (2 / Math.PI) * Math.asin(Math.sin(theta));
          } else {
            // Soft filtered saw preview
            yNorm =
              0.62 * Math.sin(theta) +
              0.31 * Math.sin(theta * 2) +
              0.16 * Math.sin(theta * 3) +
              0.08 * Math.sin(theta * 4);
          }
          yNorm += harm * (0.28 * Math.sin(theta * 2) + 0.14 * Math.sin(theta * 3));
        }

        const clamped = Math.max(-1, Math.min(1, yNorm));
        const y = midY - clamped * ampScale;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.stroke();
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative h-13 w-full overflow-hidden border border-slate-800/90 bg-[#07090E]">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute right-2 top-1.5 font-mono text-[10px] tabular-nums text-slate-500">
        {isPlaying ? 'Live Output' : 'Wave Preview'}
      </div>
    </div>
  );
}
