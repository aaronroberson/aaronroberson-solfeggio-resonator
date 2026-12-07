export type FrequencyCategory = 'classic' | 'extended';

export type PlateShape = 'square' | 'circle';
export type RenderMode = 'dual' | 'sand' | 'chladni' | 'interference';
export type WaveformType = 'sine' | 'triangle' | 'soft-saw';
export type CameraPreset = 'top' | 'angled';

export interface SquareBasisProfile {
  n1: number;
  m1: number;
  s1: number; // [-1..1] antisymmetric (-1) vs symmetric (+1)
  wA: number;
  n2: number;
  m2: number;
  s2: number;
  wB: number; // sin(n2*pi*x)*cos(m2*pi*y) + s2*cos(m2*pi*x)*sin(n2*pi*y)
  n3: number;
  m3: number;
  s3: number;
  wC: number; // cos(n3*pi*x)*cos(m3*pi*y) + s3*sin(n3*pi*x)*sin(m3*pi*y)
}

export interface CircleBasisProfile {
  k1: number;
  r1: number;
  w1: number;
  twist: number; // chiral/spiral phase offset along radius
  k2: number;
  r2: number;
  phi2: number;
  w2: number;
  r3: number;
  w3: number; // pure concentric ring term J0(r3 * r)
}

export interface SolfeggioPreset {
  id: string;
  frequencyHz: number;
  title: string;
  latinTone: string;
  category: FrequencyCategory;
  digitalRoot: number;
  topologyLabel: string;
  squareProfile: SquareBasisProfile;
  circleProfile: CircleBasisProfile;
  intervalNote: string;
  summary: string;
  physicsNote: string;
}

export const SOLFEGGIO_PRESETS: SolfeggioPreset[] = [
  {
    id: 'ext-111',
    frequencyHz: 111,
    title: 'Sub-Harmonic Anchor',
    latinTone: 'Base',
    category: 'extended',
    digitalRoot: 3,
    topologyLabel: 'Hyperbolic Saddle',
    squareProfile: {
      n1: 2, m1: 0, s1: -1, wA: 1.0,
      n2: 1, m2: 1, s2: 1, wB: 0.0,
      n3: 2, m3: 2, s3: 0, wC: 0.18,
    },
    circleProfile: {
      k1: 2, r1: 1.35, w1: 1.0, twist: 0.0,
      k2: 0, r2: 1.0, phi2: 0.0, w2: 0.0,
      r3: 1.6, w3: 0.25,
    },
    intervalNote: 'Fundamental low-order dipole',
    summary:
      'A low acoustic foundation associated with ancient resonant chambers, splitting the plate into a bold hyperbolic cross.',
    physicsNote: 'Pure (2, 0) − (0, 2) saddle mode with two broad antinodal basins and 3.09 m air wavelength.',
  },
  {
    id: 'sol-174',
    frequencyHz: 174,
    title: 'Foundation Tone',
    latinTone: 'Solfeggio I',
    category: 'classic',
    digitalRoot: 3,
    topologyLabel: 'Closed Quatrefoil Ring',
    squareProfile: {
      n1: 3, m1: 1, s1: 1, wA: 0.92,
      n2: 2, m2: 1, s2: 1, wB: 0.0,
      n3: 2, m3: 2, s3: -0.45, wC: 0.42,
    },
    circleProfile: {
      k1: 1, r1: 2.35, w1: 0.85, twist: 0.0,
      k2: 3, r2: 1.4, phi2: 0.5, w2: 0.35,
      r3: 2.4, w3: 0.65,
    },
    intervalNote: 'Lowest classic Solfeggio tone',
    summary:
      'The grounding base of the traditional Solfeggio scale, forming a symmetric central clover enclosure without diagonal crosses.',
    physicsNote: 'Symmetric (+) superposition binds corner lobes around a central elliptical ring.',
  },
  {
    id: 'ext-222',
    frequencyHz: 222,
    title: 'Octave Double',
    latinTone: '2× Base',
    category: 'extended',
    digitalRoot: 6,
    topologyLabel: 'Maltese Cross Lattice',
    squareProfile: {
      n1: 3, m1: 2, s1: -1, wA: 0.95,
      n2: 2, m2: 2, s2: -1, wB: 0.22,
      n3: 4, m3: 1, s3: 0.3, wC: 0.25,
    },
    circleProfile: {
      k1: 4, r1: 1.75, w1: 1.0, twist: 0.0,
      k2: 2, r2: 2.6, phi2: 0.0, w2: 0.28,
      r3: 2.1, w3: -0.25,
    },
    intervalNote: 'First octave of 111 Hz',
    summary:
      'Doubles the 111 Hz fundamental into crisp fourfold crossbars anchored by corner arcs.',
    physicsNote: 'Antisymmetric (3, 2) eigenmode establishes sharp orthogonal axes and four corner pockets.',
  },
  {
    id: 'sol-285',
    frequencyHz: 285,
    title: 'Harmonic Renewal',
    latinTone: 'Solfeggio II',
    category: 'classic',
    digitalRoot: 6,
    topologyLabel: 'Sinusoidal S-Braid',
    squareProfile: {
      n1: 4, m1: 2, s1: 1, wA: 0.35,
      n2: 3, m2: 2, s2: 1, wB: 0.88,
      n3: 2, m3: 3, s3: -0.5, wC: 0.22,
    },
    circleProfile: {
      k1: 3, r1: 2.15, w1: 0.95, twist: 1.65,
      k2: 5, r2: 1.6, phi2: 0.78, w2: 0.3,
      r3: 1.8, w3: 0.15,
    },
    intervalNote: '+111 Hz step from 174 Hz',
    summary:
      'Breaks pure bilateral symmetry via sine-cosine shear coupling, weaving flowing S-shaped ribbons and chiral spirals.',
    physicsNote: 'Mixed sin(3πx)cos(2πy) phase coupling generates asymmetric serpentine nodal paths.',
  },
  {
    id: 'ext-333',
    frequencyHz: 333,
    title: 'Triadic Harmonic',
    latinTone: '3× Base',
    category: 'extended',
    digitalRoot: 9,
    topologyLabel: 'Pentagonal Star Frame',
    squareProfile: {
      n1: 5, m1: 1, s1: 1, wA: 0.78,
      n2: 3, m2: 3, s2: -1, wB: 0.42,
      n3: 3, m3: 2, s3: 0.7, wC: 0.52,
    },
    circleProfile: {
      k1: 5, r1: 1.95, w1: 1.0, twist: 0.0,
      k2: 0, r2: 1.0, phi2: 0.0, w2: 0.0,
      r3: 3.1, w3: 0.32,
    },
    intervalNote: '3:1 harmonic of 111 Hz',
    summary:
      'Completes the first 3-6-9 harmonic triad with a five-pointed floral geometry and arched perimeter wings.',
    physicsNote: 'Fifth-order azimuthal symmetry on circular plates paired with symmetric diamond arches.',
  },
  {
    id: 'sol-396',
    frequencyHz: 396,
    title: 'Ut Queant Laxis',
    latinTone: 'Ut',
    category: 'classic',
    digitalRoot: 9,
    topologyLabel: 'Nested Honeycomb Web',
    squareProfile: {
      n1: 4, m1: 4, s1: 1, wA: 0.55,
      n2: 5, m2: 2, s2: -1, wB: 0.45,
      n3: 5, m3: 3, s3: -0.8, wC: 0.72,
    },
    circleProfile: {
      k1: 6, r1: 2.3, w1: 0.88, twist: 0.0,
      k2: 3, r2: 3.1, phi2: 0.52, w2: 0.48,
      r3: 3.4, w3: -0.55,
    },
    intervalNote: 'Traditional Ut scale root',
    summary:
      'The first named syllable of the medieval hexachord hymn, enclosing a bright central ring inside six hexagonal arcs.',
    physicsNote: 'Tri-term coupling between (4, 4) and (5, 3) creates cellular honeycomb pockets.',
  },
  {
    id: 'sol-417',
    frequencyHz: 417,
    title: 'Resonare Fibris',
    latinTone: 'Re',
    category: 'classic',
    digitalRoot: 3,
    topologyLabel: 'Butterfly Parabolic Wings',
    squareProfile: {
      n1: 6, m1: 1, s1: -1, wA: 0.72,
      n2: 4, m2: 3, s2: 1, wB: 0.68,
      n3: 2, m3: 5, s3: 0.45, wC: 0.38,
    },
    circleProfile: {
      k1: 4, r1: 2.95, w1: 0.9, twist: -1.1,
      k2: 2, r2: 3.6, phi2: 1.0, w2: 0.45,
      r3: 3.8, w3: 0.42,
    },
    intervalNote: 'Permuted digit triad (1-4-7)',
    summary:
      'Shifts from 396 Hz via a 21 Hz modulation step, sweeping nodal lines into winged parabolic curtains.',
    physicsNote: 'High aspect-ratio (6, 1) terms stretch nodal curvature toward opposing plate edges.',
  },
  {
    id: 'ext-432',
    frequencyHz: 432,
    title: 'Verdi Concert A',
    latinTone: 'Natural A4',
    category: 'extended',
    digitalRoot: 9,
    topologyLabel: 'Octagonal Medallion',
    squareProfile: {
      n1: 6, m1: 2, s1: 1, wA: 0.85,
      n2: 4, m2: 4, s2: 0, wB: 0.0,
      n3: 4, m3: 4, s3: -0.65, wC: 0.75,
    },
    circleProfile: {
      k1: 8, r1: 2.55, w1: 0.95, twist: 0.0,
      k2: 4, r2: 3.8, phi2: 0.0, w2: 0.38,
      r3: 4.1, w3: 0.58,
    },
    intervalNote: 'Scientific pitch reference (C4 = 256 Hz)',
    summary:
      'Historic concert tuning aligned with powers of two, snapping into a crisp eight-fold octagonal rosette.',
    physicsNote: 'Exact integer 3:1 and 1:1 mode lock yields razor-sharp octagonal symmetry.',
  },
  {
    id: 'ext-444',
    frequencyHz: 444,
    title: 'Fourth Triad Peak',
    latinTone: '4× Base',
    category: 'extended',
    digitalRoot: 3,
    topologyLabel: 'Woven Checkered Vortex',
    squareProfile: {
      n1: 5, m1: 4, s1: -1, wA: 0.52,
      n2: 5, m2: 3, s2: -1, wB: 0.62,
      n3: 6, m3: 4, s3: 0.85, wC: 0.55,
    },
    circleProfile: {
      k1: 7, r1: 2.8, w1: 0.98, twist: 0.85,
      k2: 3, r2: 4.1, phi2: 0.45, w2: 0.32,
      r3: 4.3, w3: -0.35,
    },
    intervalNote: '4× 111 Hz harmonic peak',
    summary:
      'Just 12 Hz above 432 Hz, breaking octagonal balance into a dynamic seven-lobed spiral lattice.',
    physicsNote: 'Prime 7-fold azimuthal mode contrasts sharply against adjacent even-ordered 432 Hz.',
  },
  {
    id: 'sol-528',
    frequencyHz: 528,
    title: 'Mira Gestorum',
    latinTone: 'Mi',
    category: 'classic',
    digitalRoot: 6,
    topologyLabel: 'Six-Fold Sacred Rosette',
    squareProfile: {
      n1: 7, m1: 3, s1: 1, wA: 0.76,
      n2: 5, m2: 5, s2: 0, wB: 0.0,
      n3: 5, m3: 5, s3: -0.82, wC: 0.68,
    },
    circleProfile: {
      k1: 6, r1: 3.4, w1: 0.92, twist: 0.0,
      k2: 12, r2: 2.2, phi2: 0.0, w2: 0.34,
      r3: 4.9, w3: 0.72,
    },
    intervalNote: 'Heart of the Solfeggio matrix',
    summary:
      'Positioned at the center of the Solfeggio sequence, locking into a luminous six-petal rosette encircled by nested harmonic rings.',
    physicsNote: 'Strong radial J₀ ring coupling frames a six-fold crystalline star core.',
  },
  {
    id: 'sol-639',
    frequencyHz: 639,
    title: 'Famuli Tuorum',
    latinTone: 'Fa',
    category: 'classic',
    digitalRoot: 9,
    topologyLabel: 'Braided Toroidal Web',
    squareProfile: {
      n1: 8, m1: 2, s1: -1, wA: 0.55,
      n2: 6, m2: 5, s2: 1, wB: 0.72,
      n3: 7, m3: 4, s3: 0.65, wC: 0.48,
    },
    circleProfile: {
      k1: 5, r1: 3.9, w1: 0.85, twist: -2.15,
      k2: 9, r2: 2.9, phi2: 0.78, w2: 0.44,
      r3: 5.2, w3: 0.4,
    },
    intervalNote: '+111 Hz above 528 Hz',
    summary:
      'Completes the second 3-6-9 cycle with sweeping diagonal braids and counter-rotating spiral arcs.',
    physicsNote: 'Negative radial twist coupled with odd-even (6, 5) sine terms yields toroidal weave.',
  },
  {
    id: 'sol-741',
    frequencyHz: 741,
    title: 'Solve Polluti',
    latinTone: 'Sol',
    category: 'classic',
    digitalRoot: 3,
    topologyLabel: 'Nine-Point Diamond Star',
    squareProfile: {
      n1: 9, m1: 3, s1: 1, wA: 0.78,
      n2: 7, m2: 5, s2: -1, wB: 0.38,
      n3: 6, m3: 6, s3: -0.75, wC: 0.62,
    },
    circleProfile: {
      k1: 9, r1: 3.85, w1: 0.96, twist: 0.0,
      k2: 3, r2: 5.1, phi2: 1.04, w2: 0.36,
      r3: 5.8, w3: -0.52,
    },
    intervalNote: '+102 Hz step from 639 Hz',
    summary:
      'Enters high-order harmonic territory where nine sharp star points radiate around a hollow polygonal core.',
    physicsNote: 'High spatial frequency (9, 3) with (6, 6) diamond framing forms crisp star cells.',
  },
  {
    id: 'sol-852',
    frequencyHz: 852,
    title: 'Labii Reatum',
    latinTone: 'La',
    category: 'classic',
    digitalRoot: 6,
    topologyLabel: 'Decagonal Filigree Matrix',
    squareProfile: {
      n1: 10, m1: 4, s1: -1, wA: 0.72,
      n2: 8, m2: 6, s2: 1, wB: 0.45,
      n3: 7, m3: 7, s3: 0.85, wC: 0.56,
    },
    circleProfile: {
      k1: 10, r1: 4.45, w1: 0.92, twist: 0.45,
      k2: 5, r2: 5.6, phi2: 0.0, w2: 0.42,
      r3: 6.4, w3: 0.62,
    },
    intervalNote: '+111 Hz step from 741 Hz',
    summary:
      'Displays intricate ten-fold filigree with fine tessellated diamond pockets radiating from concentric rings.',
    physicsNote: 'Harmonic 10:5 octave coupling divides outer petals into paired twin lobes.',
  },
  {
    id: 'sol-963',
    frequencyHz: 963,
    title: 'Crown Resonance',
    latinTone: 'Si',
    category: 'classic',
    digitalRoot: 9,
    topologyLabel: 'Twelve-Fold Solar Corona',
    squareProfile: {
      n1: 11, m1: 5, s1: 1, wA: 0.8,
      n2: 8, m2: 7, s2: -1, wB: 0.3,
      n3: 9, m3: 6, s3: -0.8, wC: 0.65,
    },
    circleProfile: {
      k1: 12, r1: 4.9, w1: 0.95, twist: 0.0,
      k2: 6, r2: 6.2, phi2: 0.26, w2: 0.4,
      r3: 7.1, w3: 0.7,
    },
    intervalNote: 'Highest classic Solfeggio tone',
    summary:
      'The apex of the nine-tone Solfeggio scale, resolving into a dense twelve-fold corona with concentric ring tiers.',
    physicsNote: 'High-wavenumber (11, 5) + (9, 6) interference yields over 80 micro-nodal cells.',
  },
  {
    id: 'ext-1074',
    frequencyHz: 1074,
    title: 'Upper Solfeggio X',
    latinTone: 'Octave +',
    category: 'extended',
    digitalRoot: 3,
    topologyLabel: 'Crystalline Labyrinth',
    squareProfile: {
      n1: 12, m1: 4, s1: -1, wA: 0.65,
      n2: 9, m2: 7, s2: 1, wB: 0.75,
      n3: 10, m3: 8, s3: 0.5, wC: 0.42,
    },
    circleProfile: {
      k1: 11, r1: 5.5, w1: 0.9, twist: -1.4,
      k2: 4, r2: 6.9, phi2: 0.7, w2: 0.35,
      r3: 7.6, w3: -0.45,
    },
    intervalNote: '+111 Hz extension above 963 Hz',
    summary:
      'Continues the +111 Hz Solfeggio progression into an asymmetric eleven-fold labyrinthine filigree.',
    physicsNote: 'Prime 11-fold polar order interlaced with (9, 7) sine shear waves.',
  },
  {
    id: 'ext-1185',
    frequencyHz: 1185,
    title: 'Apex Harmonic XI',
    latinTone: 'Apex',
    category: 'extended',
    digitalRoot: 6,
    topologyLabel: 'Quasi-Crystal Mandala',
    squareProfile: {
      n1: 13, m1: 6, s1: 1, wA: 0.78,
      n2: 10, m2: 9, s2: -1, wB: 0.48,
      n3: 11, m3: 8, s3: -0.85, wC: 0.64,
    },
    circleProfile: {
      k1: 14, r1: 6.1, w1: 0.94, twist: 0.0,
      k2: 7, r2: 7.5, phi2: 0.44, w2: 0.45,
      r3: 8.4, w3: 0.68,
    },
    intervalNote: 'Upper sweep ceiling (+111 Hz)',
    summary:
      'The upper ceiling of the sweep, where short 28.9 cm acoustic waves weave intricate quasi-crystalline mandalas.',
    physicsNote: 'Fibonacci-adjacent (13, 6) and (11, 8) terms generate dense non-repeating symmetry.',
  },
];

export const MIN_SWEEP_HZ = 60;
export const MAX_SWEEP_HZ = 1200;
export const SPEED_OF_SOUND_MPS = 343.2;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface MusicalPitchInfo {
  noteLabel: string;
  centsOffset: number;
  wavelengthMeters: number;
  digitalRoot: number;
}

export function getDigitalRoot(value: number): number {
  const rounded = Math.max(1, Math.round(value));
  const mod = rounded % 9;
  return mod === 0 ? 9 : mod;
}

export function getMusicalPitchInfo(frequencyHz: number): MusicalPitchInfo {
  const safeFreq = Math.max(20, frequencyHz);
  const midiFloat = 69 + 12 * Math.log2(safeFreq / 440);
  const nearestMidi = Math.round(midiFloat);
  const centsOffset = Math.round((midiFloat - nearestMidi) * 100);
  const noteName = NOTE_NAMES[((nearestMidi % 12) + 12) % 12];
  const octave = Math.floor(nearestMidi / 12) - 1;
  return {
    noteLabel: `${noteName}${octave}`,
    centsOffset,
    wavelengthMeters: SPEED_OF_SOUND_MPS / safeFreq,
    digitalRoot: getDigitalRoot(safeFreq),
  };
}

export interface EigenModeState {
  sq: SquareBasisProfile;
  circ: CircleBasisProfile;
  resonanceClarity: number;
  matchedPreset: SolfeggioPreset | null;
}

const SORTED_PRESETS = [...SOLFEGGIO_PRESETS].sort((a, b) => a.frequencyHz - b.frequencyHz);

export function findExactOrNearestPreset(frequencyHz: number): {
  exact: SolfeggioPreset | null;
  nearest: SolfeggioPreset;
  distanceHz: number;
} {
  let nearest = SORTED_PRESETS[0];
  let bestDist = Infinity;
  for (const preset of SORTED_PRESETS) {
    const d = Math.abs(preset.frequencyHz - frequencyHz);
    if (d < bestDist) {
      bestDist = d;
      nearest = preset;
    }
  }
  return {
    exact: bestDist <= 0.5 ? nearest : null,
    nearest,
    distanceHz: bestDist,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpSquare(a: SquareBasisProfile, b: SquareBasisProfile, t: number): SquareBasisProfile {
  return {
    n1: lerp(a.n1, b.n1, t),
    m1: lerp(a.m1, b.m1, t),
    s1: lerp(a.s1, b.s1, t),
    wA: lerp(a.wA, b.wA, t),
    n2: lerp(a.n2, b.n2, t),
    m2: lerp(a.m2, b.m2, t),
    s2: lerp(a.s2, b.s2, t),
    wB: lerp(a.wB, b.wB, t),
    n3: lerp(a.n3, b.n3, t),
    m3: lerp(a.m3, b.m3, t),
    s3: lerp(a.s3, b.s3, t),
    wC: lerp(a.wC, b.wC, t),
  };
}

function lerpCircle(a: CircleBasisProfile, b: CircleBasisProfile, t: number): CircleBasisProfile {
  return {
    k1: t < 0.5 ? a.k1 : b.k1,
    r1: lerp(a.r1, b.r1, t),
    w1: lerp(a.w1, b.w1, t),
    twist: lerp(a.twist, b.twist, t),
    k2: t < 0.5 ? a.k2 : b.k2,
    r2: lerp(a.r2, b.r2, t),
    phi2: lerp(a.phi2, b.phi2, t),
    w2: lerp(a.w2, b.w2, t),
    r3: lerp(a.r3, b.r3, t),
    w3: lerp(a.w3, b.w3, t),
  };
}

/**
 * Computes continuous, topologically distinct Chladni eigenmode parameters across 60-1200 Hz.
 */
export function computeEigenState(frequencyHz: number): EigenModeState {
  const f = Math.min(MAX_SWEEP_HZ, Math.max(MIN_SWEEP_HZ, frequencyHz));
  const { exact, nearest, distanceHz } = findExactOrNearestPreset(f);

  if (f <= SORTED_PRESETS[0].frequencyHz) {
    const first = SORTED_PRESETS[0];
    const scale = Math.max(0.65, f / first.frequencyHz);
    return {
      sq: {
        ...first.squareProfile,
        n1: first.squareProfile.n1 * scale,
        m1: first.squareProfile.m1 * scale,
      },
      circ: {
        ...first.circleProfile,
        r1: Math.max(0.85, first.circleProfile.r1 * scale),
        r3: Math.max(0.85, first.circleProfile.r3 * scale),
      },
      resonanceClarity: distanceHz <= 1 ? 1.0 : 0.78,
      matchedPreset: exact,
    };
  }

  if (f >= SORTED_PRESETS[SORTED_PRESETS.length - 1].frequencyHz) {
    const last = SORTED_PRESETS[SORTED_PRESETS.length - 1];
    const scale = f / last.frequencyHz;
    return {
      sq: {
        ...last.squareProfile,
        n1: last.squareProfile.n1 * scale,
        m1: last.squareProfile.m1 * scale,
      },
      circ: {
        ...last.circleProfile,
        r1: last.circleProfile.r1 * scale,
        r3: last.circleProfile.r3 * scale,
      },
      resonanceClarity: distanceHz <= 1 ? 1.0 : 0.88,
      matchedPreset: exact,
    };
  }

  let lower = SORTED_PRESETS[0];
  let upper = SORTED_PRESETS[1];
  for (let i = 0; i < SORTED_PRESETS.length - 1; i++) {
    if (f >= SORTED_PRESETS[i].frequencyHz && f <= SORTED_PRESETS[i + 1].frequencyHz) {
      lower = SORTED_PRESETS[i];
      upper = SORTED_PRESETS[i + 1];
      break;
    }
  }

  const span = Math.max(1, upper.frequencyHz - lower.frequencyHz);
  const rawT = (f - lower.frequencyHz) / span;
  const t = rawT * rawT * (3 - 2 * rawT);
  const clarity = 0.68 + 0.32 * Math.pow(Math.cos(Math.PI * rawT), 2);

  return {
    sq: lerpSquare(lower.squareProfile, upper.squareProfile, t),
    circ: lerpCircle(lower.circleProfile, upper.circleProfile, t),
    resonanceClarity: distanceHz <= 0.6 ? 1.0 : clarity,
    matchedPreset: exact ?? (distanceHz < 1.2 ? nearest : null),
  };
}
