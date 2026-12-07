import { X } from 'lucide-react';
import { SOLFEGGIO_PRESETS } from '../data/frequencies';

interface PhysicsDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectFrequency: (freqHz: number) => void;
  activeFrequency: number;
}

export function PhysicsDrawer({
  open,
  onClose,
  onSelectFrequency,
  activeFrequency,
}: PhysicsDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="physics-guide-title"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-3xl overflow-y-auto border border-slate-800 bg-[#0B0F18] p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 id="physics-guide-title" className="text-xl font-semibold text-slate-100">
              Cymatics &amp; Solfeggio Wave Physics
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              How degenerate mode coupling produces distinct standing-wave topologies at each resonant frequency.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close physics guide"
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-slate-800 bg-[#111622] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <section className="space-y-2 border border-slate-800/80 bg-[#101521] p-4">
            <h3 className="text-sm font-semibold text-amber-400">
              01. Degenerate Mode Superposition
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Real acoustic plates rarely vibrate in a single pure cosine mode. Symmetric{' '}
              <span className="font-mono">(+)</span>, antisymmetric{' '}
              <span className="font-mono">(−)</span>, and sine-shear{' '}
              <span className="font-mono">sin(nx)cos(my)</span> modes combine differently at each
              frequency to create rings, braids, crosses, or stars.
            </p>
            <div className="pt-2 font-mono text-xs text-cyan-300">
              a·cos(nπx)cos(mπy) ± b·cos(mπx)cos(nπy) = 0
            </div>
          </section>

          <section className="space-y-2 border border-slate-800/80 bg-[#101521] p-4">
            <h3 className="text-sm font-semibold text-cyan-400">
              02. Boundary Symmetry (Square vs. Circle)
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Square plates couple Cartesian waves into closed loops, lattices, and parabolic wings.
              Circular membranes follow polar Bessel modes <span className="font-mono">Jₙ(kr)·cos(nθ + τr)</span>,
              generating concentric rings, floral stars, and chiral vortices.
            </p>
            <div className="pt-2 font-mono text-xs text-slate-400">
              Chladni&apos;s Law: f ≈ C · (m + 2n)ᵖ
            </div>
          </section>
        </div>

        <section className="mt-6 border border-slate-800/80 bg-[#101521] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">
              03. Extended Solfeggio Scale &amp; Pattern Topologies
            </h3>
            <span className="text-xs text-slate-400">
              Click any tone below to load it onto the resonator
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Frequency</th>
                  <th className="py-2 pr-3 font-medium">Tone</th>
                  <th className="py-2 pr-3 font-medium">Topology</th>
                  <th className="py-2 pr-3 font-medium">Square Basis</th>
                  <th className="py-2 font-medium">Polar Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {SOLFEGGIO_PRESETS.map((preset) => {
                  const isActive = Math.abs(activeFrequency - preset.frequencyHz) < 0.5;
                  return (
                    <tr
                      key={preset.id}
                      onClick={() => {
                        onSelectFrequency(preset.frequencyHz);
                        onClose();
                      }}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-amber-500/10 text-amber-200' : 'text-slate-300 hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 pr-3 font-mono tabular-nums font-medium text-amber-400">
                        {preset.frequencyHz} Hz
                      </td>
                      <td className="py-2 pr-3">
                        {preset.title}{' '}
                        <span className="text-slate-500">· {preset.latinTone}</span>
                      </td>
                      <td className="py-2 pr-3 text-slate-300">{preset.topologyLabel}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums text-cyan-400">
                        ({preset.squareProfile.n1}, {preset.squareProfile.m1})
                      </td>
                      <td className="py-2 font-mono tabular-nums">
                        {preset.circleProfile.k1}-fold{preset.circleProfile.twist !== 0 ? ' spiral' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
