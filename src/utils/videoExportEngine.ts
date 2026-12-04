import * as THREE from 'three';
import type { Project, Scene } from '../types/studio';
import { getChannelLogoFileUrl, sanitizeDuration } from './studioLogic';
import { renderUnifiedStageFrame } from './stageCompositor';
import {
  apply3DStageAtTime,
  createEducational3DStage,
  detectSoftwareWebGL,
  rebuildEducational3DModel,
} from './threeSceneBuilder';
import {
  finishMp4Export,
  getProjectMediaUrl,
  startMp4Export,
  uploadMp4Frame,
} from '../services/api';

export interface VideoExportProgress {
  phase: 'preparing' | 'rendering' | 'encoding' | 'completed';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSeconds: number | null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}


function loadVideo(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    const finish = (value: HTMLVideoElement | null) => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
      resolve(value);
    };
    const onReady = () => finish(video);
    const onError = () => finish(null);
    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.src = src;
    video.load();
  });
}

async function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (!Number.isFinite(video.duration) || video.duration <= 0) return;
  const target = Math.max(0, Math.min(timeSec, Math.max(0, video.duration - 0.04)));
  if (Math.abs(video.currentTime - target) < 0.025) return;
  await new Promise<void>((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); video.removeEventListener('error', done); resolve(); };
    video.addEventListener('seeked', done, { once: true });
    video.addEventListener('error', done, { once: true });
    try { video.currentTime = target; } catch { done(); }
  });
}

export async function exportProjectToMp4(params: {
  project: Project;
  width: number;
  height: number;
  fps: number;
  quality?: 'high' | 'fast';
  signal: AbortSignal;
  onProgress: (progress: VideoExportProgress) => void;
}): Promise<{ downloadUrl: string; jobId: string }> {
  const { project, width, height, fps, quality = 'high', signal, onProgress } = params;
  const lang = project.language ?? 'ar';

  const sceneWindows: Array<{ scene: Scene; index: number; startSec: number; durationSec: number }> = [];
  let cursor = 0;
  project.scenes.forEach((scene, index) => {
    const dur = sanitizeDuration(scene.durationSec);
    sceneWindows.push({ scene, index, startSec: cursor, durationSec: dur });
    cursor += dur;
  });

  const totalDurationSec = Math.max(1, cursor);
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  onProgress({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    percent: 2,
    etaSeconds: null,
  });

  const imageCache = new Map<string, HTMLImageElement>();
  const videoCache = new Map<string, HTMLVideoElement>();
  const fileNames = new Set<string>();
  const videoFileNames = new Set<string>();
  for (const sc of project.scenes) {
    for (const el of sc.elements ?? []) {
      if (el.type === 'image' && el.assetFileName) {
        fileNames.add(el.assetFileName);
      } else if (el.type === 'video' && el.assetFileName) {
        videoFileNames.add(el.assetFileName);
      }
    }
  }
  await Promise.all(
    [...fileNames].map(async (name) => {
      const img = await loadImage(getProjectMediaUrl(project.id, name));
      if (img) imageCache.set(name, img);
    })
  );
  await Promise.all(
    [...videoFileNames].map(async (name) => {
      const video = await loadVideo(getProjectMediaUrl(project.id, name));
      if (!video) throw new Error(`تعذّر تحميل مقطع الفيديو المضاف للمشهد: ${name}`);
      videoCache.set(name, video);
    })
  );

  let logoImage: HTMLImageElement | null = null;
  if (project.channelLogo?.enabled && project.channelLogo.fileName) {
    logoImage = await loadImage(getChannelLogoFileUrl(project.channelLogo.fileName));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذّر تهيئة سطح الرسم لتصدير الفيديو.');
  }

  const needs3D = project.scenes.some((s) => s.scene3d?.enabled);
  let webglRenderer: THREE.WebGLRenderer | null = null;
  let stage3D: ReturnType<typeof createEducational3DStage> | null = null;

  if (needs3D) {
    const isSoftwareGl = detectSoftwareWebGL();
    webglRenderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
    });
    const glW = Math.min(width, 1920);
    const glH = Math.min(height, 1920);
    webglRenderer.setSize(glW, glH, false);
    webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
    webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    webglRenderer.toneMappingExposure = 1.1;
    webglRenderer.setClearColor(0x000000, 0);

    const first3DScene = project.scenes.find((s) => s.scene3d?.enabled)!;
    stage3D = createEducational3DStage(webglRenderer, first3DScene.scene3d!, glW / glH);
  }

  const startedAtMs = Date.now();
  const jpegQuality = quality === 'fast' ? 0.72 : 0.9;

  try {
    const { jobId } = await startMp4Export({
      projectId: project.id,
      width,
      height,
      fps,
      totalFrames,
    });

    for (let f = 0; f < totalFrames; f += 1) {
      if (signal.aborted) {
        throw new Error('تم إلغاء عملية التصدير.');
      }

      const globalTimeSec = f / fps;
      const win =
        sceneWindows.find(
          (w) => globalTimeSec >= w.startSec && globalTimeSec < w.startSec + w.durationSec
        ) ?? sceneWindows[sceneWindows.length - 1];
      const localTimeSec = Math.max(0, globalTimeSec - win.startSec);

      if (win.scene.scene3d?.enabled && webglRenderer && stage3D) {
        rebuildEducational3DModel(stage3D, win.scene.scene3d);
        apply3DStageAtTime(stage3D, win.scene.scene3d, localTimeSec);
        webglRenderer.render(stage3D.scene, stage3D.camera);
      }

      const quizCard = win.scene.quizCardId
        ? project.quizzes?.find((q) => q.id === win.scene.quizCardId) ?? null
        : null;

      await Promise.all((win.scene.elements ?? []).filter((el) => el.type === 'video' && el.assetFileName).map(async (el) => {
        const video = videoCache.get(el.assetFileName as string);
        if (video) await seekVideo(video, Math.max(0, el.videoSourceStartSec ?? 0) + Math.max(0, localTimeSec - el.startTimeSec) * Math.max(0.25, Math.min(3, el.videoPlaybackRate ?? 1)));
      }));

      renderUnifiedStageFrame(ctx, width, height, {
        scene: win.scene,
        sceneIndex: win.index,
        totalScenes: project.scenes.length,
        localTimeSec,
        lang,
        webglCanvas:
          win.scene.scene3d?.enabled && webglRenderer ? webglRenderer.domElement : null,
        imageCache,
        videoCache,
        quizCard,
        enableAutoBlink: true,
        isExport: true,
        channelLogo: project.channelLogo ?? null,
        logoImage,
      });

      const frameBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
      );
      if (!frameBlob) {
        throw new Error('فشل ترميز إطار الصورة.');
      }

      await uploadMp4Frame(jobId, f, frameBlob, signal);

      const elapsedMs = Math.max(1, Date.now() - startedAtMs);
      const framesDone = f + 1;
      const msPerFrame = elapsedMs / framesDone;
      const etaSeconds = Math.max(1, Math.ceil(((totalFrames - framesDone) * msPerFrame) / 1000) + 2);
      const pct = Math.round(5 + (framesDone / totalFrames) * 75);

      onProgress({
        phase: 'rendering',
        currentFrame: framesDone,
        totalFrames,
        percent: pct,
        etaSeconds,
      });
    }

    onProgress({
      phase: 'encoding',
      currentFrame: totalFrames,
      totalFrames,
      percent: 85,
      etaSeconds: 3,
    });

    const finishRes = await finishMp4Export(jobId);

    onProgress({
      phase: 'completed',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      etaSeconds: 0,
    });

    return {
      downloadUrl: `${finishRes.downloadUrl}?title=${encodeURIComponent(project.title)}`,
      jobId,
    };
  } finally {
    stage3D?.disposeModel();
    webglRenderer?.dispose();
  }
}
