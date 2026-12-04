import type {
  CharacterActionId,
  CharacterBoneKeyframe,
  FacialExpressionId,
  JointPose,
  MouthVisemeId,
  StageCharacterInstance,
} from '../types/studio';
import { NEUTRAL_JOINT_POSE } from './characterLibrary';

export interface EvaluatedCharacterState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  flipX: boolean;
  pose: JointPose;
  expression: FacialExpressionId;
  viseme: MouthVisemeId;
  blinkClosed: boolean;
  activeAction: CharacterActionId;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function interpolateJointPoses(a: JointPose, b: JointPose, t: number): JointPose {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    torsoLeanDeg: lerp(a.torsoLeanDeg, b.torsoLeanDeg, clamped),
    torsoBouncePx: lerp(a.torsoBouncePx, b.torsoBouncePx, clamped),
    headTiltDeg: lerp(a.headTiltDeg, b.headTiltDeg, clamped),
    leftShoulderDeg: lerp(a.leftShoulderDeg, b.leftShoulderDeg, clamped),
    leftElbowDeg: lerp(a.leftElbowDeg, b.leftElbowDeg, clamped),
    rightShoulderDeg: lerp(a.rightShoulderDeg, b.rightShoulderDeg, clamped),
    rightElbowDeg: lerp(a.rightElbowDeg, b.rightElbowDeg, clamped),
    leftHipDeg: lerp(a.leftHipDeg, b.leftHipDeg, clamped),
    leftKneeDeg: lerp(a.leftKneeDeg, b.leftKneeDeg, clamped),
    rightHipDeg: lerp(a.rightHipDeg, b.rightHipDeg, clamped),
    rightKneeDeg: lerp(a.rightKneeDeg, b.rightKneeDeg, clamped),
    offsetY: lerp(a.offsetY, b.offsetY, clamped),
  };
}

export function computeProceduralActionPose(
  action: CharacterActionId,
  localTimeSec: number,
  speedMultiplier: number = 1
): JointPose {
  const t = Math.max(0, localTimeSec) * Math.max(0.25, speedMultiplier);

  switch (action) {
    case 'idle': {
      const breathe = Math.sin(t * 2.2);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoBouncePx: breathe * 1.5,
        headTiltDeg: Math.sin(t * 1.1) * 2.5,
        leftShoulderDeg: 16 + breathe * 2,
        rightShoulderDeg: -16 - breathe * 2,
      };
    }

    case 'walk': {
      const cycle = t * 5.2;
      const swing = Math.sin(cycle);
      const liftL = Math.max(0, -Math.cos(cycle));
      const liftR = Math.max(0, Math.cos(cycle));
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: 5,
        torsoBouncePx: Math.abs(Math.sin(cycle)) * -4,
        headTiltDeg: Math.sin(cycle * 2) * 2,
        leftShoulderDeg: -swing * 28,
        leftElbowDeg: 18 + Math.max(0, swing) * 14,
        rightShoulderDeg: swing * 28,
        rightElbowDeg: -18 - Math.max(0, -swing) * 14,
        leftHipDeg: swing * 28,
        leftKneeDeg: liftL * 26,
        rightHipDeg: -swing * 28,
        rightKneeDeg: liftR * 26,
      };
    }

    case 'run': {
      const cycle = t * 9.5;
      const swing = Math.sin(cycle);
      const liftL = Math.max(0, -Math.cos(cycle));
      const liftR = Math.max(0, Math.cos(cycle));
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: 14,
        torsoBouncePx: Math.abs(Math.sin(cycle)) * -8,
        headTiltDeg: -4,
        leftShoulderDeg: -swing * 48,
        leftElbowDeg: 65,
        rightShoulderDeg: swing * 48,
        rightElbowDeg: -65,
        leftHipDeg: swing * 44,
        leftKneeDeg: liftL * 48,
        rightHipDeg: -swing * 44,
        rightKneeDeg: liftR * 48,
        offsetY: -Math.abs(Math.sin(cycle)) * 6,
      };
    }

    case 'jump': {
      const cycle = (t * 2.2) % Math.PI;
      const air = Math.sin(cycle);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: -4,
        torsoBouncePx: -air * 4,
        headTiltDeg: -6 * air,
        leftShoulderDeg: 120 * air + 20,
        leftElbowDeg: 25,
        rightShoulderDeg: -120 * air - 20,
        rightElbowDeg: -25,
        leftHipDeg: -22 * air,
        leftKneeDeg: 38 * air,
        rightHipDeg: 22 * air,
        rightKneeDeg: 38 * air,
        offsetY: -air * 36,
      };
    }

    case 'sit': {
      const sway = Math.sin(t * 1.6);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: -4,
        headTiltDeg: sway * 3,
        leftShoulderDeg: 24,
        leftElbowDeg: 52,
        rightShoulderDeg: -24,
        rightElbowDeg: -52,
        leftHipDeg: -82,
        leftKneeDeg: 84,
        rightHipDeg: -78,
        rightKneeDeg: 82,
        offsetY: 16,
      };
    }

    case 'wave': {
      const waveOsc = Math.sin(t * 7.5);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: -4,
        headTiltDeg: 6 + waveOsc * 3,
        leftShoulderDeg: 18,
        leftElbowDeg: 18,
        rightShoulderDeg: -135 + waveOsc * 14,
        rightElbowDeg: -45 - waveOsc * 22,
      };
    }

    case 'point': {
      const pulse = Math.sin(t * 3.5);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: 6,
        headTiltDeg: -4,
        leftShoulderDeg: 22,
        leftElbowDeg: 20,
        rightShoulderDeg: -92 + pulse * 4,
        rightElbowDeg: -8,
      };
    }

    case 'explain': {
      const g1 = Math.sin(t * 3.4);
      const g2 = Math.cos(t * 2.5);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoBouncePx: Math.sin(t * 2.5) * 1.5,
        headTiltDeg: g2 * 5,
        leftShoulderDeg: 45 + g1 * 18,
        leftElbowDeg: 58 + g2 * 14,
        rightShoulderDeg: -52 + g2 * 20,
        rightElbowDeg: -62 - g1 * 16,
      };
    }

    case 'laugh': {
      const chuck = Math.sin(t * 11);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: -8 + chuck * 3,
        torsoBouncePx: Math.abs(chuck) * -4,
        headTiltDeg: -10 + chuck * 5,
        leftShoulderDeg: 38 + chuck * 8,
        leftElbowDeg: 75,
        rightShoulderDeg: -38 - chuck * 8,
        rightElbowDeg: -75,
      };
    }

    case 'think': {
      const ponder = Math.sin(t * 1.8);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: 3,
        headTiltDeg: 11 + ponder * 2,
        leftShoulderDeg: 18,
        leftElbowDeg: 26,
        rightShoulderDeg: -64,
        rightElbowDeg: -115,
      };
    }

    case 'surprised': {
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: -7,
        headTiltDeg: -6,
        leftShoulderDeg: 95,
        leftElbowDeg: 38,
        rightShoulderDeg: -95,
        rightElbowDeg: -38,
        offsetY: -5,
      };
    }

    case 'sad': {
      const sigh = Math.sin(t * 1.5);
      return {
        ...NEUTRAL_JOINT_POSE,
        torsoLeanDeg: 11,
        torsoBouncePx: sigh * 1.2,
        headTiltDeg: 16,
        leftShoulderDeg: 8,
        leftElbowDeg: 8,
        rightShoulderDeg: -8,
        rightElbowDeg: -8,
      };
    }
  }
}

export function resolveVisemeFromText(
  narrationText: string,
  localTimeSec: number,
  sceneDurationSec: number
): MouthVisemeId {
  const clean = narrationText.trim();
  if (!clean) return 'closed';
  const progress = Math.max(0, Math.min(1, localTimeSec / Math.max(1, sceneDurationSec)));
  const wordIndex = Math.floor(progress * Math.max(4, clean.split(/\s+/).length * 2.2));
  const charPos = Math.floor((localTimeSec * 11) % clean.length);
  const ch = clean[charPos] || ' ';
  if (/\s|[.,،؛!؟]/.test(ch) && wordIndex % 5 === 0) return 'closed';
  if (/[اأإآىaAeEَ]/.test(ch)) return 'aa';
  if (/[يوoOuUwWُ]/.test(ch)) return 'oo';
  if (/[يeEiIyYِ]/.test(ch)) return 'ee';
  if (/[بمبmMbBpP]/.test(ch)) return 'mbp';
  if (/[فvVfF]/.test(ch)) return 'fv';
  const cycle: MouthVisemeId[] = ['aa', 'ee', 'oo', 'mbp', 'aa', 'closed'];
  return cycle[Math.floor(localTimeSec * 9) % cycle.length];
}

export function resolveVisemeFromAudioEnvelope(
  envelope: number[] | undefined,
  localTimeSec: number,
  sampleRateHz: number = 12
): MouthVisemeId | null {
  if (!envelope || envelope.length === 0) return null;
  const idx = Math.floor(Math.max(0, localTimeSec) * sampleRateHz);
  if (idx >= envelope.length) return 'closed';
  const amp = envelope[idx];
  if (amp < 0.08) return 'closed';
  if (amp < 0.22) return 'mbp';
  if (amp < 0.45) return 'ee';
  if (amp < 0.7) return 'oo';
  return 'aa';
}

export function evaluateCharacterAtTime(
  character: StageCharacterInstance,
  localTimeSec: number,
  options?: {
    sceneDurationSec?: number;
    narrationText?: string;
    hasSceneAudio?: boolean;
    enableAutoBlink?: boolean;
  }
): EvaluatedCharacterState {
  if (character.hidden) {
    return {
      visible: false,
      x: character.x,
      y: character.y,
      scale: character.scale,
      flipX: character.flipX,
      pose: NEUTRAL_JOINT_POSE,
      expression: character.defaultExpression,
      viseme: 'closed',
      blinkClosed: false,
      activeAction: character.defaultAction,
    };
  }

  // 1. Resolve spatial & bone keyframe interpolation if present
  let x = character.x;
  let y = character.y;
  let scale = character.scale;
  let flipX = character.flipX;
  let keyframePose: JointPose | null = null;
  let expression: FacialExpressionId = character.defaultExpression;

  const kfs: CharacterBoneKeyframe[] = [...(character.keyframes ?? [])].sort(
    (a, b) => a.timeSec - b.timeSec
  );

  if (kfs.length > 0) {
    if (localTimeSec <= kfs[0].timeSec) {
      x = kfs[0].x;
      y = kfs[0].y;
      scale = kfs[0].scale;
      flipX = kfs[0].flipX;
      expression = kfs[0].expression;
      keyframePose = kfs[0].pose;
    } else if (localTimeSec >= kfs[kfs.length - 1].timeSec) {
      const last = kfs[kfs.length - 1];
      x = last.x;
      y = last.y;
      scale = last.scale;
      flipX = last.flipX;
      expression = last.expression;
      keyframePose = last.pose;
    } else {
      for (let i = 0; i < kfs.length - 1; i += 1) {
        const a = kfs[i];
        const b = kfs[i + 1];
        if (localTimeSec >= a.timeSec && localTimeSec <= b.timeSec) {
          const t = (localTimeSec - a.timeSec) / Math.max(0.001, b.timeSec - a.timeSec);
          x = lerp(a.x, b.x, t);
          y = lerp(a.y, b.y, t);
          scale = lerp(a.scale, b.scale, t);
          flipX = t < 0.5 ? a.flipX : b.flipX;
          expression = t < 0.5 ? a.expression : b.expression;
          keyframePose = interpolateJointPoses(a.pose, b.pose, t);
          break;
        }
      }
    }
  }

  // 2. Active action clip + smooth cross-fade blending (0.3s transition blend)
  const clips = [...(character.actionClips ?? [])].sort((a, b) => a.startSec - b.startSec);
  let activeAction: CharacterActionId = character.defaultAction;
  let proceduralPose = computeProceduralActionPose(activeAction, localTimeSec, 1);

  const activeClip = clips.find(
    (c) => localTimeSec >= c.startSec && localTimeSec <= c.endSec
  );
  if (activeClip) {
    activeAction = activeClip.action;
    if (activeClip.expression) expression = activeClip.expression;
    proceduralPose = computeProceduralActionPose(
      activeClip.action,
      localTimeSec - activeClip.startSec,
      activeClip.speedMultiplier ?? 1
    );
    // Smooth blend from default or previous clip over first 0.3s
    const sinceStart = localTimeSec - activeClip.startSec;
    const blendWindow = 0.3;
    if (sinceStart < blendWindow && sinceStart >= 0) {
      const prevClip = [...clips]
        .reverse()
        .find((c) => c.id !== activeClip.id && c.endSec <= activeClip.startSec + 0.05);
      const prevPose = prevClip
        ? computeProceduralActionPose(
            prevClip.action,
            activeClip.startSec - prevClip.startSec,
            prevClip.speedMultiplier ?? 1
          )
        : computeProceduralActionPose(character.defaultAction, localTimeSec, 1);
      proceduralPose = interpolateJointPoses(prevPose, proceduralPose, sinceStart / blendWindow);
    }
  }

  // Merge manual joint offsets / keyframe pose
  let finalPose = keyframePose
    ? interpolateJointPoses(proceduralPose, keyframePose, 0.7)
    : proceduralPose;
  if (character.manualPose) {
    finalPose = { ...finalPose, ...character.manualPose };
  }

  // 3. Natural eye blink every ~3.4 seconds
  const blinkCycle = (localTimeSec + (character.x % 7) * 0.3) % 3.4;
  const blinkClosed =
    options?.enableAutoBlink !== false && blinkCycle >= 3.22 && blinkCycle <= 3.36;

  // 4. Lip-sync viseme resolution (real audio envelope takes priority, else narration text cadence)
  let viseme: MouthVisemeId = 'closed';
  if (character.lipSyncEnabled) {
    const envViseme = resolveVisemeFromAudioEnvelope(
      character.audioAmplitudeEnvelope,
      localTimeSec
    );
    if (envViseme) {
      viseme = envViseme;
    } else if (
      (options?.narrationText && options.narrationText.trim().length > 0) ||
      options?.hasSceneAudio ||
      activeAction === 'explain' ||
      expression === 'speaking'
    ) {
      viseme = resolveVisemeFromText(
        options?.narrationText || 'شرح تعليمي مستمر للدرس',
        localTimeSec,
        options?.sceneDurationSec ?? 8
      );
    }
  }

  return {
    visible: true,
    x,
    y,
    scale,
    flipX,
    pose: finalPose,
    expression,
    viseme,
    blinkClosed,
    activeAction,
  };
}

export function cloneActionClipsWithNewIds(
  clips: StageCharacterInstance['actionClips'],
  makeId: () => string
): StageCharacterInstance['actionClips'] {
  return clips.map((c) => ({ ...c, id: makeId() }));
}
