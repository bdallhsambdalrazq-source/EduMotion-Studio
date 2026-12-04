import type { StageCharacterInstance } from '../types/studio';
import { evaluateCharacterAtTime } from './characterAnimation';

const customCharImageCache = new Map<string, HTMLImageElement>();
function getCachedCustomImage(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = customCharImageCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    customCharImageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawRoundedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fillColor: string,
  strokeColor: string = 'rgba(15, 23, 42, 0.45)'
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = thickness + 2.5;
  ctx.strokeStyle = strokeColor;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.lineWidth = thickness;
  ctx.strokeStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function renderCharacter2D(
  ctx: CanvasRenderingContext2D,
  stageWidth: number,
  stageHeight: number,
  character: StageCharacterInstance,
  localTimeSec: number,
  options?: {
    sceneDurationSec?: number;
    narrationText?: string;
    hasSceneAudio?: boolean;
    enableAutoBlink?: boolean;
    isSelected?: boolean;
  }
): void {
  const evalState = evaluateCharacterAtTime(character, localTimeSec, options);
  if (!evalState.visible) return;

  const { appearance } = character;
  const pose = evalState.pose;
  const hScale = appearance.heightScale ?? 1;
  const wScale = appearance.widthScale ?? 1;

  // Base character pixel unit proportional to stage height (~29% of stage height at scale 1)
  const unit = (stageHeight * 0.28 * evalState.scale * hScale) / 140;
  const cx = (evalState.x / 100) * stageWidth;
  const footY = (evalState.y / 100) * stageHeight + pose.offsetY * unit;

  ctx.save();
  ctx.translate(cx, footY);

  // Soft ground contact shadow
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 4 * unit, 28 * unit * wScale, 7 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (evalState.flipX) {
    ctx.scale(-1, 1);
  }

  if (appearance.customImageUrl) {
    const customImg = getCachedCustomImage(appearance.customImageUrl);
    const spriteH = 148 * unit;
    const spriteW = customImg ? (customImg.naturalWidth / Math.max(1, customImg.naturalHeight)) * spriteH * wScale : 92 * unit * wScale;
    ctx.save();
    ctx.translate(0, pose.torsoBouncePx * unit);
    ctx.rotate(degToRad(pose.torsoLeanDeg * 0.45 + pose.headTiltDeg * 0.25));
    if (customImg) {
      ctx.drawImage(customImg, -spriteW / 2, -spriteH, spriteW, spriteH);
    } else {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(-spriteW / 2, -spriteH, spriteW, spriteH);
    }
    if (evalState.viseme !== 'closed') {
      const mouthOpen = evalState.viseme === 'aa' ? 6 : evalState.viseme === 'oo' ? 4.5 : 3;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, -spriteH * 0.62, 6 * unit, mouthOpen * unit, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (options?.isSelected) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(-spriteW / 2 - 6, -spriteH - 8, spriteW + 12, spriteH + 14);
    }
    ctx.restore();
    return;
  }

  const hipY = -54 * unit + pose.torsoBouncePx * unit;
  const thighLen = 28 * unit;
  const shinLen = 26 * unit;

  const legColor =
    appearance.outfitStyle === 'robot_chassis'
      ? '#64748B'
      : appearance.outfitStyle === 'feathers'
      ? '#B45309'
      : '#1E293B';
  const shoeColor =
    appearance.outfitStyle === 'robot_chassis' ? appearance.outfitSecondary : '#0F172A';

  // Helper to draw articulated leg from hip
  const drawLeg = (hipOffsetX: number, hipDeg: number, kneeDeg: number) => {
    const hipX = hipOffsetX * wScale * unit;
    const hRad = degToRad(hipDeg);
    const kneeX = hipX + Math.sin(hRad) * thighLen;
    const kneeY = hipY + Math.cos(hRad) * thighLen;

    const kRad = degToRad(hipDeg + kneeDeg);
    const ankleX = kneeX + Math.sin(kRad) * shinLen;
    const ankleY = kneeY + Math.cos(kRad) * shinLen;

    drawRoundedLimb(ctx, hipX, hipY, kneeX, kneeY, 11 * unit, legColor);
    drawRoundedLimb(ctx, kneeX, kneeY, ankleX, ankleY, 9.5 * unit, legColor);

    // Shoe / Foot
    ctx.save();
    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.ellipse(ankleX + 4 * unit, ankleY + 3 * unit, 9 * unit, 5 * unit, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Back leg first
  drawLeg(-9, pose.leftHipDeg, pose.leftKneeDeg);
  // Front leg
  drawLeg(9, pose.rightHipDeg, pose.rightKneeDeg);

  // Rotate around pelvis for torso lean
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(degToRad(pose.torsoLeanDeg));

  const torsoW = 36 * wScale * unit;
  const torsoH = 48 * unit;

  // Back arm
  const drawArm = (
    shoulderX: number,
    shoulderDeg: number,
    elbowDeg: number,
    sleeveColor: string
  ) => {
    const shY = -torsoH + 8 * unit;
    const sRad = degToRad(shoulderDeg);
    const upperLen = 22 * unit;
    const foreLen = 20 * unit;
    const elX = shoulderX + Math.sin(sRad) * upperLen;
    const elY = shY + Math.cos(sRad) * upperLen;

    const eRad = degToRad(shoulderDeg + elbowDeg);
    const handX = elX + Math.sin(eRad) * foreLen;
    const handY = elY + Math.cos(eRad) * foreLen;

    drawRoundedLimb(ctx, shoulderX, shY, elX, elY, 9 * unit, sleeveColor);
    drawRoundedLimb(ctx, elX, elY, handX, handY, 8 * unit, appearance.skinColor);

    // Hand
    ctx.fillStyle = appearance.skinColor;
    ctx.beginPath();
    ctx.arc(handX, handY, 5.2 * unit, 0, Math.PI * 2);
    ctx.fill();
  };

  drawArm(-torsoW * 0.48, pose.leftShoulderDeg, pose.leftElbowDeg, appearance.outfitPrimary);

  // Torso body
  ctx.fillStyle = appearance.outfitPrimary;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = Math.max(1.5, 2 * unit);
  ctx.beginPath();
  ctx.roundRect(-torsoW / 2, -torsoH, torsoW, torsoH + 4 * unit, 11 * unit);
  ctx.fill();
  ctx.stroke();

  // Outfit details (tie, coat lapels, robot screen, owl belly, overalls straps)
  if (appearance.outfitStyle === 'suit' || appearance.outfitStyle === 'lab_coat' || appearance.outfitStyle === 'doctor_coat') {
    ctx.fillStyle = appearance.outfitSecondary;
    ctx.beginPath();
    ctx.moveTo(-4 * unit, -torsoH);
    ctx.lineTo(4 * unit, -torsoH);
    ctx.lineTo(0, -torsoH + 22 * unit);
    ctx.closePath();
    ctx.fill();
  } else if (appearance.outfitStyle === 'robot_chassis') {
    ctx.fillStyle = appearance.outfitSecondary;
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.3, -torsoH * 0.78, torsoW * 0.6, torsoH * 0.42, 4 * unit);
    ctx.fill();
  } else if (appearance.outfitStyle === 'feathers') {
    ctx.fillStyle = appearance.outfitSecondary;
    ctx.beginPath();
    ctx.ellipse(0, -torsoH * 0.45, torsoW * 0.34, torsoH * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Accessory: Stethoscope
  if (appearance.accessory === 'stethoscope') {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.8 * unit;
    ctx.beginPath();
    ctx.arc(0, -torsoH + 6 * unit, 11 * unit, 0, Math.PI);
    ctx.stroke();
  }

  // Neck + Head
  ctx.save();
  ctx.translate(0, -torsoH - 4 * unit);
  ctx.rotate(degToRad(pose.headTiltDeg));

  // Neck
  ctx.fillStyle = appearance.skinColor;
  ctx.fillRect(-5.5 * unit, -7 * unit, 11 * unit, 10 * unit);

  const headR = 23 * unit;
  const headCenterY = -headR - 3 * unit;

  // Back Hair / Hijab
  if (appearance.hairStyle === 'hijab') {
    ctx.fillStyle = appearance.hairColor;
    ctx.beginPath();
    ctx.arc(0, headCenterY, headR * 1.16, Math.PI * 0.78, Math.PI * 2.22);
    ctx.lineTo(headR * 0.88, -2 * unit);
    ctx.lineTo(-headR * 0.88, -2 * unit);
    ctx.closePath();
    ctx.fill();
  } else if (appearance.hairStyle === 'long') {
    ctx.fillStyle = appearance.hairColor;
    ctx.beginPath();
    ctx.roundRect(-headR * 1.05, headCenterY - headR * 0.3, headR * 2.1, headR * 1.65, 10 * unit);
    ctx.fill();
  }

  // Head Shape
  ctx.fillStyle = appearance.skinColor;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = Math.max(1.5, 2 * unit);
  ctx.beginPath();
  if (appearance.outfitStyle === 'robot_chassis') {
    ctx.roundRect(-headR, headCenterY - headR * 0.9, headR * 2, headR * 1.8, 9 * unit);
  } else {
    ctx.arc(0, headCenterY, headR, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Top Hair Styles
  if (appearance.hairStyle === 'short' || appearance.hairStyle === 'bob') {
    ctx.fillStyle = appearance.hairColor;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 2 * unit, headR * 1.02, Math.PI * 1.04, Math.PI * 1.96);
    ctx.fill();
  } else if (appearance.hairStyle === 'curly') {
    ctx.fillStyle = appearance.hairColor;
    [-14, -5, 5, 14].forEach((ox, i) => {
      ctx.beginPath();
      ctx.arc(ox * unit, headCenterY - headR * (0.85 - (i % 2) * 0.08), 8.5 * unit, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (appearance.hairStyle === 'bun') {
    ctx.fillStyle = appearance.hairColor;
    ctx.beginPath();
    ctx.arc(0, headCenterY - headR * 1.15, 9 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, headCenterY - 2 * unit, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
  } else if (appearance.hairStyle === 'spiky') {
    ctx.fillStyle = appearance.hairColor;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.9, headCenterY - headR * 0.5);
    ctx.lineTo(-10 * unit, headCenterY - headR * 1.35);
    ctx.lineTo(0, headCenterY - headR * 1.1);
    ctx.lineTo(10 * unit, headCenterY - headR * 1.35);
    ctx.lineTo(headR * 0.9, headCenterY - headR * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Eyes (with blink & expression)
  const eyeY = headCenterY - 2 * unit;
  const eyeXOff = 8.5 * unit;

  [-1, 1].forEach((side) => {
    const ex = side * eyeXOff;
    if (evalState.blinkClosed) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2 * unit;
      ctx.beginPath();
      ctx.moveTo(ex - 4 * unit, eyeY);
      ctx.lineTo(ex + 4 * unit, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 4.4 * unit, 5 * unit, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = appearance.eyeColor;
      ctx.beginPath();
      ctx.arc(ex + 0.8 * unit, eyeY, 2.5 * unit, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + 1.5 * unit, eyeY - 1 * unit, 0.9 * unit, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyebrows
    ctx.strokeStyle = appearance.hairColor === appearance.skinColor ? '#1E293B' : appearance.hairColor;
    ctx.lineWidth = 2 * unit;
    ctx.beginPath();
    const browLift =
      evalState.expression === 'surprised'
        ? -3.5 * unit
        : evalState.expression === 'thinking' && side === 1
        ? -2.5 * unit
        : 0;
    const browTilt = evalState.expression === 'sad' ? side * 2 * unit : 0;
    ctx.moveTo(ex - 4.5 * unit, eyeY - 7.5 * unit + browLift - browTilt);
    ctx.lineTo(ex + 4.5 * unit, eyeY - 7.5 * unit + browLift + browTilt);
    ctx.stroke();
  });

  // Owl beak vs Human/Robot mouth viseme
  const mouthY = headCenterY + 10.5 * unit;
  if (appearance.role === 'owl_mascot') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-4 * unit, eyeY + 3 * unit);
    ctx.lineTo(4 * unit, eyeY + 3 * unit);
    ctx.lineTo(0, mouthY + (evalState.viseme === 'aa' ? 4 * unit : 0));
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#7F1D1D';
    ctx.fillStyle = '#991B1B';
    ctx.lineWidth = 2 * unit;
    const v = evalState.viseme;
    if (v === 'aa' || v === 'oo') {
      ctx.beginPath();
      ctx.ellipse(
        0,
        mouthY,
        v === 'oo' ? 4 * unit : 6.5 * unit,
        v === 'oo' ? 4.5 * unit : 4.2 * unit,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (v === 'ee') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-6.5 * unit, mouthY - 2.5 * unit, 13 * unit, 5 * unit, 2 * unit);
      ctx.fill();
      ctx.stroke();
    } else if (v === 'mbp' || v === 'fv') {
      ctx.beginPath();
      ctx.moveTo(-6 * unit, mouthY);
      ctx.lineTo(6 * unit, mouthY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      if (evalState.expression === 'happy') {
        ctx.arc(0, mouthY - 2 * unit, 6.5 * unit, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (evalState.expression === 'sad') {
        ctx.arc(0, mouthY + 5 * unit, 5.5 * unit, 1.15 * Math.PI, 1.85 * Math.PI);
      } else if (evalState.expression === 'surprised') {
        ctx.ellipse(0, mouthY, 4 * unit, 4.8 * unit, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(-5.5 * unit, mouthY);
        ctx.quadraticCurveTo(0, mouthY + 2.5 * unit, 5.5 * unit, mouthY);
      }
      ctx.stroke();
    }
  }

  // Head Accessories
  if (appearance.accessory === 'glasses') {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8 * unit;
    ctx.strokeRect(-14 * unit, eyeY - 5 * unit, 11 * unit, 9 * unit);
    ctx.strokeRect(3 * unit, eyeY - 5 * unit, 11 * unit, 9 * unit);
    ctx.beginPath();
    ctx.moveTo(-3 * unit, eyeY - 1 * unit);
    ctx.lineTo(3 * unit, eyeY - 1 * unit);
    ctx.stroke();
  } else if (appearance.accessory === 'hardhat') {
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(0, headCenterY - 4 * unit, headR * 1.1, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-headR * 1.25, headCenterY - 6 * unit, headR * 2.5, 4 * unit);
  } else if (appearance.accessory === 'graduation_cap') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-headR * 1.25, headCenterY - headR * 0.95);
    ctx.lineTo(0, headCenterY - headR * 1.35);
    ctx.lineTo(headR * 1.25, headCenterY - headR * 0.95);
    ctx.lineTo(0, headCenterY - headR * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-headR * 0.5, headCenterY - headR * 0.95, headR, 6 * unit);
  } else if (appearance.accessory === 'bow') {
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(headR * 0.72, headCenterY - headR * 0.72, 5.5 * unit, 0, Math.PI * 2);
    ctx.fill();
  } else if (appearance.accessory === 'headphones') {
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3.5 * unit;
    ctx.beginPath();
    ctx.arc(0, headCenterY, headR * 1.1, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore(); // end head

  // Front arm
  drawArm(torsoW * 0.48, pose.rightShoulderDeg, pose.rightElbowDeg, appearance.outfitPrimary);

  ctx.restore(); // end torso lean

  // Optional selection bounding outline when paused & selected in editor
  if (options?.isSelected) {
    ctx.save();
    if (evalState.flipX) ctx.scale(-1, 1);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-38 * unit, -142 * unit, 76 * unit, 148 * unit);
    ctx.restore();
  }

  ctx.restore();
}
