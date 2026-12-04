import type {
  CameraKeyframe,
  CanvasElement,
  Keyframe3D,
  KeyframeEasing,
  Scene,
  Scene3DConfig,
  SceneCameraConfig,
} from '../types/studio';

export interface EvaluatedElementState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
  opacity: number;
}

export interface Evaluated3DState {
  rotationXDeg: number;
  rotationYDeg: number;
  scale: number;
  posX: number;
  posY: number;
}

export interface EvaluatedCameraState {
  x: number; // pan percentage
  y: number; // pan percentage
  zoom: number;
  rotationDeg: number;
}

function cubicBezier(t: number, p1x: number, p1y: number, p2x: number, p2y: number): number {
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * p1y;
  const by = 3 * (p2y - p1y) - cy;
  const ay = 1 - cy - by;

  // 4 iterations of Newton-Raphson for t -> u
  let u = t;
  for (let i = 0; i < 4; i += 1) {
    const xEst = ((ax * u + bx) * u + cx) * u - t;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dx) < 1e-5) break;
    u = Math.max(0, Math.min(1, u - xEst / dx));
  }
  return ((ay * u + by) * u + cy) * u;
}

export function applyEasing(
  t: number,
  easing: KeyframeEasing,
  bezierPoints?: [number, number, number, number]
): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'bezier' && bezierPoints) {
    return cubicBezier(
      clamped,
      bezierPoints[0],
      bezierPoints[1],
      bezierPoints[2],
      bezierPoints[3]
    );
  }
  if (easing === 'easeInOut') {
    return clamped < 0.5
      ? 2 * clamped * clamped
      : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
  }
  if (easing === 'easeOut') {
    return 1 - Math.pow(1 - clamped, 3);
  }
  return clamped;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function evaluateElementAtTime(
  element: CanvasElement,
  localTimeSec: number
): EvaluatedElementState {
  if (element.hidden) {
    return {
      visible: false,
      x: element.x,
      y: element.y,
      scale: 1,
      rotationDeg: element.rotationDeg,
      opacity: 0,
    };
  }

  const start = element.startTimeSec;
  const end = start + Math.max(0.2, element.durationSec);

  if (localTimeSec < start || localTimeSec > end) {
    return {
      visible: false,
      x: element.x,
      y: element.y,
      scale: 1,
      rotationDeg: element.rotationDeg,
      opacity: 0,
    };
  }

  const keyframes = [...(element.keyframes ?? [])].sort(
    (a, b) => a.timeSec - b.timeSec
  );

  if (keyframes.length === 0) {
    return {
      visible: true,
      x: element.x,
      y: element.y,
      scale: 1,
      rotationDeg: element.rotationDeg,
      opacity: element.opacity,
    };
  }

  const relTime = Math.max(0, localTimeSec - start);

  if (relTime <= keyframes[0].timeSec) {
    const k = keyframes[0];
    return {
      visible: true,
      x: k.x,
      y: k.y,
      scale: k.scale,
      rotationDeg: k.rotationDeg,
      opacity: k.opacity,
    };
  }

  const last = keyframes[keyframes.length - 1];
  if (relTime >= last.timeSec) {
    return {
      visible: true,
      x: last.x,
      y: last.y,
      scale: last.scale,
      rotationDeg: last.rotationDeg,
      opacity: last.opacity,
    };
  }

  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (relTime >= a.timeSec && relTime <= b.timeSec) {
      const span = Math.max(0.0001, b.timeSec - a.timeSec);
      const rawT = (relTime - a.timeSec) / span;
      const eased = applyEasing(
        rawT,
        b.easing || a.easing || 'linear',
        b.bezierControlPoints ?? a.bezierControlPoints
      );
      return {
        visible: true,
        x: lerp(a.x, b.x, eased),
        y: lerp(a.y, b.y, eased),
        scale: lerp(a.scale, b.scale, eased),
        rotationDeg: lerp(a.rotationDeg, b.rotationDeg, eased),
        opacity: lerp(a.opacity, b.opacity, eased),
      };
    }
  }

  return {
    visible: true,
    x: element.x,
    y: element.y,
    scale: 1,
    rotationDeg: element.rotationDeg,
    opacity: element.opacity,
  };
}

export function evaluate3DAtTime(
  config: Scene3DConfig,
  localTimeSec: number
): Evaluated3DState {
  const kfs: Keyframe3D[] = [...(config.keyframes ?? [])].sort(
    (a, b) => a.timeSec - b.timeSec
  );

  const orbitDeg = (config.orbitSpeed * localTimeSec * 180) / Math.PI;

  if (kfs.length === 0) {
    return {
      rotationXDeg: 14,
      rotationYDeg: orbitDeg,
      scale: config.scale,
      posX: config.offsetX,
      posY: config.offsetY,
    };
  }

  if (localTimeSec <= kfs[0].timeSec) {
    const k = kfs[0];
    return {
      rotationXDeg: k.rotationXDeg,
      rotationYDeg: k.rotationYDeg + orbitDeg,
      scale: k.scale,
      posX: k.posX,
      posY: k.posY,
    };
  }

  const last = kfs[kfs.length - 1];
  if (localTimeSec >= last.timeSec) {
    return {
      rotationXDeg: last.rotationXDeg,
      rotationYDeg: last.rotationYDeg + orbitDeg,
      scale: last.scale,
      posX: last.posX,
      posY: last.posY,
    };
  }

  for (let i = 0; i < kfs.length - 1; i += 1) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTimeSec >= a.timeSec && localTimeSec <= b.timeSec) {
      const span = Math.max(0.0001, b.timeSec - a.timeSec);
      const t = applyEasing((localTimeSec - a.timeSec) / span, 'easeInOut');
      return {
        rotationXDeg: lerp(a.rotationXDeg, b.rotationXDeg, t),
        rotationYDeg: lerp(a.rotationYDeg, b.rotationYDeg, t) + orbitDeg,
        scale: lerp(a.scale, b.scale, t),
        posX: lerp(a.posX, b.posX, t),
        posY: lerp(a.posY, b.posY, t),
      };
    }
  }

  return {
    rotationXDeg: 14,
    rotationYDeg: orbitDeg,
    scale: config.scale,
    posX: config.offsetX,
    posY: config.offsetY,
  };
}

export function evaluateCameraAtTime(
  camera: SceneCameraConfig | undefined,
  localTimeSec: number,
  scene?: Pick<Scene, 'characters'>
): EvaluatedCameraState {
  let state: EvaluatedCameraState = { x: 0, y: 0, zoom: 1, rotationDeg: 0 };

  const kfs: CameraKeyframe[] = [...(camera?.keyframes ?? [])].sort(
    (a, b) => a.timeSec - b.timeSec
  );

  if (kfs.length > 0) {
    if (localTimeSec <= kfs[0].timeSec) {
      state = {
        x: kfs[0].x,
        y: kfs[0].y,
        zoom: kfs[0].zoom,
        rotationDeg: kfs[0].rotationDeg,
      };
    } else if (localTimeSec >= kfs[kfs.length - 1].timeSec) {
      const last = kfs[kfs.length - 1];
      state = { x: last.x, y: last.y, zoom: last.zoom, rotationDeg: last.rotationDeg };
    } else {
      for (let i = 0; i < kfs.length - 1; i += 1) {
        const a = kfs[i];
        const b = kfs[i + 1];
        if (localTimeSec >= a.timeSec && localTimeSec <= b.timeSec) {
          const span = Math.max(0.0001, b.timeSec - a.timeSec);
          const t = applyEasing((localTimeSec - a.timeSec) / span, b.easing || 'easeInOut');
          state = {
            x: lerp(a.x, b.x, t),
            y: lerp(a.y, b.y, t),
            zoom: lerp(a.zoom, b.zoom, t),
            rotationDeg: lerp(a.rotationDeg, b.rotationDeg, t),
          };
          break;
        }
      }
    }
  }

  // Optional character target follow
  if (camera?.followCharacterId && scene?.characters) {
    const target = scene.characters.find((c) => c.id === camera.followCharacterId);
    if (target) {
      state = {
        ...state,
        x: state.x + (50 - target.x) * 0.45,
        y: state.y + (55 - target.y) * 0.35,
      };
    }
  }

  // Optional deterministic micro camera shake
  if (camera?.shakeIntensity && camera.shakeIntensity > 0.01) {
    const s = camera.shakeIntensity;
    state = {
      ...state,
      x: state.x + Math.sin(localTimeSec * 29) * s * 1.4,
      y: state.y + Math.cos(localTimeSec * 37) * s * 1.1,
    };
  }

  return state;
}

export function cloneKeyframesWithNewIds(
  keyframes: CanvasElement['keyframes'],
  makeId: () => string
): CanvasElement['keyframes'] {
  return keyframes.map((k) => ({ ...k, id: makeId() }));
}
