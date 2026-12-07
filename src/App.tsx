import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AcousticEngine } from './audio/acousticEngine';
import { CymaticCanvas, type CymaticCanvasHandle } from './components/CymaticCanvas';
import { OscilloscopeStrip } from './components/OscilloscopeStrip';
import { PhysicsDrawer } from './components/PhysicsDrawer';
import {
  computeEigenState,
  findExactOrNearestPreset,
  getMusicalPitchInfo,
  MAX_SWEEP_HZ,
  MIN_SWEEP_HZ,
  SOLFEGGIO_PRESETS,
  type CameraPreset,
  type PlateShape,
  type RenderMode,
  type WaveformType,
} from './data/frequencies';

type CategoryFilter = 'all' | 'classic' | 'extended';
type SweepDirection = 'up' | 'down' | 'bounce';

export default function App() {
  const [frequencyHz, setFrequencyHz] = useState<number>(528);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.42);
  const [waveform, setWaveform] = useState<WaveformType>('sine');
  const [harmonicMix, setHarmonicMix] = useState<number>(0.24);
  const [binauralDetuneHz, setBinauralDetuneHz] = useState<number>(0);

  const [renderMode, setRenderMode] = useState<RenderMode>('dual');
  const [plateShape, setPlateShape] = useState<PlateShape>('square');
  const [damping, setDamping] = useState<number>(0.62);
  const [excitationGain, setExcitationGain] = useState<number>(1.0);
  const [patternHeight, setPatternHeight] = useState<number>(1.0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('top');

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [isSweeping, setIsSweeping] = useState<boolean>(false);
  const [sweepDirection, setSweepDirection] = useState<SweepDirection>('up');
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [physicsModalOpen, setPhysicsModalOpen] = useState<boolean>(false);
  const [scatterSignal, setScatterSignal] = useState<number>(0);

  const [editingFreq, setEditingFreq] = useState<boolean>(false);
  const [freqInputVal, setFreqInputVal] = useState<string>('528');
  const [snapshotStatus, setSnapshotStatus] = useState<string | null>(null);

  const engineRef = useRef<AcousticEngine | null>(null);
  const canvasRef = useRef<CymaticCanvasHandle | null>(null);
  const rmsScratchRef = useRef(new Float32Array(256));
  const latestRmsRef = useRef<number>(0);
  const bounceDirRef = useRef<1 | -1>(1);

  const controlsSectionRef = useRef<HTMLElement | null>(null);
  const scaleSectionRef = useRef<HTMLElement | null>(null);

  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new AcousticEngine();
    }
    return engineRef.current;
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  // Sync audio parameters to Web Audio engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setFrequency(frequencyHz);
  }, [frequencyHz]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setWaveform(waveform);
  }, [waveform]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setHarmonicMix(harmonicMix);
  }, [harmonicMix]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBinauralDetune(binauralDetuneHz);
  }, [binauralDetuneHz]);

  // Continuous frequency sweep animation when enabled
  useEffect(() => {
    if (!isSweeping) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setFrequencyHz((prev) => {
        const delta = 28 * dt;
        let next = prev;

        if (sweepDirection === 'up') {
          next = prev + delta;
          if (next > MAX_SWEEP_HZ) next = MIN_SWEEP_HZ;
        } else if (sweepDirection === 'down') {
          next = prev - delta;
          if (next < MIN_SWEEP_HZ) next = MAX_SWEEP_HZ;
        } else {
          next = prev + bounceDirRef.current * delta;
          if (next >= MAX_SWEEP_HZ) {
            next = MAX_SWEEP_HZ;
            bounceDirRef.current = -1;
          } else if (next <= MIN_SWEEP_HZ) {
            next = MIN_SWEEP_HZ;
            bounceDirRef.current = 1;
          }
        }
        return Number(next.toFixed(2));
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isSweeping, sweepDirection]);

  const togglePlay = useCallback(async () => {
    const engine = getEngine();
    engine.setFrequency(frequencyHz);
    engine.setVolume(volume);
    engine.setWaveform(waveform);
    engine.setHarmonicMix(harmonicMix);
    engine.setBinauralDetune(binauralDetuneHz);

    if (engine.isPlaying) {
      engine.pause();
      setIsPlaying(false);
    } else {
      await engine.play();
      setIsPlaying(true);
    }
  }, [binauralDetuneHz, frequencyHz, getEngine, harmonicMix, volume, waveform]);

  const selectTone = useCallback(
    async (freqHz: number, startPlayback = true) => {
      setIsSweeping(false);
      setFrequencyHz(freqHz);
      setFreqInputVal(String(freqHz));
      const engine = getEngine();
      engine.setFrequency(freqHz);
      if (startPlayback && !engine.isPlaying) {
        engine.setVolume(volume);
        engine.setWaveform(waveform);
        engine.setHarmonicMix(harmonicMix);
        engine.setBinauralDetune(binauralDetuneHz);
        await engine.play();
        setIsPlaying(true);
      }
    },
    [binauralDetuneHz, getEngine, harmonicMix, volume, waveform]
  );

  const stepFrequencyPreset = useCallback(
    (delta: number) => {
      const sorted = [...SOLFEGGIO_PRESETS].sort((a, b) => a.frequencyHz - b.frequencyHz);
      let currentIdx = sorted.findIndex((p) => Math.abs(p.frequencyHz - frequencyHz) < 0.8);
      if (currentIdx === -1) {
        currentIdx = sorted.findIndex((p) => p.frequencyHz > frequencyHz);
        if (currentIdx === -1) currentIdx = sorted.length - 1;
      } else {
        currentIdx = Math.max(0, Math.min(sorted.length - 1, currentIdx + delta));
      }
      void selectTone(sorted[currentIdx].frequencyHz, isPlaying);
    },
    [frequencyHz, isPlaying, selectTone]
  );

  // Keyboard shortcuts: Space (play/pause), Left/Right (step presets), H (Zen Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepFrequencyPreset(1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepFrequencyPreset(-1);
      } else if (e.key === 'h' || e.key === 'H') {
        setZenMode((z) => !z);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepFrequencyPreset, togglePlay]);

  const getAudioRms = useCallback(() => latestRmsRef.current, []);

  const getWaveformSamples = useCallback((out: Float32Array) => {
    const engine = engineRef.current;
    if (!engine) {
      out.fill(0);
      latestRmsRef.current = 0;
      return { rms: 0, peak: 0, isPlaying: false };
    }
    const telemetry = engine.getWaveformSamples(out);
    latestRmsRef.current = telemetry.rms;
    return telemetry;
  }, []);

  // Poll RMS lightly even when oscilloscope is hidden in Zen Mode
  useEffect(() => {
    if (!zenMode || !isPlaying) return;
    let rafId = 0;
    const poll = () => {
      if (engineRef.current) {
        const t = engineRef.current.getWaveformSamples(rmsScratchRef.current);
        latestRmsRef.current = t.rms;
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, zenMode]);

  const handleCaptureSnapshot = () => {
    const dataUrl = canvasRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `phonocosm-${frequencyHz.toFixed(1)}hz-${plateShape}.png`;
    link.click();
    setSnapshotStatus(`Saved ${frequencyHz.toFixed(1)} Hz plate`);
    window.setTimeout(() => setSnapshotStatus(null), 2600);
  };

  const commitManualFrequency = () => {
    setEditingFreq(false);
    const parsed = parseFloat(freqInputVal);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(MIN_SWEEP_HZ, Math.min(MAX_SWEEP_HZ, Number(parsed.toFixed(1))));
      setIsSweeping(false);
      setFrequencyHz(clamped);
      setFreqInputVal(String(clamped));
    } else {
      setFreqInputVal(String(frequencyHz));
    }
  };

  const pitchInfo = useMemo(() => getMusicalPitchInfo(frequencyHz), [frequencyHz]);
  const eigenState = useMemo(() => computeEigenState(frequencyHz), [frequencyHz]);
  const presetMatch = useMemo(() => findExactOrNearestPreset(frequencyHz), [frequencyHz]);

  const filteredPresets = useMemo(() => {
    if (categoryFilter === 'all') return SOLFEGGIO_PRESETS;
    return SOLFEGGIO_PRESETS.filter((p) => p.category === categoryFilter);
  }, [categoryFilter]);

  const activePreset = presetMatch.exact;
  const contextPreset = presetMatch.nearest;

  return (
    <div className="flex min-h-screen flex-col bg-[#07090E] text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0B0F18] px-4 sm:px-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="shrink-0 whitespace-nowrap font-display text-lg font-semibold tracking-tight text-slate-100"
        >
          Phonocosm
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex">
          <button
            type="button"
            onClick={() => {
              setZenMode(false);
              controlsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-100"
          >
            Resonator
          </button>
          <button
            type="button"
            onClick={() => {
              setZenMode(false);
              scaleSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-100"
          >
            Solfeggio Scale
          </button>
          <button
            type="button"
            onClick={() => setPhysicsModalOpen(true)}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-100"
          >
            Wave Physics
          </button>
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-100"
          >
            Export Plate
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void togglePlay()}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2 text-xs font-semibold transition-colors ${
              isPlaying
                ? 'border border-cyan-500/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'bg-amber-500 text-[#07090E] hover:bg-amber-400'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause Tone' : 'Play Tone'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Acoustic Laboratory */}
      <main className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        {/* Left / Center Stage: Unobstructed WebGL Cymatic Viewport */}
        <section
          aria-label="Cymatic Resonator Stage"
          className="relative flex min-h-[440px] flex-1 flex-col bg-[#07090E] sm:min-h-[540px] lg:min-h-0"
        >
          <CymaticCanvas
            ref={canvasRef}
            frequencyHz={frequencyHz}
            isPlaying={isPlaying}
            harmonicMix={harmonicMix}
            damping={damping}
            excitationGain={excitationGain}
            patternHeight={patternHeight}
            renderMode={renderMode}
            plateShape={plateShape}
            cameraPreset={cameraPreset}
            scatterSignal={scatterSignal}
            getAudioRms={getAudioRms}
          />

          {/* Top-Left Calibrated Readout Overlay (No backdrop-blur over WebGL) */}
          <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-[calc(100%-2rem)] border border-slate-800/90 bg-[#0B0F18]/92 px-4 py-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-amber-400 sm:text-3xl">
                {frequencyHz.toFixed(1)}
              </span>
              <span className="font-mono text-xs uppercase text-slate-400">Hz</span>
              <span className="text-xs font-medium text-slate-300">
                {activePreset ? activePreset.title : 'Custom Resonance'}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-slate-400">
              <span>
                {pitchInfo.noteLabel}{' '}
                {pitchInfo.centsOffset >= 0 ? `+${pitchInfo.centsOffset}` : pitchInfo.centsOffset}¢
              </span>
              <span aria-hidden="true">·</span>
              <span>λ {pitchInfo.wavelengthMeters.toFixed(3)} m</span>
              <span aria-hidden="true">·</span>
              <span>
                {activePreset
                  ? activePreset.topologyLabel
                  : plateShape === 'square'
                    ? `Basis (${eigenState.sq.n1.toFixed(1)}, ${eigenState.sq.m1.toFixed(1)})`
                    : `${Math.round(eigenState.circ.k1)}-fold polar`}
              </span>
              <span aria-hidden="true">·</span>
              <span className={isPlaying ? 'text-cyan-400' : 'text-slate-500'}>
                {isPlaying ? 'Active' : 'Standby'}
              </span>
            </div>
          </div>

          {/* Snapshot confirmation notice */}
          {snapshotStatus && (
            <div className="pointer-events-none absolute right-4 top-4 z-10 border border-cyan-500/40 bg-[#0B0F18]/95 px-3 py-1.5 font-mono text-xs text-cyan-300">
              {snapshotStatus}
            </div>
          )}

          {/* Top-Right Quick Zen & Physics Triggers */}
          <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPhysicsModalOpen(true)}
              className="border border-slate-800 bg-[#0B0F18]/92 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white md:hidden"
            >
              Wave Physics
            </button>
            <button
              type="button"
              onClick={() => setZenMode((z) => !z)}
              title="Toggle full-stage view (H)"
              className="inline-flex items-center gap-1.5 border border-slate-800 bg-[#0B0F18]/92 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
            >
              {zenMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="whitespace-nowrap">{zenMode ? 'Show Console' : 'Zen Stage'}</span>
            </button>
          </div>

          {/* Bottom-Center Compact Stage Toolbar */}
          <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 border border-slate-800/90 bg-[#0B0F18]/94 p-1.5">
            {/* Render mode segmented control */}
            <div className="flex items-center bg-[#07090E] p-0.5" role="group" aria-label="Render mode">
              {(['dual', 'sand', 'chladni', 'interference'] as RenderMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRenderMode(mode)}
                  className={`whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors ${
                    renderMode === mode
                      ? 'bg-slate-800 text-amber-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === 'dual'
                    ? 'Dual'
                    : mode === 'sand'
                      ? 'Sand'
                      : mode === 'chladni'
                        ? 'Chladni'
                        : 'Interference'}
                </button>
              ))}
            </div>

            <span className="hidden h-4 w-px bg-slate-800 sm:block" aria-hidden="true" />

            {/* Plate geometry segmented control */}
            <div className="flex items-center bg-[#07090E] p-0.5" role="group" aria-label="Plate geometry">
              {(['square', 'circle'] as PlateShape[]).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => setPlateShape(shape)}
                  className={`whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors ${
                    plateShape === shape
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {shape === 'square' ? 'Square' : 'Circular'}
                </button>
              ))}
            </div>

            <span className="hidden h-4 w-px bg-slate-800 sm:block" aria-hidden="true" />

            {/* Camera preset & 3D Pattern Height dropdown */}
            <div className="flex items-center gap-1 bg-[#07090E] p-0.5" role="group" aria-label="Camera angle and 3D height">
              {(['top', 'angled'] as CameraPreset[]).map((cam) => (
                <button
                  key={cam}
                  type="button"
                  onClick={() => {
                    setCameraPreset(cam);
                    canvasRef.current?.resetCamera();
                  }}
                  className={`whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors ${
                    cameraPreset === cam
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cam === 'top' ? 'Top' : '3D View'}
                </button>
              ))}
              <select
                aria-label="3D Pattern Height preset"
                title="3D Pattern Height (0.0× – 4.0×)"
                value={String(Number(patternHeight.toFixed(1)))}
                onChange={(e) => setPatternHeight(parseFloat(e.target.value))}
                className="cursor-pointer border-l border-slate-800 bg-[#07090E] px-2 py-1 font-mono text-xs tabular-nums text-amber-300 outline-none transition-colors hover:bg-slate-800/70"
              >
                {![0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].some(
                  (step) => Math.abs(step - patternHeight) < 0.05
                ) && (
                  <option value={String(Number(patternHeight.toFixed(1)))} className="bg-[#0B0F18] text-slate-100">
                    {patternHeight.toFixed(1)}×
                  </option>
                )}
                {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((step) => (
                  <option key={step} value={String(step)} className="bg-[#0B0F18] text-slate-100">
                    {step.toFixed(1)}×
                  </option>
                ))}
              </select>
            </div>

            <span className="hidden h-4 w-px bg-slate-800 sm:block" aria-hidden="true" />

            {/* Scatter & Snapshot */}
            <button
              type="button"
              onClick={() => setScatterSignal((s) => s + 1)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-amber-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Scatter</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCameraPreset('top');
                canvasRef.current?.resetCamera();
              }}
              title="Reset camera angle"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleCaptureSnapshot}
              title="Export plate PNG"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-cyan-300"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* Right Instrument & Learning Console */}
        {!zenMode && (
          <aside
            ref={controlsSectionRef}
            aria-label="Acoustic Instrument Console"
            className="flex w-full shrink-0 flex-col border-t border-slate-800/90 bg-[#0B0F18] lg:w-[440px] lg:overflow-y-auto lg:border-l lg:border-t-0 xl:w-[470px]"
          >
            {/* 1. Frequency Sweep & Live Oscilloscope */}
            <div className="border-b border-slate-800/80 p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Frequency Generator
                  </h2>
                  <p className="text-xs text-slate-400">
                    Continuous sweep or direct Hz entry
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stepFrequencyPreset(-1)}
                    title="Previous Solfeggio tone (Left Arrow)"
                    className="flex h-8 w-8 items-center justify-center border border-slate-800 bg-[#111622] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepFrequencyPreset(1)}
                    title="Next Solfeggio tone (Right Arrow)"
                    className="flex h-8 w-8 items-center justify-center border border-slate-800 bg-[#111622] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div
                    className="flex h-8 items-center border border-slate-800 bg-[#07090E] p-0.5"
                    role="group"
                    aria-label="Sweep direction"
                  >
                    {(
                      [
                        { id: 'up', label: 'Sweep up', Icon: ArrowUp },
                        { id: 'down', label: 'Sweep down', Icon: ArrowDown },
                        { id: 'bounce', label: 'Sweep bounce up and down', Icon: ArrowUpDown },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setSweepDirection(id);
                          if (id === 'up') bounceDirRef.current = 1;
                          if (id === 'down') bounceDirRef.current = -1;
                        }}
                        title={label}
                        aria-label={label}
                        className={`flex h-full w-6 items-center justify-center transition-colors ${
                          sweepDirection === id
                            ? 'bg-slate-800 text-cyan-300'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSweeping((s) => !s)}
                    className={`h-8 whitespace-nowrap border px-3 text-xs font-medium transition-colors ${
                      isSweeping
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-[#111622] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {isSweeping ? 'Stop' : 'Sweep'}
                  </button>
                </div>
              </div>

              {/* Direct Hz Input + Fine Tuning */}
              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  {editingFreq ? (
                    <input
                      type="number"
                      min={MIN_SWEEP_HZ}
                      max={MAX_SWEEP_HZ}
                      step="0.1"
                      autoFocus
                      value={freqInputVal}
                      onChange={(e) => setFreqInputVal(e.target.value)}
                      onBlur={commitManualFrequency}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitManualFrequency();
                        if (e.key === 'Escape') {
                          setEditingFreq(false);
                          setFreqInputVal(String(frequencyHz));
                        }
                      }}
                      className="w-28 border border-amber-500/60 bg-[#07090E] px-2 py-1 font-mono text-xl font-semibold tabular-nums text-amber-300 outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setFreqInputVal(frequencyHz.toFixed(1));
                        setEditingFreq(true);
                      }}
                      title="Click to type an exact frequency"
                      className="font-mono text-2xl font-semibold tabular-nums text-amber-400 hover:text-amber-300"
                    >
                      {frequencyHz.toFixed(1)} Hz
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {[-1, -0.1, 0.1, 1].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => {
                        setIsSweeping(false);
                        setFrequencyHz((prev) =>
                          Math.max(
                            MIN_SWEEP_HZ,
                            Math.min(MAX_SWEEP_HZ, Number((prev + delta).toFixed(1)))
                          )
                        );
                      }}
                      className="border border-slate-800 bg-[#111622] px-2 py-1 font-mono text-[11px] tabular-nums text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                </div>
              </div>

              {/* Main Sweep Slider */}
              <div className="mt-3">
                <input
                  type="range"
                  aria-label="Continuous Frequency Sweep in Hertz"
                  min={MIN_SWEEP_HZ}
                  max={MAX_SWEEP_HZ}
                  step={0.5}
                  value={frequencyHz}
                  onChange={(e) => {
                    setIsSweeping(false);
                    setFrequencyHz(parseFloat(e.target.value));
                  }}
                  className="lab-slider"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-slate-500">
                  <span>{MIN_SWEEP_HZ} Hz</span>
                  <span>432 Hz</span>
                  <span>528 Hz</span>
                  <span>963 Hz</span>
                  <span>{MAX_SWEEP_HZ} Hz</span>
                </div>
              </div>

              {/* Volume & Live Oscilloscope */}
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setVolume((v) => (v > 0 ? 0 : 0.42))}
                  aria-label={volume === 0 ? 'Unmute volume' : 'Mute volume'}
                  className="text-slate-400 transition-colors hover:text-slate-100"
                >
                  {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  aria-label="Master Volume"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="lab-slider lab-slider-cyan"
                />
                <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-300">
                  {Math.round(volume * 100)}%
                </span>
              </div>

              <div className="mt-3">
                <OscilloscopeStrip
                  frequencyHz={frequencyHz}
                  isPlaying={isPlaying}
                  waveform={waveform}
                  harmonicMix={harmonicMix}
                  getWaveformSamples={getWaveformSamples}
                />
              </div>
            </div>

            {/* 2. Solfeggio & Extended Scale Matrix */}
            <section ref={scaleSectionRef} className="border-b border-slate-800/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  Solfeggio &amp; Resonance Scale
                </h2>

                <div className="flex items-center bg-[#07090E] p-0.5" role="group" aria-label="Frequency filter">
                  {(
                    [
                      { id: 'all', label: 'All 16' },
                      { id: 'classic', label: 'Classic 9' },
                      { id: 'extended', label: 'Extended 7' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryFilter(tab.id)}
                      className={`whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors ${
                        categoryFilter === tab.id
                          ? 'bg-slate-800 text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                {filteredPresets.map((preset) => {
                  const selected = Math.abs(frequencyHz - preset.frequencyHz) < 0.5;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void selectTone(preset.frequencyHz, true)}
                      className={`group flex flex-col items-start border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-amber-500/80 bg-amber-500/10'
                          : 'border-slate-800/90 bg-[#101521] hover:border-slate-700 hover:bg-[#141B29]'
                      }`}
                    >
                      <div className="flex w-full items-baseline justify-between gap-2">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            selected ? 'text-amber-300' : 'text-slate-100'
                          }`}
                        >
                          {preset.frequencyHz} Hz
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {preset.latinTone}
                        </span>
                      </div>
                      <span className="mt-0.5 w-full truncate text-xs text-slate-400 group-hover:text-slate-300">
                        {preset.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Acoustic & Plate Physics Controls */}
            <div className="border-b border-slate-800/80 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  Timbre &amp; Plate Physics
                </h2>
                <div className="flex items-center bg-[#07090E] p-0.5" role="group" aria-label="Oscillator waveform">
                  {(
                    [
                      { id: 'sine', label: 'Sine' },
                      { id: 'triangle', label: 'Triangle' },
                      { id: 'soft-saw', label: 'Harmonic' },
                    ] as const
                  ).map((wf) => (
                    <button
                      key={wf.id}
                      type="button"
                      onClick={() => setWaveform(wf.id)}
                      className={`whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors ${
                        waveform === wf.id
                          ? 'bg-slate-800 text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {wf.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Harmonic Overtones</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(harmonicMix * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Harmonic Overtones Mix"
                    min={0}
                    max={1}
                    step={0.01}
                    value={harmonicMix}
                    onChange={(e) => setHarmonicMix(parseFloat(e.target.value))}
                    className="lab-slider lab-slider-cyan"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Plate Damping (Nodal Sharpness)</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {damping.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Plate Damping"
                    min={0.1}
                    max={1}
                    step={0.01}
                    value={damping}
                    onChange={(e) => setDamping(parseFloat(e.target.value))}
                    className="lab-slider"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Drive Amplitude</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {excitationGain.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Drive Amplitude"
                    min={0.3}
                    max={2}
                    step={0.05}
                    value={excitationGain}
                    onChange={(e) => setExcitationGain(parseFloat(e.target.value))}
                    className="lab-slider"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">3D Pattern Height</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {patternHeight.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="3D Pattern Height"
                    min={0}
                    max={4}
                    step={0.1}
                    value={patternHeight}
                    onChange={(e) => setPatternHeight(parseFloat(e.target.value))}
                    className="lab-slider"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Binaural Stereo Offset</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {binauralDetuneHz.toFixed(1)} Hz
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Binaural Stereo Offset"
                    min={0}
                    max={8}
                    step={0.1}
                    value={binauralDetuneHz}
                    onChange={(e) => setBinauralDetuneHz(parseFloat(e.target.value))}
                    className="lab-slider lab-slider-cyan"
                  />
                </div>
              </div>
            </div>

            {/* 4. Concise Frequency Context */}
            <div className="p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  {activePreset
                    ? `${activePreset.frequencyHz} Hz · ${activePreset.title}`
                    : `Near ${contextPreset.frequencyHz} Hz · ${contextPreset.title}`}
                </h2>
                <button
                  type="button"
                  onClick={() => setPhysicsModalOpen(true)}
                  className="shrink-0 whitespace-nowrap text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  Wave Guide
                </button>
              </div>

              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                Digital Root {pitchInfo.digitalRoot} · {contextPreset.intervalNote}
              </p>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {activePreset
                  ? activePreset.summary
                  : `Currently interpolating between resonant eigenmodes (${eigenState.sq.n1.toFixed(1)}, ${eigenState.sq.m1.toFixed(1)}). Notice how nodal boundaries soften between discrete integer peaks.`}
              </p>

              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                {activePreset ? activePreset.physicsNote : contextPreset.physicsNote}
              </p>
            </div>
          </aside>
        )}
      </main>

      <PhysicsDrawer
        open={physicsModalOpen}
        onClose={() => setPhysicsModalOpen(false)}
        onSelectFrequency={(hz) => void selectTone(hz, true)}
        activeFrequency={frequencyHz}
      />
    </div>
  );
}
