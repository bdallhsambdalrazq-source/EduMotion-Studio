import type { AppLanguage, ChannelLogoConfig, QuizItem, Scene } from '../types/studio';
import { evaluateCameraAtTime, evaluateElementAtTime } from './animationEngine';
import { formatMixedRtlText } from './arabicTextTools';
import { renderProceduralEnvironment } from './backgroundRenderer';
import { renderCharacter2D } from './characterRenderer2D';
import { renderChalkboard } from './chalkboardRenderer';
import {
  renderAnimatedChart,
  renderInteractiveMap,
  renderProcessDiagram,
  renderScienceSimulation,
} from './eduVisualRenderer';
import {
  applyElementMaskClip,
  drawExtendedShape,
  renderLightingAndVignette,
  renderParticleEffects,
} from './effectsRenderer';
import { getContrastTextStyle, sanitizeDuration } from './studioLogic';
import { getActiveSubtitleAtTime } from './subtitleUtils';

export function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export interface RenderStageOptions {
  scene: Scene;
  sceneIndex: number;
  totalScenes: number;
  localTimeSec: number;
  lang: AppLanguage;
  webglCanvas?: HTMLCanvasElement | null;
  imageCache: Map<string, HTMLImageElement>;
  videoCache?: Map<string, HTMLVideoElement>;
  selectedId?: string | null;
  showTextOverlay?: boolean;
  showSubtitles?: boolean;
  quizCard?: QuizItem | null;
  enableAutoBlink?: boolean;
  isExport?: boolean;
  channelLogo?: ChannelLogoConfig | null;
  logoImage?: HTMLImageElement | null;
}

export function renderUnifiedStageFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: RenderStageOptions
): void {
  const {
    scene,
    sceneIndex,
    totalScenes,
    localTimeSec,
    lang,
    webglCanvas,
    imageCache,
    videoCache,
    selectedId,
    quizCard,
  } = opts;

  const scaleFactor = Math.min(width, height) / 720 || width / 1280;
  const env = scene.environment;
  const cam = evaluateCameraAtTime(scene.camera, localTimeSec, scene);
  const effectiveBaseBg =
    env?.preset === 'hospital'
      ? '#F8FAFC'
      : env?.preset === 'classroom'
      ? '#E2E8F0'
      : env?.preset === 'home'
      ? '#FEF3C7'
      : env?.preset === 'park'
      ? '#BAE6FD'
      : scene.backgroundColor;
  const contrast = getContrastTextStyle(effectiveBaseBg);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Entry Transition (during active playback/export)
  const transDur = scene.transitionDurationSec ?? 0.5;
  const transType = scene.transition ?? 'fade';
  if (opts.isExport && transType !== 'none' && localTimeSec < transDur) {
    const p = Math.max(0, Math.min(1, localTimeSec / Math.max(0.05, transDur)));
    if (transType === 'fade') {
      ctx.globalAlpha = p;
    } else if (transType === 'slide-left') {
      ctx.translate((1 - p) * width * 0.12, 0);
      ctx.globalAlpha = 0.25 + 0.75 * p;
    } else if (transType === 'slide-right') {
      ctx.translate(-(1 - p) * width * 0.12, 0);
      ctx.globalAlpha = 0.25 + 0.75 * p;
    } else if (transType === 'zoom') {
      const s = 0.92 + 0.08 * p;
      ctx.translate(width / 2, height / 2);
      ctx.scale(s, s);
      ctx.translate(-width / 2, -height / 2);
      ctx.globalAlpha = p;
    }
  }

  // 1. Background Environment (with camera parallax)
  renderProceduralEnvironment(
    ctx,
    width,
    height,
    env?.preset ?? 'solid',
    scene.backgroundColor,
    cam.x,
    env?.parallaxStrength ?? 0.4,
    localTimeSec
  );

  // 2. Apply Camera Transform (Pan, Zoom, Tilt)
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((cam.rotationDeg * Math.PI) / 180);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(
    -width / 2 + (cam.x / 100) * width,
    -height / 2 + (cam.y / 100) * height
  );

  // 3. Optional Three.js 3D Model Layer
  if (scene.scene3d?.enabled && webglCanvas) {
    ctx.drawImage(webglCanvas, 0, 0, width, height);
  }

  // 4. Depth-sorted scene objects: Chalkboards, Charts, Maps, Simulations, Process Steps, Characters, and 2D Elements
  type LayerItem =
    | { kind: 'board'; z: number; board: NonNullable<Scene['chalkboards']>[number] }
    | { kind: 'chart'; z: number; chart: NonNullable<Scene['charts']>[number] }
    | { kind: 'map'; z: number; map: NonNullable<Scene['maps']>[number] }
    | { kind: 'simulation'; z: number; sim: NonNullable<Scene['simulations']>[number] }
    | { kind: 'process'; z: number; process: NonNullable<Scene['processSteps']>[number] }
    | { kind: 'char'; z: number; char: NonNullable<Scene['characters']>[number] }
    | { kind: 'elem'; z: number; el: NonNullable<Scene['elements']>[number] };

  const layers: LayerItem[] = [];
  for (const board of scene.chalkboards ?? []) {
    layers.push({ kind: 'board', z: board.zIndex ?? 12, board });
  }
  for (const chart of scene.charts ?? []) {
    layers.push({ kind: 'chart', z: chart.zIndex ?? 14, chart });
  }
  for (const map of scene.maps ?? []) {
    layers.push({ kind: 'map', z: map.zIndex ?? 13, map });
  }
  for (const sim of scene.simulations ?? []) {
    layers.push({ kind: 'simulation', z: sim.zIndex ?? 15, sim });
  }
  for (const process of scene.processSteps ?? []) {
    layers.push({ kind: 'process', z: process.zIndex ?? 16, process });
  }
  for (const ch of scene.characters ?? []) {
    layers.push({ kind: 'char', z: ch.zIndex ?? 18, char: ch });
  }
  for (const el of scene.elements ?? []) {
    layers.push({ kind: 'elem', z: el.zIndex ?? 20, el });
  }
  layers.sort((a, b) => a.z - b.z);

  for (const item of layers) {
    if (item.kind === 'board') {
      renderChalkboard(ctx, width, height, item.board, localTimeSec, lang);
    } else if (item.kind === 'chart') {
      renderAnimatedChart(
        ctx,
        width,
        height,
        item.chart,
        localTimeSec,
        lang,
        !opts.isExport && selectedId === item.chart.id
      );
    } else if (item.kind === 'map') {
      renderInteractiveMap(
        ctx,
        width,
        height,
        item.map,
        localTimeSec,
        lang,
        !opts.isExport && selectedId === item.map.id
      );
    } else if (item.kind === 'simulation') {
      renderScienceSimulation(
        ctx,
        width,
        height,
        item.sim,
        localTimeSec,
        lang,
        !opts.isExport && selectedId === item.sim.id
      );
    } else if (item.kind === 'process') {
      renderProcessDiagram(
        ctx,
        width,
        height,
        item.process,
        localTimeSec,
        lang,
        !opts.isExport && selectedId === item.process.id
      );
    } else if (item.kind === 'char') {
      renderCharacter2D(ctx, width, height, item.char, localTimeSec, {
        sceneDurationSec: sanitizeDuration(scene.durationSec),
        narrationText: scene.narrationText,
        hasSceneAudio: Boolean(scene.audio),
        enableAutoBlink: opts.enableAutoBlink,
        isSelected: !opts.isExport && selectedId === item.char.id,
      });
    } else {
      const el = item.el;
      const state = evaluateElementAtTime(el, localTimeSec);
      if (!state.visible || state.opacity <= 0.01) continue;

      ctx.save();
      const cx = (state.x / 100) * width;
      const cy = (state.y / 100) * height;
      const w = (el.width / 100) * width;
      const h = (el.height / 100) * height;

      ctx.translate(cx, cy);
      ctx.rotate((state.rotationDeg * Math.PI) / 180);
      ctx.scale(state.scale, state.scale);
      ctx.globalAlpha = Math.max(0, Math.min(1, state.opacity));

      if (el.mask && el.mask !== 'none') {
        applyElementMaskClip(ctx, w, h, el.mask);
      }

      if (el.type === 'shape') {
        drawExtendedShape(ctx, el, w, h, scaleFactor);
        if (el.text.trim()) {
          ctx.fillStyle = el.color || '#FFFFFF';
          ctx.font = `700 ${Math.round(el.fontSize * scaleFactor)}px "${el.fontFamily || 'Cairo'}", Segoe UI, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
          ctx.fillText(formatMixedRtlText(el.text), 0, 0, w * 0.88);
        }
      } else if (el.type === 'text') {
        if (el.backgroundColor && el.backgroundColor !== 'transparent') {
          ctx.fillStyle = el.backgroundColor;
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, 12 * scaleFactor);
          ctx.fill();
        }
        ctx.fillStyle = el.color || '#FFFFFF';
        ctx.font = `700 ${Math.round(el.fontSize * scaleFactor)}px "${el.fontFamily || 'Cairo'}", Segoe UI, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
        ctx.fillText(formatMixedRtlText(el.text), 0, 0, w * 0.92);
      } else if (el.type === 'image' && el.assetFileName) {
        const img = imageCache.get(el.assetFileName);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        }
      } else if (el.type === 'video' && el.assetFileName) {
        const video = videoCache?.get(el.assetFileName);
        if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
          const clipTime = Math.max(0, el.videoSourceStartSec ?? 0) + Math.max(0, localTimeSec - el.startTimeSec) * Math.max(0.25, Math.min(3, el.videoPlaybackRate ?? 1));
          if (Number.isFinite(video.duration) && video.duration > 0) {
            const targetTime = Math.min(clipTime, Math.max(0, video.duration - 0.04));
            if (Math.abs(video.currentTime - targetTime) > 0.12 && video.seeking === false) {
              try { video.currentTime = targetTime; } catch { /* wait for the next preview frame */ }
            }
          }
          ctx.drawImage(video, -w / 2, -h / 2, w, h);
        }
      }

      if (!opts.isExport && selectedId === el.id) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(-w / 2, -h / 2, w, h);
      }

      ctx.restore();
    }
  }

  // 5. Optional Quiz Card Overlay inside Video
  if (quizCard) {
    ctx.save();
    const cardW = width * 0.72;
    const cardH = height * 0.56;
    const cardX = (width - cardW) / 2;
    const cardY = height * 0.22;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 16 * scaleFactor);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5 * scaleFactor;
    ctx.stroke();

    ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 ${Math.round(18 * scaleFactor)}px Cairo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(
      lang === 'ar' ? 'سؤال تفاعلي' : 'Quick Knowledge Check',
      width / 2,
      cardY + 34 * scaleFactor
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(24 * scaleFactor)}px Cairo, sans-serif`;
    const qLines = wrapCanvasLines(ctx, quizCard.question, cardW * 0.88).slice(0, 2);
    qLines.forEach((line, i) => {
      ctx.fillText(formatMixedRtlText(line), width / 2, cardY + (74 + i * 32) * scaleFactor);
    });

    const revealAnswer = localTimeSec >= sanitizeDuration(scene.durationSec) * 0.62;
    const optsList = (quizCard.options ?? []).slice(0, 4);
    optsList.forEach((optText, idx) => {
      const oy = cardY + (152 + idx * 46) * scaleFactor;
      const isCorrect =
        revealAnswer &&
        optText.trim().toLowerCase() === quizCard.correctAnswer.trim().toLowerCase();
      ctx.fillStyle = isCorrect ? '#16A34A' : 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.roundRect(cardX + cardW * 0.08, oy, cardW * 0.84, 36 * scaleFactor, 8 * scaleFactor);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `600 ${Math.round(18 * scaleFactor)}px Cairo, sans-serif`;
      ctx.fillText(formatMixedRtlText(optText), width / 2, oy + 23 * scaleFactor, cardW * 0.8);
    });

    if (revealAnswer && quizCard.stepByStepSolution && quizCard.stepByStepSolution.length > 0) {
      const hintText = quizCard.stepByStepSolution.join(' → ');
      ctx.fillStyle = '#FDE68A';
      ctx.font = `600 ${Math.round(13 * scaleFactor)}px Cairo, sans-serif`;
      ctx.fillText(
        formatMixedRtlText(hintText),
        width / 2,
        cardY + cardH - 20 * scaleFactor,
        cardW * 0.88
      );
    }
    ctx.restore();
  }

  ctx.restore(); // End Camera Transform

  // 6. Particles & Atmospheric Lighting (Screen space)
  renderParticleEffects(ctx, width, height, scene.particles, localTimeSec);
  renderLightingAndVignette(ctx, width, height, scene.environment);

  // 7. HUD / Export Text Layer (Title + Narration when appropriate)
  if (opts.showTextOverlay !== false) {
    const hasCustomLayout =
      (scene.chalkboards?.length ?? 0) > 0 ||
      (scene.charts?.length ?? 0) > 0 ||
      (scene.maps?.length ?? 0) > 0 ||
      (scene.simulations?.length ?? 0) > 0 ||
      (scene.processSteps?.length ?? 0) > 0 ||
      (scene.characters?.length ?? 0) > 0 ||
      Boolean(quizCard) ||
      Boolean(scene.scene3d?.enabled);

    ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
    ctx.textAlign = lang === 'ar' ? 'right' : 'left';
    ctx.fillStyle = contrast.secondaryText;
    ctx.font = `600 ${Math.round(18 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
    const kicker =
      lang === 'ar'
        ? `المشهد ${sceneIndex + 1} من ${totalScenes} · ${sanitizeDuration(scene.durationSec)} ثانية`
        : `Scene ${sceneIndex + 1} of ${totalScenes} · ${sanitizeDuration(scene.durationSec)}s`;
    ctx.fillText(
      kicker,
      lang === 'ar' ? width - 48 * scaleFactor : 48 * scaleFactor,
      42 * scaleFactor
    );

    if (!quizCard) {
      const titleY = hasCustomLayout ? height * 0.11 : height * 0.36;
      ctx.textAlign = 'center';
      ctx.fillStyle = contrast.primaryText;
      ctx.font = `800 ${Math.round((hasCustomLayout ? 34 : 48) * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
      ctx.fillText(formatMixedRtlText(scene.title || ''), width / 2, titleY, width * 0.84);

      if (!hasCustomLayout && scene.narrationText.trim()) {
        ctx.fillStyle = contrast.secondaryText;
        ctx.font = `500 ${Math.round(26 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
        const lines = wrapCanvasLines(ctx, scene.narrationText, width * 0.74).slice(0, 4);
        lines.forEach((line, idx) => {
          ctx.fillText(
            formatMixedRtlText(line),
            width / 2,
            height * 0.48 + idx * 38 * scaleFactor
          );
        });
      }
    }
  }

  // 8. Active Subtitle Bar
  if (opts.showSubtitles !== false) {
    const activeSub = getActiveSubtitleAtTime(scene.subtitles, localTimeSec);
    if (activeSub) {
      ctx.save();
      ctx.font = `600 ${Math.round(25 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
      const formattedLines = wrapCanvasLines(ctx, activeSub.text, width * 0.78)
        .slice(0, 2)
        .map((l) => formatMixedRtlText(l));
      const boxHeight = (formattedLines.length * 34 + 24) * scaleFactor;
      const boxWidth = Math.min(
        width * 0.9,
        Math.max(
          320 * scaleFactor,
          Math.max(...formattedLines.map((l) => ctx.measureText(l).width)) + 76 * scaleFactor
        )
      );
      const boxY = height - boxHeight - 24 * scaleFactor;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.beginPath();
      ctx.roundRect((width - boxWidth) / 2, boxY, boxWidth, boxHeight, 10 * scaleFactor);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
      const maxTextW = Math.max(120 * scaleFactor, boxWidth - 36 * scaleFactor);
      formattedLines.forEach((line, i) => {
        const lineY =
          formattedLines.length === 1
            ? boxY + boxHeight / 2
            : boxY + (28 + i * 34) * scaleFactor;
        ctx.fillText(line, width / 2, lineY, maxTextW);
      });
      ctx.restore();
    }
  }

  // 9. Optional Channel Logo Watermark (Strictly rendered ONLY when explicitly enabled)
  if (opts.channelLogo?.enabled && opts.channelLogo.fileName && opts.logoImage) {
    const img = opts.logoImage;
    const natW = img.naturalWidth || img.width || 100;
    const natH = img.naturalHeight || img.height || 100;
    if (natW > 0 && natH > 0) {
      const sizePct = Math.max(4, Math.min(32, opts.channelLogo.sizePct || 12));
      const marginPct = Math.max(1, Math.min(12, opts.channelLogo.marginPct ?? 3));
      const opacity = Math.max(0.1, Math.min(1, opts.channelLogo.opacity ?? 0.9));

      let drawW = (sizePct / 100) * width;
      let drawH = (drawW * natH) / natW;
      const maxH = height * 0.28;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = (drawH * natW) / natH;
      }

      const mx = (marginPct / 100) * width;
      const my = (marginPct / 100) * height;
      const pos = opts.channelLogo.position || 'top-left';

      const drawX = pos.endsWith('right') ? width - mx - drawW : mx;
      const drawY = pos.startsWith('bottom') ? height - my - drawH : my;

      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();
    }
  }

  ctx.restore();
}
