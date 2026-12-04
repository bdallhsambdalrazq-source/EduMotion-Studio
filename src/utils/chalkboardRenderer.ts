import type { AppLanguage, ChalkboardConfig } from '../types/studio';
import { formatEducationalEquation, formatMixedRtlText } from './arabicTextTools';

export function renderChalkboard(
  ctx: CanvasRenderingContext2D,
  stageWidth: number,
  stageHeight: number,
  board: ChalkboardConfig,
  localTimeSec: number,
  lang: AppLanguage
): void {
  const endSec = board.startTimeSec + Math.max(0.5, board.durationSec);
  if (localTimeSec < board.startTimeSec || localTimeSec > endSec) {
    return;
  }

  const cx = (board.x / 100) * stageWidth;
  const cy = (board.y / 100) * stageHeight;
  const w = (board.width / 100) * stageWidth;
  const h = (board.height / 100) * stageHeight;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const isChalk = board.style === 'chalkboard';
  const scaleFactor = stageWidth / 1280;

  ctx.save();

  // Outer Frame (Wood for chalkboard, anodized aluminum for whiteboard)
  const framePad = Math.max(6, 10 * scaleFactor);
  ctx.fillStyle = isChalk ? '#78350F' : '#CBD5E1';
  ctx.beginPath();
  ctx.roundRect(x - framePad, y - framePad, w + framePad * 2, h + framePad * 2, 12 * scaleFactor);
  ctx.fill();

  // Surface
  ctx.fillStyle = isChalk ? '#0F3D2E' : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6 * scaleFactor);
  ctx.fill();

  // Subtle chalk dust / grid texture
  if (!isChalk) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    const gridStep = Math.max(20, 28 * scaleFactor);
    for (let gx = x + gridStep; gx < x + w; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
  }

  // Board Title Header
  if (board.title.trim()) {
    ctx.fillStyle = isChalk ? '#FEF08A' : '#1E3A8A';
    ctx.font = `700 ${Math.round(22 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
    ctx.fillText(formatMixedRtlText(board.title), cx, y + 32 * scaleFactor, w * 0.9);

    ctx.strokeStyle = isChalk ? 'rgba(254, 240, 138, 0.35)' : 'rgba(30, 58, 138, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, y + 44 * scaleFactor);
    ctx.lineTo(x + w * 0.9, y + 44 * scaleFactor);
    ctx.stroke();
  }

  // Timed Step-by-Step Equations
  let eqCursorY = y + (board.title.trim() ? 80 : 48) * scaleFactor;
  for (const eq of board.equations ?? []) {
    if (localTimeSec < eq.revealSec) continue;
    const fadeIn = Math.min(1, (localTimeSec - eq.revealSec) / 0.35);
    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.fillStyle = eq.color || (isChalk ? '#F8FAFC' : '#0F172A');
    const fs = Math.round((eq.fontSize ?? 26) * scaleFactor);
    ctx.font = `700 ${fs}px "IBM Plex Mono", Cairo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.direction = 'ltr';
    ctx.fillText(formatEducationalEquation(eq.text), cx, eqCursorY, w * 0.9);
    ctx.restore();
    eqCursorY += fs * 1.48;
  }

  // Timed Freehand Vector Drawing Strokes
  let activePointer: { px: number; py: number; color: string } | null = null;
  for (const stroke of board.strokes ?? []) {
    if (stroke.points.length < 2 || localTimeSec < stroke.revealStartSec) continue;
    const span = Math.max(0.05, stroke.revealEndSec - stroke.revealStartSec);
    const progress = Math.max(0, Math.min(1, (localTimeSec - stroke.revealStartSec) / span));
    const maxIndex = Math.max(1, Math.floor(progress * (stroke.points.length - 1)));

    ctx.save();
    ctx.strokeStyle = stroke.color || (isChalk ? '#FFFFFF' : '#0F172A');
    ctx.lineWidth = Math.max(2, stroke.width * scaleFactor);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const p0 = stroke.points[0];
    ctx.moveTo(x + p0.x * w, y + p0.y * h);
    for (let i = 1; i <= maxIndex; i += 1) {
      const pt = stroke.points[i];
      ctx.lineTo(x + pt.x * w, y + pt.y * h);
    }
    ctx.stroke();
    ctx.restore();

    if (progress > 0 && progress < 1) {
      const tip = stroke.points[maxIndex];
      activePointer = {
        px: x + tip.x * w,
        py: y + tip.y * h,
        color: stroke.color || '#FEF08A',
      };
    }
  }

  // Animated drawing tip pointer while writing
  if (activePointer) {
    ctx.save();
    ctx.fillStyle = activePointer.color;
    ctx.beginPath();
    ctx.arc(activePointer.px, activePointer.py, 5 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Chalk / Marker Tray
  ctx.fillStyle = isChalk ? '#572507' : '#94A3B8';
  ctx.fillRect(x + w * 0.15, y + h + framePad * 0.3, w * 0.7, 6 * scaleFactor);

  ctx.restore();
}
