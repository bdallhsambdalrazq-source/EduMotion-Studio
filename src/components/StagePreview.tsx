import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type {
  AppLanguage,
  AspectRatio,
  ChannelLogoConfig,
  MediaAsset,
  ProjectMusicTrack,
  QuizItem,
  Scene,
} from '../types/studio';
import {
  formatDurationClock,
  getAspectDimensions,
  sanitizeDuration,
} from '../utils/studioLogic';
import { evaluateCameraAtTime, evaluateElementAtTime } from '../utils/animationEngine';
import { renderUnifiedStageFrame } from '../utils/stageCompositor';
import {
  getChannelLogoUrl,
  getProjectMediaUrl,
  getSceneRecordingUrl,
} from '../services/api';
import { getUiText } from '../utils/i18n';
import { Stage3DLayer } from './Stage3DLayer';

export type StageSelectableKind =
  | 'element'
  | 'character'
  | 'board'
  | 'chart'
  | 'map'
  | 'simulation'
  | 'process';

interface StagePreviewProps {
  projectId: string;
  aspectRatio: AspectRatio;
  backgroundMusic?: ProjectMusicTrack | null;
  quizzes?: QuizItem[];
  mediaAssets?: MediaAsset[];
  scenes: Scene[];
  activeSceneIndex: number;
  isPlaying: boolean;
  sceneElapsedSec: number;
  selectedId: string | null;
  language: AppLanguage;
  previewQuality?: 'high' | 'low';
  enableAutoBlink?: boolean;
  channelLogo?: ChannelLogoConfig | null;
  showGrid?: boolean;
  onTogglePlay: () => void;
  onStopPlayback: () => void;
  onPrevScene: () => void;
  onNextScene: () => void;
  onSelectSceneIndex: (index: number) => void;
  onSelectObjectId: (id: string | null, kind?: StageSelectableKind) => void;
  onDragObjectPosition: (
    kind: StageSelectableKind,
    id: string,
    nextX: number,
    nextY: number
  ) => void;
  onResizeObject?: (
    kind: StageSelectableKind,
    id: string,
    nextWidth: number,
    nextHeight: number
  ) => void;
}

export function StagePreview({
  projectId,
  aspectRatio,
  backgroundMusic,
  quizzes,
  mediaAssets,
  scenes,
  activeSceneIndex,
  isPlaying,
  sceneElapsedSec,
  selectedId,
  language,
  previewQuality = 'high',
  enableAutoBlink = true,
  channelLogo,
  showGrid = false,
  onTogglePlay,
  onStopPlayback,
  onPrevScene,
  onNextScene,
  onSelectSceneIndex,
  onSelectObjectId,
  onDragObjectPosition,
  onResizeObject,
}: StagePreviewProps) {
  const t = getUiText(language);
  const activeScene = scenes[activeSceneIndex];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stage3DHostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const playedSfxRef = useRef<Set<string>>(new Set());

  const [dragging, setDragging] = useState<{ kind: StageSelectableKind; id: string } | null>(null);
  const [resizing, setResizing] = useState<{
    kind: StageSelectableKind;
    id: string;
    startClientX: number;
    startClientY: number;
    startW: number;
    startH: number;
  } | null>(null);
  const [imageTick, setImageTick] = useState(0);

  const totalProjectDuration = scenes.reduce(
    (sum, s) => sum + sanitizeDuration(s.durationSec),
    0
  );
  const elapsedBeforeCurrent = scenes
    .slice(0, activeSceneIndex)
    .reduce((sum, s) => sum + sanitizeDuration(s.durationSec), 0);
  const totalElapsed = Math.min(
    totalProjectDuration,
    elapsedBeforeCurrent + sceneElapsedSec
  );

  // Preload project images into cache for canvas compositor
  useEffect(() => {
    const imgs = (mediaAssets ?? []).filter((m) => m.kind === 'image');
    for (const m of imgs) {
      if (!imageCacheRef.current.has(m.fileName)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setImageTick((v) => v + 1);
        img.src = getProjectMediaUrl(projectId, m.fileName);
        imageCacheRef.current.set(m.fileName, img);
      }
    }
    const videos = (mediaAssets ?? []).filter((m) => m.kind === 'video');
    for (const m of videos) {
      if (!videoCacheRef.current.has(m.fileName)) {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        video.addEventListener('loadeddata', () => setImageTick((v) => v + 1), { once: true });
        video.src = getProjectMediaUrl(projectId, m.fileName);
        video.load();
        videoCacheRef.current.set(m.fileName, video);
      }
    }
  }, [projectId, mediaAssets]);


  useEffect(() => {
    const activeVideoNames = new Set((activeScene?.elements ?? []).filter((el) => el.type === 'video' && el.assetFileName).map((el) => el.assetFileName as string));
    for (const [fileName, video] of videoCacheRef.current) {
      const active = activeVideoNames.has(fileName);
      if (isPlaying && active) {
        const element = (activeScene?.elements ?? []).find((el) => el.type === 'video' && el.assetFileName === fileName);
        const speed = Math.max(0.25, Math.min(3, element?.videoPlaybackRate ?? 1));
        if (Math.abs(video.playbackRate - speed) > 0.01) video.playbackRate = speed;
        const clipTime = Math.max(0, element?.videoSourceStartSec ?? 0) + Math.max(0, sceneElapsedSec - (element?.startTimeSec ?? 0)) * speed;
        if (Number.isFinite(video.duration) && video.duration > 0 && Math.abs(video.currentTime - clipTime) > 0.35 && !video.seeking) {
          try { video.currentTime = Math.min(clipTime, Math.max(0, video.duration - 0.04)); } catch { /* browser may still be loading */ }
        }
        if (video.paused) void video.play().catch(() => undefined);
      } else if (!video.paused) {
        video.pause();
      }
    }
  }, [activeScene, isPlaying, sceneElapsedSec]);

  useEffect(() => () => {
    for (const video of videoCacheRef.current.values()) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    videoCacheRef.current.clear();
  }, []);

  // Preload channel logo ONLY when explicitly enabled
  useEffect(() => {
    if (!channelLogo?.enabled || !channelLogo.fileName) {
      logoImgRef.current = null;
      return;
    }
    const src = getChannelLogoUrl(channelLogo.fileName);
    if (logoImgRef.current && logoImgRef.current.dataset.fileName === channelLogo.fileName) {
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.dataset.fileName = channelLogo.fileName;
    img.onload = () => {
      logoImgRef.current = img;
      setImageTick((v) => v + 1);
    };
    img.src = src;
  }, [channelLogo?.enabled, channelLogo?.fileName]);

  // Draw unified stage canvas (identical pipeline to FFmpeg MP4 export)
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeScene) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseDims = getAspectDimensions(aspectRatio);
    const qualityScale = previewQuality === 'low' ? 0.55 : 0.85;
    const targetW = Math.max(320, Math.round(baseDims.width * qualityScale));
    const targetH = Math.max(320, Math.round(baseDims.height * qualityScale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const webglCanvas = activeScene.scene3d?.enabled
      ? (stage3DHostRef.current?.querySelector('canvas') as HTMLCanvasElement | null)
      : null;

    const quizCard = activeScene.quizCardId
      ? (quizzes ?? []).find((q) => q.id === activeScene.quizCardId) ?? null
      : null;

    renderUnifiedStageFrame(ctx, targetW, targetH, {
      scene: activeScene,
      sceneIndex: activeSceneIndex,
      totalScenes: scenes.length,
      localTimeSec: sceneElapsedSec,
      lang: language,
      webglCanvas,
      imageCache: imageCacheRef.current,
      videoCache: videoCacheRef.current,
      selectedId,
      showTextOverlay: true,
      showSubtitles: true,
      quizCard,
      enableAutoBlink,
      isExport: isPlaying,
      channelLogo: channelLogo ?? null,
      logoImage: channelLogo?.enabled ? logoImgRef.current : null,
    });
  }, [
    activeScene,
    activeSceneIndex,
    aspectRatio,
    channelLogo,
    enableAutoBlink,
    isPlaying,
    language,
    previewQuality,
    quizzes,
    sceneElapsedSec,
    scenes.length,
    selectedId,
    imageTick,
  ]);

  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  // Sync voiceover audio (volume, offset, fade-in/out)
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;

    const offset = activeScene?.audioStartOffsetSec ?? 0;
    const baseVol = Math.max(0, Math.min(1, activeScene?.audioVolume ?? 1));
    const fadeIn = Math.max(0, activeScene?.audioFadeInSec ?? 0);
    const fadeOut = Math.max(0, activeScene?.audioFadeOutSec ?? 0);
    const dur = activeScene ? sanitizeDuration(activeScene.durationSec) : 5;

    let envVol = baseVol;
    if (fadeIn > 0 && sceneElapsedSec - offset < fadeIn) {
      envVol *= Math.max(0, (sceneElapsedSec - offset) / fadeIn);
    }
    if (fadeOut > 0 && dur - sceneElapsedSec < fadeOut) {
      envVol *= Math.max(0, (dur - sceneElapsedSec) / fadeOut);
    }
    audioEl.volume = Math.max(0, Math.min(1, envVol));

    if (!isPlaying || !activeScene?.audio || sceneElapsedSec < offset) {
      if (!audioEl.paused) {
        audioEl.pause();
      }
      if (!isPlaying) {
        audioEl.currentTime = 0;
      }
      return;
    }

    const src = getSceneRecordingUrl(projectId, activeScene.audio.fileName);
    const cacheTag = `${src}?t=${activeScene.audio.recordedAt}`;
    if (audioEl.getAttribute('data-scene-src') !== cacheTag) {
      audioEl.src = cacheTag;
      audioEl.setAttribute('data-scene-src', cacheTag);
      audioEl.currentTime = Math.max(0, sceneElapsedSec - offset);
    }

    if (audioEl.paused) {
      audioEl.play().catch(() => {});
    }
  }, [
    isPlaying,
    sceneElapsedSec,
    activeScene?.id,
    activeScene?.audio?.fileName,
    activeScene?.audio?.recordedAt,
    activeScene?.audioVolume,
    activeScene?.audioStartOffsetSec,
    activeScene?.audioFadeInSec,
    activeScene?.audioFadeOutSec,
    activeScene?.durationSec,
    projectId,
  ]);

  // Sync looping background music with ducking
  useEffect(() => {
    const musicEl = musicRef.current;
    if (!musicEl) return;

    if (!isPlaying || !backgroundMusic?.fileName) {
      if (!musicEl.paused) musicEl.pause();
      if (!isPlaying) musicEl.currentTime = 0;
      return;
    }

    const src = getProjectMediaUrl(projectId, backgroundMusic.fileName);
    if (musicEl.getAttribute('data-music-src') !== src) {
      musicEl.src = src;
      musicEl.setAttribute('data-music-src', src);
    }
    const voiceActive = Boolean(activeScene?.audio) && backgroundMusic.duckingDuringVoice;
    const targetVol = backgroundMusic.volume * (voiceActive ? 0.32 : 1);
    musicEl.volume = Math.max(0, Math.min(1, targetVol));
    musicEl.loop = true;

    if (musicEl.paused) {
      musicEl.play().catch(() => {});
    }
  }, [isPlaying, backgroundMusic, activeScene?.audio, projectId]);

  // Trigger Scene SFX clips when playhead passes startSec
  useEffect(() => {
    if (!isPlaying || !activeScene) {
      playedSfxRef.current.clear();
      return;
    }
    for (const clip of activeScene.sfxClips ?? []) {
      const key = `${activeScene.id}:${clip.id}`;
      if (
        sceneElapsedSec >= clip.startSec &&
        sceneElapsedSec <= clip.startSec + 0.35 &&
        !playedSfxRef.current.has(key)
      ) {
        playedSfxRef.current.add(key);
        const sfxAudio = new Audio(getProjectMediaUrl(projectId, clip.fileName));
        sfxAudio.volume = Math.max(0, Math.min(1, clip.volume ?? 0.7));
        sfxAudio.play().catch(() => {});
      }
    }
  }, [isPlaying, activeScene, sceneElapsedSec, projectId]);

  if (!activeScene) {
    return null;
  }

  const sceneDuration = sanitizeDuration(activeScene.durationSec);
  const sceneProgressPct = Math.min(100, (sceneElapsedSec / sceneDuration) * 100);
  const cam = evaluateCameraAtTime(activeScene.camera, sceneElapsedSec, activeScene);

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[540px] w-auto mx-auto'
      : aspectRatio === '1:1'
      ? 'aspect-square max-h-[520px] w-auto mx-auto'
      : 'aspect-video w-full';

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: StageSelectableKind,
    id: string
  ) => {
    e.stopPropagation();
    onSelectObjectId(id, kind);
    if (isPlaying) return;
    setDragging({ kind, id });
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: StageSelectableKind,
    id: string
  ) => {
    if (!dragging || dragging.id !== id || dragging.kind !== kind || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    let xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    let yPct = Math.max(8, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
    if (showGrid) {
      xPct = Math.round(xPct / 2.5) * 2.5;
      yPct = Math.round(yPct / 2.5) * 2.5;
    } else {
      xPct = Math.round(xPct * 10) / 10;
      yPct = Math.round(yPct * 10) / 10;
    }
    onDragObjectPosition(kind, id, xPct, yPct);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      setDragging(null);
      try {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    kind: StageSelectableKind,
    id: string,
    width: number,
    height: number
  ) => {
    e.stopPropagation();
    if (isPlaying || !onResizeObject) return;
    setResizing({
      kind,
      id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startW: width,
      startH: height,
    });
    (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!resizing || !stageRef.current || !onResizeObject) return;
    e.stopPropagation();
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - resizing.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - resizing.startClientY) / rect.height) * 100;
    const nextW = Math.max(8, Math.min(96, Math.round((resizing.startW + dxPct * 1.4) * 10) / 10));
    const nextH = Math.max(6, Math.min(92, Math.round((resizing.startH + dyPct * 1.4) * 10) / 10));
    onResizeObject(resizing.kind, resizing.id, nextW, nextH);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!resizing) return;
    e.stopPropagation();
    setResizing(null);
    try {
      (e.currentTarget as HTMLButtonElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <section
      aria-label={language === 'ar' ? 'معاينة المشهد' : 'Scene Preview'}
      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <audio ref={audioRef} preload="none" />
      <audio ref={musicRef} preload="none" />

      {/* Responsive Aspect Ratio Stage Frame */}
      <div className="bg-slate-900 p-3 sm:p-4 dark:bg-slate-950">
        <div
          ref={stageRef}
          data-testid="scene-preview-stage"
          onClick={() => onSelectObjectId(null)}
          className={`relative overflow-hidden rounded-lg bg-slate-950 select-none ${aspectClass}`}
        >
          {/* Offscreen/Behind WebGL Three.js Layer (composited into Canvas2D for parity) */}
          <div ref={stage3DHostRef} className="pointer-events-none absolute inset-0 opacity-0">
            {activeScene.scene3d?.enabled && (
              <Stage3DLayer
                config={activeScene.scene3d}
                localTimeSec={sceneElapsedSec}
                isPlaying={isPlaying}
                onRendered={drawFrame}
              />
            )}
          </div>

          {/* Unified Pixel-Parity Stage Canvas */}
          <canvas
            ref={canvasRef}
            data-testid="unified-stage-canvas"
            className="block h-full w-full"
          />

          {/* Top Audio & Music Badges */}
          <div className="pointer-events-none absolute top-2.5 end-3 z-20 flex items-center gap-1.5">
            {activeScene.audio && (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] font-semibold text-white">
                <Volume2 className="h-3 w-3 text-emerald-400" />
                <span>
                  {activeScene.audio.source === 'tts'
                    ? language === 'ar'
                      ? 'تعليق AI'
                      : 'AI TTS'
                    : language === 'ar'
                    ? 'صوت'
                    : 'Audio'}
                </span>
              </span>
            )}
            {backgroundMusic?.fileName && (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                <Music2 className="h-3 w-3" />
                <span>{language === 'ar' ? 'موسيقى' : 'Music'}</span>
              </span>
            )}
          </div>

          {/* Optional Alignment Snap Grid Overlay */}
          {!isPlaying && showGrid && (
            <div
              data-testid="stage-snap-grid"
              aria-hidden="true"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.18) 1px, transparent 1px)',
                backgroundSize: '10% 10%',
              }}
              className="pointer-events-none absolute inset-0 z-10"
            >
              <div className="absolute inset-y-0 left-1/2 w-px bg-sky-400/40" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-sky-400/40" />
            </div>
          )}

          {/* Interactive Drag Handles Layer (Shown while paused for precise spatial placement) */}
          {!isPlaying && (
            <div
              style={{
                transform: `scale(${cam.zoom}) rotate(${cam.rotationDeg}deg) translate(${cam.x}%, ${cam.y}%)`,
              }}
              className="pointer-events-none absolute inset-0 z-10 origin-center"
            >
              {/* Chalkboard Handles */}
              {(activeScene.chalkboards ?? []).map((board) => (
                <div
                  key={board.id}
                  onPointerDown={(e) => handlePointerDown(e, 'board', board.id)}
                  onPointerMove={(e) => handlePointerMove(e, 'board', board.id)}
                  onPointerUp={handlePointerUp}
                  style={{
                    left: `${board.x}%`,
                    top: `${board.y}%`,
                    width: `${board.width}%`,
                    height: `${board.height}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  title={board.title}
                  className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                    selectedId === board.id
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-transparent hover:border-white/40'
                  }`}
                >
                  {selectedId === board.id && onResizeObject && (
                    <button
                      type="button"
                      data-testid="stage-resize-handle"
                      aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                      onPointerDown={(e) =>
                        handleResizePointerDown(e, 'board', board.id, board.width, board.height)
                      }
                      onPointerMove={handleResizePointerMove}
                      onPointerUp={handleResizePointerUp}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                    />
                  )}
                </div>
              ))}

              {/* Animated Charts, Maps, Simulations & Process Diagrams Handles */}
              {(activeScene.charts ?? []).map((item) => (
                <div
                  key={item.id}
                  onPointerDown={(e) => handlePointerDown(e, 'chart', item.id)}
                  onPointerMove={(e) => handlePointerMove(e, 'chart', item.id)}
                  onPointerUp={handlePointerUp}
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.width}%`,
                    height: `${item.height}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  title={item.title}
                  className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                    selectedId === item.id
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-transparent hover:border-sky-300/50'
                  }`}
                >
                  {selectedId === item.id && onResizeObject && (
                    <button
                      type="button"
                      data-testid="stage-resize-handle"
                      aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                      onPointerDown={(e) =>
                        handleResizePointerDown(e, 'chart', item.id, item.width, item.height)
                      }
                      onPointerMove={handleResizePointerMove}
                      onPointerUp={handleResizePointerUp}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                    />
                  )}
                </div>
              ))}

              {(activeScene.maps ?? []).map((item) => (
                <div
                  key={item.id}
                  onPointerDown={(e) => handlePointerDown(e, 'map', item.id)}
                  onPointerMove={(e) => handlePointerMove(e, 'map', item.id)}
                  onPointerUp={handlePointerUp}
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.width}%`,
                    height: `${item.height}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  title={item.title}
                  className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                    selectedId === item.id
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-transparent hover:border-emerald-300/50'
                  }`}
                >
                  {selectedId === item.id && onResizeObject && (
                    <button
                      type="button"
                      data-testid="stage-resize-handle"
                      aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                      onPointerDown={(e) =>
                        handleResizePointerDown(e, 'map', item.id, item.width, item.height)
                      }
                      onPointerMove={handleResizePointerMove}
                      onPointerUp={handleResizePointerUp}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                    />
                  )}
                </div>
              ))}

              {(activeScene.simulations ?? []).map((item) => (
                <div
                  key={item.id}
                  onPointerDown={(e) => handlePointerDown(e, 'simulation', item.id)}
                  onPointerMove={(e) => handlePointerMove(e, 'simulation', item.id)}
                  onPointerUp={handlePointerUp}
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.width}%`,
                    height: `${item.height}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  title={item.title}
                  className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                    selectedId === item.id
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-transparent hover:border-indigo-300/50'
                  }`}
                >
                  {selectedId === item.id && onResizeObject && (
                    <button
                      type="button"
                      data-testid="stage-resize-handle"
                      aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                      onPointerDown={(e) =>
                        handleResizePointerDown(e, 'simulation', item.id, item.width, item.height)
                      }
                      onPointerMove={handleResizePointerMove}
                      onPointerUp={handleResizePointerUp}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                    />
                  )}
                </div>
              ))}

              {(activeScene.processSteps ?? []).map((item) => (
                <div
                  key={item.id}
                  onPointerDown={(e) => handlePointerDown(e, 'process', item.id)}
                  onPointerMove={(e) => handlePointerMove(e, 'process', item.id)}
                  onPointerUp={handlePointerUp}
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.width}%`,
                    height: `${item.height}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  title={item.title}
                  className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                    selectedId === item.id
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-transparent hover:border-fuchsia-300/50'
                  }`}
                >
                  {selectedId === item.id && onResizeObject && (
                    <button
                      type="button"
                      data-testid="stage-resize-handle"
                      aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                      onPointerDown={(e) =>
                        handleResizePointerDown(e, 'process', item.id, item.width, item.height)
                      }
                      onPointerMove={handleResizePointerMove}
                      onPointerUp={handleResizePointerUp}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                    />
                  )}
                </div>
              ))}

              {/* Articulated Character Handles */}
              {(activeScene.characters ?? []).map((ch) => {
                if (ch.hidden) return null;
                const boxH = Math.min(58, 34 * ch.scale);
                const boxW = Math.min(28, 13 * ch.scale);
                return (
                  <div
                    key={ch.id}
                    onPointerDown={(e) => handlePointerDown(e, 'character', ch.id)}
                    onPointerMove={(e) => handlePointerMove(e, 'character', ch.id)}
                    onPointerUp={handlePointerUp}
                    style={{
                      left: `${ch.x}%`,
                      top: `${ch.y}%`,
                      width: `${boxW}%`,
                      height: `${boxH}%`,
                      transform: 'translate(-50%, -65%)',
                    }}
                    title={`${ch.name} (${ch.defaultAction})`}
                    className={`pointer-events-auto absolute cursor-move rounded-lg border transition-colors ${
                      selectedId === ch.id
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-transparent hover:border-sky-300/60'
                    }`}
                  />
                );
              })}

              {/* 2D Elements Handles */}
              {(activeScene.elements ?? []).map((el) => {
                const state = evaluateElementAtTime(el, sceneElapsedSec);
                if (!state.visible || el.hidden) return null;
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => handlePointerDown(e, 'element', el.id)}
                    onPointerMove={(e) => handlePointerMove(e, 'element', el.id)}
                    onPointerUp={handlePointerUp}
                    style={{
                      left: `${state.x}%`,
                      top: `${state.y}%`,
                      width: `${el.width}%`,
                      height: `${el.height}%`,
                      transform: `translate(-50%, -50%) rotate(${state.rotationDeg}deg) scale(${state.scale})`,
                    }}
                    title={el.label}
                    className={`pointer-events-auto absolute cursor-move rounded border transition-colors ${
                      selectedId === el.id
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-transparent hover:border-white/40'
                    }`}
                  >
                    {selectedId === el.id && onResizeObject && (
                      <button
                        type="button"
                        data-testid="stage-resize-handle"
                        aria-label={language === 'ar' ? 'تغيير الحجم' : 'Resize'}
                        onPointerDown={(e) =>
                          handleResizePointerDown(e, 'element', el.id, el.width, el.height)
                        }
                        onPointerMove={handleResizePointerMove}
                        onPointerUp={handleResizePointerUp}
                        className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-slate-900 bg-amber-400 shadow"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Stage Progress Track */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1 bg-black/30">
            <div
              style={{ width: `${sceneProgressPct}%` }}
              className="h-full bg-blue-500 transition-all duration-100"
            />
          </div>
        </div>
      </div>

      {/* Transport & Timeline Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevScene}
            disabled={activeSceneIndex === 0}
            aria-label={t.prevScene}
            title={t.prevScene}
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t.prevScene}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span>{t.pausePreview}</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>{t.playPreview}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStopPlayback}
            aria-label={language === 'ar' ? 'إيقاف وإعادة ضبط المعاينة' : 'Stop and reset preview'}
            title={language === 'ar' ? 'إعادة إلى البداية' : 'Reset'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onNextScene}
            disabled={activeSceneIndex >= scenes.length - 1}
            aria-label={t.nextScene}
            title={t.nextScene}
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <span className="hidden sm:inline">{t.nextScene}</span>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {aspectRatio}
          </span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
            {formatDurationClock(totalElapsed)} / {formatDurationClock(totalProjectDuration)}
          </span>
        </div>
      </div>

      {/* Quick Scene Stepper Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        {scenes.map((scene, idx) => {
          const isCurrent = idx === activeSceneIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => onSelectSceneIndex(idx)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCurrent
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <span
                style={{ backgroundColor: scene.backgroundColor }}
                className="h-2.5 w-2.5 rounded-sm border border-black/15"
                aria-hidden="true"
              />
              <span className="tabular-nums">{idx + 1}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
