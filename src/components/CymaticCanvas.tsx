import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  computeEigenState,
  type CameraPreset,
  type PlateShape,
  type RenderMode,
} from '../data/frequencies';

export interface CymaticCanvasProps {
  frequencyHz: number;
  isPlaying: boolean;
  harmonicMix: number;
  damping: number;
  excitationGain: number;
  patternHeight: number;
  renderMode: RenderMode;
  plateShape: PlateShape;
  cameraPreset: CameraPreset;
  scatterSignal: number;
  getAudioRms: () => number;
}

export interface CymaticCanvasHandle {
  captureSnapshot: () => string | null;
  resetCamera: () => void;
}

const GRID_SIZE = 104;
const PARTICLE_COUNT = 24000;

const PLATE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec4 uSq1; // n1, m1, s1, wA
  uniform vec4 uSq2; // n2, m2, s2, wB
  uniform vec4 uSq3; // n3, m3, s3, wC
  uniform vec4 uCirc1; // k1, r1, w1, twist
  uniform vec4 uCirc2; // k2, r2, phi2, w2
  uniform vec2 uCirc3; // r3, w3
  uniform float uHarmonicMix;
  uniform float uShapeCircle;
  uniform float uExcitation;
  uniform float uPatternHeight;
  uniform float uAudioRms;
  uniform float uIsPlaying;

  varying vec2 vPlateUv;
  varying float vWaveVal;

  float besselApprox(float order, float r, float rings) {
    float z = r * rings * 3.14159265;
    float radialCore = pow(clamp(r, 0.001, 1.0), min(max(0.0, order) * 0.42, 2.2));
    float env = exp(-0.36 * r);
    float osc = cos(z - order * 0.62 - 0.52);
    return mix(radialCore * osc, osc * env, smoothstep(0.06, 0.36, r));
  }

  float evalStandingWave(vec2 p) {
    float pi = 3.14159265;

    // 3-basis Cartesian superposition for diverse square plate topologies
    float termA = cos(uSq1.x * pi * p.x) * cos(uSq1.y * pi * p.y)
      + uSq1.z * cos(uSq1.y * pi * p.x) * cos(uSq1.x * pi * p.y);
    float termB = sin(uSq2.x * pi * p.x) * cos(uSq2.y * pi * p.y)
      + uSq2.z * cos(uSq2.y * pi * p.x) * sin(uSq2.x * pi * p.y);
    float termC = cos(uSq3.x * pi * p.x) * cos(uSq3.y * pi * p.y)
      + uSq3.z * sin(uSq3.x * pi * p.x) * sin(uSq3.y * pi * p.y);
    float harmSq = cos(uSq1.x * 2.0 * pi * p.x) * cos(uSq1.y * 2.0 * pi * p.y)
      + uSq1.z * cos(uSq1.y * 2.0 * pi * p.x) * cos(uSq1.x * 2.0 * pi * p.y);

    float sq = termA * uSq1.w + termB * uSq2.w + termC * uSq3.w + harmSq * (uHarmonicMix * 0.38);

    // 3-basis Polar superposition for diverse circular membrane topologies
    float r = length(p);
    float theta = atan(p.y, p.x);
    float c1 = besselApprox(uCirc1.x, r, uCirc1.y) * cos(uCirc1.x * theta + uCirc1.w * r);
    float c2 = besselApprox(uCirc2.x, r, uCirc2.y) * cos(uCirc2.x * theta + uCirc2.z);
    float c3 = besselApprox(0.0, r, uCirc3.x);
    float cHarm = besselApprox(uCirc1.x * 2.0, r, uCirc1.y * 1.45) * cos(uCirc1.x * 2.0 * theta);

    float circ = c1 * uCirc1.z + c2 * uCirc2.w + c3 * uCirc3.y + cHarm * (uHarmonicMix * 0.34);

    return mix(sq, circ, uShapeCircle);
  }

  void main() {
    vPlateUv = uv * 2.0 - 1.0;
    float z = evalStandingWave(vPlateUv);
    vWaveVal = z;

    float activeBoost = mix(0.38, 1.0 + uAudioRms * 1.35, uIsPlaying);
    float flexAmp = 0.055 * uPatternHeight * uExcitation * activeBoost;
    float dynamicDisp = z * sin(uTime * 5.8) * 0.65 + abs(z) * 0.45;

    vec3 pos = position;
    float sqMask = smoothstep(1.0, 0.74, max(abs(vPlateUv.x), abs(vPlateUv.y)));
    float ciMask = smoothstep(1.0, 0.74, length(vPlateUv));
    float boundaryMask = mix(sqMask, ciMask, uShapeCircle);
    pos.z += dynamicDisp * flexAmp * boundaryMask;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PLATE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec4 uSq1;
  uniform vec4 uSq2;
  uniform vec4 uSq3;
  uniform vec4 uCirc1;
  uniform vec4 uCirc2;
  uniform vec2 uCirc3;
  uniform float uHarmonicMix;
  uniform float uShapeCircle;
  uniform float uShowInterference;
  uniform float uShowChladniGlow;
  uniform float uSandMode;
  uniform float uDamping;
  uniform float uExcitation;
  uniform float uPatternHeight;
  uniform float uAudioRms;
  uniform float uIsPlaying;
  uniform float uClarity;

  varying vec2 vPlateUv;
  varying float vWaveVal;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float besselApprox(float order, float r, float rings) {
    float z = r * rings * 3.14159265;
    float radialCore = pow(clamp(r, 0.001, 1.0), min(max(0.0, order) * 0.42, 2.2));
    float env = exp(-0.36 * r);
    float osc = cos(z - order * 0.62 - 0.52);
    return mix(radialCore * osc, osc * env, smoothstep(0.06, 0.36, r));
  }

  float evalField(vec2 p) {
    float pi = 3.14159265;
    float termA = cos(uSq1.x * pi * p.x) * cos(uSq1.y * pi * p.y)
      + uSq1.z * cos(uSq1.y * pi * p.x) * cos(uSq1.x * pi * p.y);
    float termB = sin(uSq2.x * pi * p.x) * cos(uSq2.y * pi * p.y)
      + uSq2.z * cos(uSq2.y * pi * p.x) * sin(uSq2.x * pi * p.y);
    float termC = cos(uSq3.x * pi * p.x) * cos(uSq3.y * pi * p.y)
      + uSq3.z * sin(uSq3.x * pi * p.x) * sin(uSq3.y * pi * p.y);
    float harmSq = cos(uSq1.x * 2.0 * pi * p.x) * cos(uSq1.y * 2.0 * pi * p.y)
      + uSq1.z * cos(uSq1.y * 2.0 * pi * p.x) * cos(uSq1.x * 2.0 * pi * p.y);

    float sq = termA * uSq1.w + termB * uSq2.w + termC * uSq3.w + harmSq * (uHarmonicMix * 0.38);

    float r = length(p);
    float theta = atan(p.y, p.x);
    float c1 = besselApprox(uCirc1.x, r, uCirc1.y) * cos(uCirc1.x * theta + uCirc1.w * r);
    float c2 = besselApprox(uCirc2.x, r, uCirc2.y) * cos(uCirc2.x * theta + uCirc2.z);
    float c3 = besselApprox(0.0, r, uCirc3.x);
    float cHarm = besselApprox(uCirc1.x * 2.0, r, uCirc1.y * 1.45) * cos(uCirc1.x * 2.0 * theta);

    float circ = c1 * uCirc1.z + c2 * uCirc2.w + c3 * uCirc3.y + cHarm * (uHarmonicMix * 0.34);

    return mix(sq, circ, uShapeCircle);
  }

  void main() {
    vec2 p = vPlateUv;
    float r = length(p);
    float boxDist = max(abs(p.x), abs(p.y));
    float shapeDist = mix(boxDist, r, uShapeCircle);
    if (shapeDist > 0.995) {
      discard;
    }

    float z = evalField(p);
    float absZ = abs(z);

    // Matte dark anodized basalt plate for physical Sand mode vs. obsidian lab plate
    vec3 obsidian = vec3(0.032, 0.042, 0.068);
    vec3 brushedSlate = vec3(0.055, 0.060, 0.072);
    float microGrain = (hash12(p * 340.0) - 0.5) * 0.018;
    float radialCenterGlow = exp(-r * r * 2.0) * 0.038;

    vec3 basePlate = mix(obsidian, brushedSlate + microGrain, uSandMode);
    basePlate += vec3(0.032, 0.045, 0.070) * radialCenterGlow;

    // Fine etched laboratory calibration reticle
    float axisLine = smoothstep(0.004, 0.0, min(abs(p.x), abs(p.y)));
    float ring1 = smoothstep(0.0032, 0.0, abs(r - 0.35));
    float ring2 = smoothstep(0.0032, 0.0, abs(r - 0.70));
    float reticle = max(axisLine * 0.32, max(ring1, ring2) * 0.25);
    basePlate += vec3(0.14, 0.22, 0.34) * reticle * mix(1.0, 0.35, uSandMode);

    // Analytical standing-wave interference fringes
    float pulse = mix(0.62, 0.85 + 0.35 * sin(uTime * 4.2) * (0.4 + uAudioRms * 1.4), uIsPlaying);
    float wavePositive = smoothstep(0.02, 1.35, z);
    float waveNegative = smoothstep(0.02, 1.35, -z);
    float phaseContour = smoothstep(0.042, 0.0, abs(fract(absZ * 3.1 - uTime * 0.18 * uIsPlaying) - 0.5));

    vec3 crestColor = vec3(0.024, 0.714, 0.831);
    vec3 troughColor = vec3(0.065, 0.265, 0.485);
    vec3 interferenceColor = crestColor * pow(wavePositive, 1.12) * (0.55 * pulse)
      + troughColor * pow(waveNegative, 1.12) * (0.48 * pulse)
      + vec3(0.15, 0.85, 0.95) * phaseContour * 0.16 * uExcitation;

    // Crisp luminous Chladni nodal line glow (hidden in pure Sand mode for realistic silica contrast)
    float nodeWidth = mix(0.095, 0.032, clamp(uDamping, 0.1, 1.0)) * (1.22 - 0.32 * uClarity);
    float nodalMask = exp(-pow(absZ / max(0.020, nodeWidth), 2.0));
    vec3 goldNode = vec3(0.96, 0.62, 0.08);
    vec3 brightCore = vec3(0.99, 0.91, 0.64);
    vec3 nodalGlow = mix(goldNode, brightCore, pow(nodalMask, 2.2)) * nodalMask * uShowChladniGlow;

    vec3 color = basePlate;
    color += interferenceColor * uShowInterference * (0.75 + 0.35 * uExcitation);
    color += nodalGlow * mix(0.88, 0.62, uShowInterference);
    // Subtle studio crest highlight proportional to 3D wave height
    float crestSheen = smoothstep(0.05, 1.2, absZ) * clamp(uPatternHeight, 0.0, 4.0) * 0.032;
    color += vec3(0.55, 0.72, 0.88) * crestSheen;

    // Subtle rim bevel shading
    float rimFade = smoothstep(0.995, 0.94, shapeDist);
    color *= mix(0.35, 1.0, rimFade);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aEnergy;
  attribute float aSize;
  attribute float aGrain;

  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uSandStyle;

  varying float vEnergy;
  varying float vGrain;

  void main() {
    vEnergy = aEnergy;
    vGrain = aGrain;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float perspective = 4.2 / max(0.8, -mvPosition.z);
    float sandSizeBoost = mix(1.0, 1.18, uSandStyle);
    gl_PointSize = clamp(aSize * sandSizeBoost * uPixelRatio * uPointScale * perspective, 1.4, 9.5);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform float uSandStyle;

  varying float vEnergy;
  varying float vGrain;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = dot(c, c);
    if (d > 0.25) discard;

    // Luminous Chladni energy particles
    float glowAlpha = exp(-d * 11.2) * uOpacity;
    vec3 settledGold = vec3(0.992, 0.867, 0.495);
    vec3 nodalAmber = vec3(0.961, 0.620, 0.043);
    vec3 agitatedCyan = vec3(0.380, 0.898, 0.965);
    vec3 glowCol = mix(mix(nodalAmber, settledGold, 0.55), agitatedCyan, clamp(vEnergy * 1.35, 0.0, 0.85));

    // Tactile matte mineral quartz / silica sand grains for physical Sand mode
    float grainEdge = smoothstep(0.24, 0.07, d) * uOpacity;
    float lightShade = 0.84 + 0.32 * clamp(0.5 - c.x - c.y, -0.5, 0.5);
    vec3 silicaLight = vec3(0.945, 0.894, 0.757); // #F1E4C1
    vec3 silicaOchre = vec3(0.765, 0.663, 0.471); // #C3A978
    vec3 silicaBouncing = vec3(0.980, 0.955, 0.880);
    vec3 sandCol = mix(silicaOchre, silicaLight, vGrain) * lightShade;
    sandCol = mix(sandCol, silicaBouncing, clamp(vEnergy * 0.7, 0.0, 0.55));

    vec3 finalCol = mix(glowCol, sandCol, uSandStyle);
    float finalAlpha = mix(glowAlpha, grainEdge * 0.92, uSandStyle);

    gl_FragColor = vec4(finalCol, finalAlpha);
  }
`;

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const CymaticCanvas = forwardRef<CymaticCanvasHandle, CymaticCanvasProps>(
  function CymaticCanvas(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    const livePropsRef = useRef(props);
    livePropsRef.current = props;

    const prevFreqRef = useRef(props.frequencyHz);
    const prevScatterRef = useRef(props.scatterSignal);
    const kineticPulseRef = useRef(0);
    const cameraTargetPresetRef = useRef<CameraPreset>(props.cameraPreset);
    const userControlledCameraRef = useRef(false);

    const apiRef = useRef<{
      capture: () => string | null;
      resetCam: () => void;
    }>({
      capture: () => null,
      resetCam: () => {},
    });

    useEffect(() => {
      const freqDiff = Math.abs(props.frequencyHz - prevFreqRef.current);
      if (freqDiff >= 6) {
        kineticPulseRef.current = Math.min(1.0, kineticPulseRef.current + 0.62);
      }
      prevFreqRef.current = props.frequencyHz;
    }, [props.frequencyHz]);

    useEffect(() => {
      if (props.scatterSignal !== prevScatterRef.current) {
        kineticPulseRef.current = 1.0;
        prevScatterRef.current = props.scatterSignal;
      }
    }, [props.scatterSignal]);

    useEffect(() => {
      cameraTargetPresetRef.current = props.cameraPreset;
      userControlledCameraRef.current = false;
    }, [props.cameraPreset]);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => apiRef.current.capture(),
      resetCamera: () => apiRef.current.resetCam(),
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);

      const canvas = renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.appendChild(canvas);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07090e);
      scene.fog = new THREE.FogExp2(0x07090e, 0.085);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(
        38,
        (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
        0.1,
        50
      );

      const topPos = new THREE.Vector3(0, 0, 3.65);
      const angledPos = new THREE.Vector3(0, -2.55, 2.55);
      camera.position.copy(livePropsRef.current.cameraPreset === 'angled' ? angledPos : topPos);
      camera.lookAt(0, 0, 0);

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 2.0;
      controls.maxDistance = 6.2;
      controls.maxPolarAngle = Math.PI * 0.85;
      controls.addEventListener('start', () => {
        userControlledCameraRef.current = true;
      });

      const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x0b0f18, 0.75);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xffe8c2, 1.4);
      keyLight.position.set(2.4, 2.8, 3.5);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
      rimLight.position.set(-2.8, -2.2, 1.8);
      scene.add(rimLight);

      const resonatorGroup = new THREE.Group();
      scene.add(resonatorGroup);

      const darkAnodizedMat = new THREE.MeshStandardMaterial({
        color: 0x111622,
        metalness: 0.78,
        roughness: 0.36,
      });
      const brassTrimMat = new THREE.MeshStandardMaterial({
        color: 0xd99b26,
        metalness: 0.92,
        roughness: 0.22,
      });
      const damperMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.25,
        roughness: 0.68,
      });

      // Square chassis frame
      const squareFrameGroup = new THREE.Group();
      const railGeoH = new THREE.BoxGeometry(2.14, 0.07, 0.06);
      const railGeoV = new THREE.BoxGeometry(0.07, 2.0, 0.06);
      const topRail = new THREE.Mesh(railGeoH, darkAnodizedMat);
      topRail.position.set(0, 1.035, -0.015);
      const botRail = new THREE.Mesh(railGeoH, darkAnodizedMat);
      botRail.position.set(0, -1.035, -0.015);
      const leftRail = new THREE.Mesh(railGeoV, darkAnodizedMat);
      leftRail.position.set(-1.035, 0, -0.015);
      const rightRail = new THREE.Mesh(railGeoV, darkAnodizedMat);
      rightRail.position.set(1.035, 0, -0.015);
      squareFrameGroup.add(topRail, botRail, leftRail, rightRail);

      const cornerGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.075, 24);
      cornerGeo.rotateX(Math.PI / 2);
      const cornerCoords: [number, number][] = [
        [-1.03, 1.03],
        [1.03, 1.03],
        [-1.03, -1.03],
        [1.03, -1.03],
      ];
      for (const [cx, cy] of cornerCoords) {
        const cap = new THREE.Mesh(cornerGeo, brassTrimMat);
        cap.position.set(cx, cy, -0.005);
        squareFrameGroup.add(cap);
      }

      const innerBrassH = new THREE.BoxGeometry(2.01, 0.012, 0.025);
      const innerBrassV = new THREE.BoxGeometry(0.012, 2.01, 0.025);
      const ibT = new THREE.Mesh(innerBrassH, brassTrimMat);
      ibT.position.set(0, 1.002, -0.002);
      const ibB = new THREE.Mesh(innerBrassH, brassTrimMat);
      ibB.position.set(0, -1.002, -0.002);
      const ibL = new THREE.Mesh(innerBrassV, brassTrimMat);
      ibL.position.set(-1.002, 0, -0.002);
      const ibR = new THREE.Mesh(innerBrassV, brassTrimMat);
      ibR.position.set(1.002, 0, -0.002);
      squareFrameGroup.add(ibT, ibB, ibL, ibR);
      resonatorGroup.add(squareFrameGroup);

      // Circular chassis frame
      const circleFrameGroup = new THREE.Group();
      const outerRingGeo = new THREE.TorusGeometry(1.035, 0.036, 18, 96);
      const outerRing = new THREE.Mesh(outerRingGeo, darkAnodizedMat);
      outerRing.position.z = -0.012;
      const innerRingGeo = new THREE.TorusGeometry(1.002, 0.01, 16, 96);
      const innerRing = new THREE.Mesh(innerRingGeo, brassTrimMat);
      innerRing.position.z = 0.002;
      circleFrameGroup.add(outerRing, innerRing);

      const lugGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.06, 16);
      lugGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, i % 2 === 0 ? brassTrimMat : damperMat);
        lug.position.set(Math.cos(angle) * 1.045, Math.sin(angle) * 1.045, -0.004);
        circleFrameGroup.add(lug);
      }
      circleFrameGroup.visible = livePropsRef.current.plateShape === 'circle';
      squareFrameGroup.visible = livePropsRef.current.plateShape === 'square';
      resonatorGroup.add(circleFrameGroup);

      // Electromagnetic acoustic driver pedestal & contact shadow
      const pedestalGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.28, 36);
      pedestalGeo.rotateX(Math.PI / 2);
      const pedestal = new THREE.Mesh(pedestalGeo, darkAnodizedMat);
      pedestal.position.set(0, 0, -0.17);
      const collarGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.04, 36);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, brassTrimMat);
      collar.position.set(0, 0, -0.06);
      resonatorGroup.add(pedestal, collar);

      const shadowCanvas = document.createElement('canvas');
      shadowCanvas.width = 256;
      shadowCanvas.height = 256;
      const sCtx = shadowCanvas.getContext('2d');
      if (sCtx) {
        const grad = sCtx.createRadialGradient(128, 128, 20, 128, 128, 128);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
        grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
        sCtx.fillStyle = grad;
        sCtx.fillRect(0, 0, 256, 256);
      }
      const shadowTex = new THREE.CanvasTexture(shadowCanvas);
      const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.75,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.position.z = -0.34;
      resonatorGroup.add(shadowPlane);

      const plateGeo = new THREE.PlaneGeometry(2.0, 2.0, 144, 144);
      const initialEigen = computeEigenState(livePropsRef.current.frequencyHz);
      const initMode = livePropsRef.current.renderMode;

      const plateUniforms = {
        uTime: { value: 0 },
        uSq1: {
          value: new THREE.Vector4(
            initialEigen.sq.n1,
            initialEigen.sq.m1,
            initialEigen.sq.s1,
            initialEigen.sq.wA
          ),
        },
        uSq2: {
          value: new THREE.Vector4(
            initialEigen.sq.n2,
            initialEigen.sq.m2,
            initialEigen.sq.s2,
            initialEigen.sq.wB
          ),
        },
        uSq3: {
          value: new THREE.Vector4(
            initialEigen.sq.n3,
            initialEigen.sq.m3,
            initialEigen.sq.s3,
            initialEigen.sq.wC
          ),
        },
        uCirc1: {
          value: new THREE.Vector4(
            initialEigen.circ.k1,
            initialEigen.circ.r1,
            initialEigen.circ.w1,
            initialEigen.circ.twist
          ),
        },
        uCirc2: {
          value: new THREE.Vector4(
            initialEigen.circ.k2,
            initialEigen.circ.r2,
            initialEigen.circ.phi2,
            initialEigen.circ.w2
          ),
        },
        uCirc3: {
          value: new THREE.Vector2(initialEigen.circ.r3, initialEigen.circ.w3),
        },
        uHarmonicMix: { value: livePropsRef.current.harmonicMix },
        uShapeCircle: { value: livePropsRef.current.plateShape === 'circle' ? 1 : 0 },
        uShowInterference: { value: initMode === 'dual' || initMode === 'interference' ? 1 : 0 },
        uShowChladniGlow: { value: initMode === 'chladni' ? 1 : initMode === 'dual' ? 0.55 : 0 },
        uSandMode: { value: initMode === 'sand' ? 1 : 0 },
        uDamping: { value: livePropsRef.current.damping },
        uExcitation: { value: livePropsRef.current.excitationGain },
        uPatternHeight: { value: livePropsRef.current.patternHeight },
        uAudioRms: { value: 0 },
        uIsPlaying: { value: livePropsRef.current.isPlaying ? 1 : 0 },
        uClarity: { value: initialEigen.resonanceClarity },
      };

      const plateMat = new THREE.ShaderMaterial({
        uniforms: plateUniforms,
        vertexShader: PLATE_VERTEX_SHADER,
        fragmentShader: PLATE_FRAGMENT_SHADER,
      });

      const plateMesh = new THREE.Mesh(plateGeo, plateMat);
      plateMesh.position.z = 0.002;
      resonatorGroup.add(plateMesh);

      // Chladni & Physical Sand GPU Particle System
      const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
      const particleVelocities = new Float32Array(PARTICLE_COUNT * 2);
      const particleEnergies = new Float32Array(PARTICLE_COUNT);
      const particleSizes = new Float32Array(PARTICLE_COUNT);
      const particleGrains = new Float32Array(PARTICLE_COUNT);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        particlePositions[i * 3] = (Math.random() * 2 - 1) * 0.96;
        particlePositions[i * 3 + 1] = (Math.random() * 2 - 1) * 0.96;
        particlePositions[i * 3 + 2] = 0.012;
        particleEnergies[i] = 0.1;
        particleSizes[i] = 1.65 + Math.random() * 1.7;
        particleGrains[i] = Math.random();
      }

      const particleGeo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(particlePositions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const energyAttr = new THREE.BufferAttribute(particleEnergies, 1);
      energyAttr.setUsage(THREE.DynamicDrawUsage);
      const sizeAttr = new THREE.BufferAttribute(particleSizes, 1);
      const grainAttr = new THREE.BufferAttribute(particleGrains, 1);

      particleGeo.setAttribute('position', posAttr);
      particleGeo.setAttribute('aEnergy', energyAttr);
      particleGeo.setAttribute('aSize', sizeAttr);
      particleGeo.setAttribute('aGrain', grainAttr);

      const particleUniforms = {
        uPixelRatio: { value: pixelRatio },
        uPointScale: { value: 1.0 },
        uOpacity: { value: initMode === 'interference' ? 0.0 : 0.94 },
        uSandStyle: { value: initMode === 'sand' ? 1.0 : 0.0 },
      };

      const particleMat = new THREE.ShaderMaterial({
        uniforms: particleUniforms,
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: initMode === 'sand' ? THREE.NormalBlending : THREE.AdditiveBlending,
      });

      const particles = new THREE.Points(particleGeo, particleMat);
      particles.frustumCulled = false;
      resonatorGroup.add(particles);

      // Separable 1D lookup arrays for fast O(GRID_SIZE) trig evaluation
      const fieldGrid = new Float32Array(GRID_SIZE * GRID_SIZE);
      const cosN1 = new Float32Array(GRID_SIZE);
      const cosM1 = new Float32Array(GRID_SIZE);
      const sinN2 = new Float32Array(GRID_SIZE);
      const cosN2 = new Float32Array(GRID_SIZE);
      const sinM2 = new Float32Array(GRID_SIZE);
      const cosM2 = new Float32Array(GRID_SIZE);
      const cosN3 = new Float32Array(GRID_SIZE);
      const cosM3 = new Float32Array(GRID_SIZE);
      const sinN3 = new Float32Array(GRID_SIZE);
      const sinM3 = new Float32Array(GRID_SIZE);
      const cosH1n = new Float32Array(GRID_SIZE);
      const cosH1m = new Float32Array(GRID_SIZE);

      const smoothSq = { ...initialEigen.sq };
      const smoothCirc = { ...initialEigen.circ };
      const smoothState = {
        harmonicMix: livePropsRef.current.harmonicMix,
        shapeCircle: livePropsRef.current.plateShape === 'circle' ? 1 : 0,
        showInterference: initMode === 'dual' || initMode === 'interference' ? 1 : 0,
        showChladniGlow: initMode === 'chladni' ? 1 : initMode === 'dual' ? 0.55 : 0,
        showParticles: initMode === 'interference' ? 0 : 1,
        sandStyle: initMode === 'sand' ? 1 : 0,
        patternHeight: livePropsRef.current.patternHeight,
        audioRms: 0,
        isPlaying: livePropsRef.current.isPlaying ? 1 : 0,
        clarity: initialEigen.resonanceClarity,
      };

      function besselApproxJs(order: number, r: number, rings: number): number {
        const z = r * rings * Math.PI;
        const clampedR = Math.min(1, Math.max(0.001, r));
        const radialCore = Math.pow(clampedR, Math.min(Math.max(0, order) * 0.42, 2.2));
        const env = Math.exp(-0.36 * r);
        const osc = Math.cos(z - order * 0.62 - 0.52);
        const t = Math.min(1, Math.max(0, (r - 0.06) / 0.3));
        const st = t * t * (3 - 2 * t);
        return radialCore * osc * (1 - st) + osc * env * st;
      }

      function rebuildFieldGrid() {
        const pi = Math.PI;
        const shapeCircle = smoothState.shapeCircle;
        const harm = smoothState.harmonicMix;

        if (shapeCircle < 0.98) {
          for (let i = 0; i < GRID_SIZE; i++) {
            const c = (i / (GRID_SIZE - 1)) * 2 - 1;
            cosN1[i] = Math.cos(smoothSq.n1 * pi * c);
            cosM1[i] = Math.cos(smoothSq.m1 * pi * c);
            sinN2[i] = Math.sin(smoothSq.n2 * pi * c);
            cosN2[i] = Math.cos(smoothSq.n2 * pi * c);
            sinM2[i] = Math.sin(smoothSq.m2 * pi * c);
            cosM2[i] = Math.cos(smoothSq.m2 * pi * c);
            cosN3[i] = Math.cos(smoothSq.n3 * pi * c);
            cosM3[i] = Math.cos(smoothSq.m3 * pi * c);
            sinN3[i] = Math.sin(smoothSq.n3 * pi * c);
            sinM3[i] = Math.sin(smoothSq.m3 * pi * c);
            cosH1n[i] = Math.cos(smoothSq.n1 * 2 * pi * c);
            cosH1m[i] = Math.cos(smoothSq.m1 * 2 * pi * c);
          }
        }

        const harmSqWeight = harm * 0.38;
        const harmCircWeight = harm * 0.34;

        for (let iy = 0; iy < GRID_SIZE; iy++) {
          const y = (iy / (GRID_SIZE - 1)) * 2 - 1;
          const rowOffset = iy * GRID_SIZE;

          for (let ix = 0; ix < GRID_SIZE; ix++) {
            const x = (ix / (GRID_SIZE - 1)) * 2 - 1;

            let sq = 0;
            if (shapeCircle < 0.98) {
              const tA = cosN1[ix] * cosM1[iy] + smoothSq.s1 * cosM1[ix] * cosN1[iy];
              const tB = sinN2[ix] * cosM2[iy] + smoothSq.s2 * cosM2[ix] * sinN2[iy];
              const tC = cosN3[ix] * cosM3[iy] + smoothSq.s3 * sinN3[ix] * sinM3[iy];
              const tH = cosH1n[ix] * cosH1m[iy] + smoothSq.s1 * cosH1m[ix] * cosH1n[iy];
              sq = tA * smoothSq.wA + tB * smoothSq.wB + tC * smoothSq.wC + tH * harmSqWeight;
            }

            let circ = 0;
            if (shapeCircle > 0.02) {
              const r = Math.sqrt(x * x + y * y);
              const theta = Math.atan2(y, x);
              const c1 =
                besselApproxJs(smoothCirc.k1, r, smoothCirc.r1) *
                Math.cos(smoothCirc.k1 * theta + smoothCirc.twist * r);
              const c2 =
                besselApproxJs(smoothCirc.k2, r, smoothCirc.r2) *
                Math.cos(smoothCirc.k2 * theta + smoothCirc.phi2);
              const c3 = besselApproxJs(0, r, smoothCirc.r3);
              const cH =
                besselApproxJs(smoothCirc.k1 * 2, r, smoothCirc.r1 * 1.45) *
                Math.cos(smoothCirc.k1 * 2 * theta);
              circ =
                c1 * smoothCirc.w1 +
                c2 * smoothCirc.w2 +
                c3 * smoothCirc.w3 +
                cH * harmCircWeight;
            }

            fieldGrid[rowOffset + ix] = sq * (1 - shapeCircle) + circ * shapeCircle;
          }
        }
      }

      let rngSeed = 133791;
      function fastRand(): number {
        rngSeed = (rngSeed * 1664525 + 1013904223) | 0;
        return ((rngSeed >>> 0) / 4294967296) - 0.5;
      }

      function smoothstepJs(edge0: number, edge1: number, x: number): number {
        const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
      }

      function stepParticles(
        dt: number,
        excitation: number,
        damping: number,
        pulseBoost: number,
        isCircle: boolean,
        patternHeight: number,
        sinWavePhase: number,
        surfaceFlexAmp: number
      ) {
        const invStep = (GRID_SIZE - 1) * 0.5;
        const maxIdx = GRID_SIZE - 2;
        const settleForce = (1.7 + damping * 2.35) * dt;
        const velDamp = Math.exp(-(7.8 + damping * 5.2) * dt);
        const jitterScale = (0.011 + excitation * 0.028 + pulseBoost * 0.085) * (1.18 - damping * 0.45);
        const halfGridSpan = 1 / (GRID_SIZE - 1);

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const idx3 = i * 3;
          const idx2 = i * 2;
          let x = particlePositions[idx3];
          let y = particlePositions[idx3 + 1];

          const gx = Math.min(maxIdx, Math.max(0, (x + 1) * invStep));
          const gy = Math.min(maxIdx, Math.max(0, (y + 1) * invStep));
          const ix = gx | 0;
          const iy = gy | 0;
          const fx = gx - ix;
          const fy = gy - iy;

          const r0 = iy * GRID_SIZE + ix;
          const r1 = r0 + GRID_SIZE;
          const z00 = fieldGrid[r0];
          const z10 = fieldGrid[r0 + 1];
          const z01 = fieldGrid[r1];
          const z11 = fieldGrid[r1 + 1];

          const z = (z00 * (1 - fx) + z10 * fx) * (1 - fy) + (z01 * (1 - fx) + z11 * fx) * fy;
          const dzdx = ((z10 - z00) * (1 - fy) + (z11 - z01) * fy) / (2 * halfGridSpan);
          const dzdy = ((z01 - z00) * (1 - fx) + (z11 - z10) * fx) / (2 * halfGridSpan);

          const fxForce = -z * dzdx * settleForce;
          const fyForce = -z * dzdy * settleForce;

          const absZ = Math.abs(z);
          const agitation = absZ * jitterScale + pulseBoost * 0.055;

          let vx = (particleVelocities[idx2] + fxForce + fastRand() * agitation) * velDamp;
          let vy = (particleVelocities[idx2 + 1] + fyForce + fastRand() * agitation) * velDamp;

          const speedSq = vx * vx + vy * vy;
          if (speedSq > 0.04) {
            const invS = 0.2 / Math.sqrt(speedSq);
            vx *= invS;
            vy *= invS;
          }

          x += vx;
          y += vy;

          if (isCircle) {
            const rSq = x * x + y * y;
            if (rSq > 0.94) {
              const r = Math.sqrt(rSq);
              const targetR = 0.94 - Math.random() * 0.08;
              x = (x / r) * targetR;
              y = (y / r) * targetR;
              vx *= -0.3;
              vy *= -0.3;
            }
          } else {
            if (x > 0.97 || x < -0.97) {
              x = Math.sign(x) * (0.96 - Math.random() * 0.04);
              vx *= -0.35;
            }
            if (y > 0.97 || y < -0.97) {
              y = Math.sign(y) * (0.96 - Math.random() * 0.04);
              vy *= -0.35;
            }
          }

          const edgeDist = isCircle ? Math.sqrt(x * x + y * y) : Math.max(Math.abs(x), Math.abs(y));
          const boundaryMask = smoothstepJs(1.0, 0.74, edgeDist);
          const plateSurfaceZ =
            (z * sinWavePhase * 0.65 + absZ * 0.45) * surfaceFlexAmp * boundaryMask;
          const bounceLift = 0.011 + Math.min(0.085, absZ * 0.017 * excitation * (0.65 + patternHeight * 0.35));

          particlePositions[idx3] = x;
          particlePositions[idx3 + 1] = y;
          particlePositions[idx3 + 2] = plateSurfaceZ + bounceLift;
          particleVelocities[idx2] = vx;
          particleVelocities[idx2 + 1] = vy;
          particleEnergies[i] = Math.min(1.0, absZ * 0.65 + pulseBoost * 0.7);
        }
      }

      rebuildFieldGrid();
      for (let step = 0; step < 36; step++) {
        stepParticles(
          0.016,
          livePropsRef.current.excitationGain,
          livePropsRef.current.damping,
          0,
          livePropsRef.current.plateShape === 'circle',
          livePropsRef.current.patternHeight,
          0,
          0.055 * livePropsRef.current.patternHeight * livePropsRef.current.excitationGain * 0.38
        );
      }
      posAttr.needsUpdate = true;
      energyAttr.needsUpdate = true;

      apiRef.current.capture = () => {
        renderer.render(scene, camera);
        return canvas.toDataURL('image/png');
      };

      apiRef.current.resetCam = () => {
        userControlledCameraRef.current = false;
      };

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth || 800;
        const h = Math.max(1, container.clientHeight || 600);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      const clock = new THREE.Clock();
      let frameId = 0;
      let disposed = false;

      const _targetCamPos = new THREE.Vector3();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        if (disposed) return;
        const rawDelta = clock.getDelta();
        const dt = Math.min(0.05, Math.max(0.004, rawDelta));
        const elapsed = clock.elapsedTime;

        const current = livePropsRef.current;
        const targetEigen = computeEigenState(current.frequencyHz);
        const rms = current.getAudioRms();
        const dampRate = prefersReducedMotion ? 16 : 7.8;

        // Smoothly damp 3-basis square eigenmode profile
        smoothSq.n1 = THREE.MathUtils.damp(smoothSq.n1, targetEigen.sq.n1, dampRate, dt);
        smoothSq.m1 = THREE.MathUtils.damp(smoothSq.m1, targetEigen.sq.m1, dampRate, dt);
        smoothSq.s1 = THREE.MathUtils.damp(smoothSq.s1, targetEigen.sq.s1, dampRate, dt);
        smoothSq.wA = THREE.MathUtils.damp(smoothSq.wA, targetEigen.sq.wA, dampRate, dt);

        smoothSq.n2 = THREE.MathUtils.damp(smoothSq.n2, targetEigen.sq.n2, dampRate, dt);
        smoothSq.m2 = THREE.MathUtils.damp(smoothSq.m2, targetEigen.sq.m2, dampRate, dt);
        smoothSq.s2 = THREE.MathUtils.damp(smoothSq.s2, targetEigen.sq.s2, dampRate, dt);
        smoothSq.wB = THREE.MathUtils.damp(smoothSq.wB, targetEigen.sq.wB, dampRate, dt);

        smoothSq.n3 = THREE.MathUtils.damp(smoothSq.n3, targetEigen.sq.n3, dampRate, dt);
        smoothSq.m3 = THREE.MathUtils.damp(smoothSq.m3, targetEigen.sq.m3, dampRate, dt);
        smoothSq.s3 = THREE.MathUtils.damp(smoothSq.s3, targetEigen.sq.s3, dampRate, dt);
        smoothSq.wC = THREE.MathUtils.damp(smoothSq.wC, targetEigen.sq.wC, dampRate, dt);

        // Smoothly damp 3-basis polar circular profile (keep k1/k2 integer so there is no theta=pi seam)
        smoothCirc.k1 = targetEigen.circ.k1;
        smoothCirc.r1 = THREE.MathUtils.damp(smoothCirc.r1, targetEigen.circ.r1, dampRate, dt);
        smoothCirc.w1 = THREE.MathUtils.damp(smoothCirc.w1, targetEigen.circ.w1, dampRate, dt);
        smoothCirc.twist = THREE.MathUtils.damp(smoothCirc.twist, targetEigen.circ.twist, dampRate, dt);

        smoothCirc.k2 = targetEigen.circ.k2;
        smoothCirc.r2 = THREE.MathUtils.damp(smoothCirc.r2, targetEigen.circ.r2, dampRate, dt);
        smoothCirc.phi2 = THREE.MathUtils.damp(smoothCirc.phi2, targetEigen.circ.phi2, dampRate, dt);
        smoothCirc.w2 = THREE.MathUtils.damp(smoothCirc.w2, targetEigen.circ.w2, dampRate, dt);

        smoothCirc.r3 = THREE.MathUtils.damp(smoothCirc.r3, targetEigen.circ.r3, dampRate, dt);
        smoothCirc.w3 = THREE.MathUtils.damp(smoothCirc.w3, targetEigen.circ.w3, dampRate, dt);

        smoothState.harmonicMix = THREE.MathUtils.damp(smoothState.harmonicMix, current.harmonicMix, 9, dt);
        smoothState.shapeCircle = THREE.MathUtils.damp(
          smoothState.shapeCircle,
          current.plateShape === 'circle' ? 1 : 0,
          10,
          dt
        );

        const targetInterference =
          current.renderMode === 'dual' || current.renderMode === 'interference' ? 1 : 0;
        const targetChladniGlow =
          current.renderMode === 'chladni' ? 1 : current.renderMode === 'dual' ? 0.55 : 0;
        const targetParticles = current.renderMode === 'interference' ? 0 : 1;
        const targetSandStyle = current.renderMode === 'sand' ? 1 : 0;

        smoothState.showInterference = THREE.MathUtils.damp(smoothState.showInterference, targetInterference, 10, dt);
        smoothState.showChladniGlow = THREE.MathUtils.damp(smoothState.showChladniGlow, targetChladniGlow, 10, dt);
        smoothState.showParticles = THREE.MathUtils.damp(smoothState.showParticles, targetParticles, 10, dt);
        smoothState.sandStyle = THREE.MathUtils.damp(smoothState.sandStyle, targetSandStyle, 10, dt);
        smoothState.patternHeight = THREE.MathUtils.damp(
          smoothState.patternHeight,
          current.patternHeight,
          9,
          dt
        );
        smoothState.audioRms = THREE.MathUtils.damp(smoothState.audioRms, rms, 12, dt);
        smoothState.isPlaying = THREE.MathUtils.damp(smoothState.isPlaying, current.isPlaying ? 1 : 0, 8, dt);
        smoothState.clarity = THREE.MathUtils.damp(smoothState.clarity, targetEigen.resonanceClarity, 8, dt);

        const desiredBlending = current.renderMode === 'sand' ? THREE.NormalBlending : THREE.AdditiveBlending;
        if (particleMat.blending !== desiredBlending) {
          particleMat.blending = desiredBlending;
          particleMat.needsUpdate = true;
        }

        squareFrameGroup.visible = smoothState.shapeCircle < 0.5;
        circleFrameGroup.visible = smoothState.shapeCircle >= 0.5;

        if (kineticPulseRef.current > 0.001) {
          kineticPulseRef.current = THREE.MathUtils.damp(kineticPulseRef.current, 0, 4.5, dt);
        } else {
          kineticPulseRef.current = 0;
        }

        if (kineticPulseRef.current > 0.72) {
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            if (Math.random() < 0.14) {
              particleVelocities[i * 2] += (Math.random() - 0.5) * 0.065;
              particleVelocities[i * 2 + 1] += (Math.random() - 0.5) * 0.065;
            }
          }
        }

        const shaderTime = prefersReducedMotion ? 0 : elapsed;
        plateUniforms.uTime.value = shaderTime;
        plateUniforms.uSq1.value.set(smoothSq.n1, smoothSq.m1, smoothSq.s1, smoothSq.wA);
        plateUniforms.uSq2.value.set(smoothSq.n2, smoothSq.m2, smoothSq.s2, smoothSq.wB);
        plateUniforms.uSq3.value.set(smoothSq.n3, smoothSq.m3, smoothSq.s3, smoothSq.wC);
        plateUniforms.uCirc1.value.set(smoothCirc.k1, smoothCirc.r1, smoothCirc.w1, smoothCirc.twist);
        plateUniforms.uCirc2.value.set(smoothCirc.k2, smoothCirc.r2, smoothCirc.phi2, smoothCirc.w2);
        plateUniforms.uCirc3.value.set(smoothCirc.r3, smoothCirc.w3);

        plateUniforms.uHarmonicMix.value = smoothState.harmonicMix;
        plateUniforms.uShapeCircle.value = smoothState.shapeCircle;
        plateUniforms.uShowInterference.value = smoothState.showInterference;
        plateUniforms.uShowChladniGlow.value = smoothState.showChladniGlow;
        plateUniforms.uSandMode.value = smoothState.sandStyle;
        plateUniforms.uDamping.value = current.damping;
        plateUniforms.uExcitation.value = current.excitationGain;
        plateUniforms.uPatternHeight.value = smoothState.patternHeight;
        plateUniforms.uAudioRms.value = smoothState.audioRms;
        plateUniforms.uIsPlaying.value = smoothState.isPlaying;
        plateUniforms.uClarity.value = smoothState.clarity;

        particleUniforms.uOpacity.value = smoothState.showParticles * 0.94;
        particleUniforms.uSandStyle.value = smoothState.sandStyle;

        if (smoothState.showParticles > 0.02) {
          rebuildFieldGrid();
          const activeExcitation =
            current.excitationGain * (current.isPlaying ? 0.95 + smoothState.audioRms * 1.45 : 0.35);
          const shaderActiveBoost =
            0.38 * (1 - smoothState.isPlaying) + (1.0 + smoothState.audioRms * 1.35) * smoothState.isPlaying;
          const surfaceFlexAmp =
            0.055 * smoothState.patternHeight * current.excitationGain * shaderActiveBoost;
          stepParticles(
            prefersReducedMotion ? 0.01 : dt,
            activeExcitation,
            current.damping,
            prefersReducedMotion ? 0 : kineticPulseRef.current,
            smoothState.shapeCircle >= 0.5,
            smoothState.patternHeight,
            Math.sin(shaderTime * 5.8),
            surfaceFlexAmp
          );
          posAttr.needsUpdate = true;
          energyAttr.needsUpdate = true;
        }

        if (!userControlledCameraRef.current) {
          const preset = cameraTargetPresetRef.current;
          _targetCamPos.copy(preset === 'angled' ? angledPos : topPos);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 6, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 6, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 6, dt);
          controls.target.set(
            THREE.MathUtils.damp(controls.target.x, 0, 6, dt),
            THREE.MathUtils.damp(controls.target.y, 0, 6, dt),
            THREE.MathUtils.damp(controls.target.z, 0, 6, dt)
          );
        }

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      if (isSoftwareGl) {
        renderer.render(scene, camera);
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);

        controls.dispose();
        plateGeo.dispose();
        plateMat.dispose();
        particleGeo.dispose();
        particleMat.dispose();
        railGeoH.dispose();
        railGeoV.dispose();
        cornerGeo.dispose();
        innerBrassH.dispose();
        innerBrassV.dispose();
        outerRingGeo.dispose();
        innerRingGeo.dispose();
        lugGeo.dispose();
        pedestalGeo.dispose();
        collarGeo.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        darkAnodizedMat.dispose();
        brassTrimMat.dispose();
        damperMat.dispose();
        envTex.dispose();
        renderer.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#07090E] p-8 text-center">
          <div className="max-w-md border border-slate-800 bg-[#101521] p-6">
            <h3 className="text-lg font-semibold text-slate-100">WebGL Rendering Unavailable</h3>
            <p className="mt-2 text-sm text-slate-400">
              Your browser environment does not currently expose a WebGL context. Audio synthesis
              and frequency controls remain active.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#07090E]">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        {contextLost && (
          <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#07090E]/90">
            <div className="border border-slate-800 bg-[#101521] px-6 py-4 text-center">
              <p className="text-sm font-medium text-amber-300">
                WebGL context interrupted. Restoring resonator surface...
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
