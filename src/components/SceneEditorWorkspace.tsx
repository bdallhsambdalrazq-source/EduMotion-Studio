import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BookmarkPlus,
  Calculator,
  Check,
  Clapperboard,
  FileJson,
  FileUp,
  Grid,
  HelpCircle,
  ImagePlus,
  Layers,
  Loader2,
  PenTool,
  Redo2,
  Save,
  Sparkles,
  ShieldCheck,
  Undo2,
  UserPlus,
  Video,
} from 'lucide-react';
import type {
  AppLanguage,
  AspectRatio,
  ChalkboardConfig,
  EditorMode,
  Project,
  MediaAsset,
  QuizItem,
  Scene,
  StageCharacterInstance,
  StudioSettings,
} from '../types/studio';
import {
  buildProjectExportPayload,
  createDefaultElement,
  createDefaultEnvironment,
  createDefaultScene,
  generateId,
  reorderScenes,
  sanitizeDuration,
} from '../utils/studioLogic';
import { analyzeProjectQuality } from '../utils/qualityChecker';
import { extractAudioEnvelopeFromUrl } from '../utils/proceduralAudio';
import {
  getProjectExportUrl,
  getSceneRecordingUrl,
  saveCustomTemplateApi,
} from '../services/api';
import { getUiText } from '../utils/i18n';
import { SceneListRail } from './SceneListRail';
import { StagePreview, type StageSelectableKind } from './StagePreview';
import { SceneInspector, type InspectorTab } from './SceneInspector';
import { TimelineEditor } from './TimelineEditor';
import { CharacterStudioModal } from './CharacterStudioModal';
import { AssetsLibraryModal } from './AssetsLibraryModal';
import { ChalkboardModal } from './ChalkboardModal';
import { QuizBuilderModal } from './QuizBuilderModal';
import { QualityCenterModal } from './QualityCenterModal';
import { AIDirectorModal } from './AIDirectorModal';
import { VisualToolsModal, type VisualToolTab } from './VisualToolsModal';
import { MathAccountingModal } from './MathAccountingModal';
import { MediaRecorderModal } from './MediaRecorderModal';
import { AIMediaStudioModal } from './AIMediaStudioModal';

const VideoExportModal = lazy(() =>
  import('./VideoExportModal').then((module) => ({
    default: module.VideoExportModal,
  }))
);

interface SceneEditorWorkspaceProps {
  project: Project;
  language: AppLanguage;
  studioSettings: StudioSettings;
  isExportMp4Open: boolean;
  onOpenExportMp4: () => void;
  onCloseExportMp4: () => void;
  onOpenImportModal: () => void;
  onOpenChannelLogo: () => void;
  onOpenPdfStudio: () => void;
  onSaveProject: (project: Project) => Promise<Project>;
  onProjectReplacedFromServer: (project: Project) => void;
  onBackToProjects: () => void;
}

export function SceneEditorWorkspace({
  project,
  language,
  studioSettings,
  isExportMp4Open,
  onOpenExportMp4: _onOpenExportMp4,
  onCloseExportMp4,
  onOpenImportModal,
  onOpenChannelLogo,
  onOpenPdfStudio,
  onSaveProject,
  onProjectReplacedFromServer,
  onBackToProjects,
}: SceneEditorWorkspaceProps) {
  const t = getUiText(language);
  const [draft, setDraft] = useState<Project>(project);
  const [historyPast, setHistoryPast] = useState<Project[]>([]);
  const [historyFuture, setHistoryFuture] = useState<Project[]>([]);

  const [activeSceneId, setActiveSceneId] = useState<string>(
    project.scenes[0]?.id ?? ''
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('scene');

  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [crashRecoveryDraft, setCrashRecoveryDraft] = useState<Project | null>(null);
  const [copiedObject, setCopiedObject] = useState<{ kind: StageSelectableKind; data: unknown } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Studio Tool Modals
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [isCharStudioOpen, setIsCharStudioOpen] = useState(false);
  const [isAssetsOpen, setIsAssetsOpen] = useState(false);
  const [isAiMediaOpen, setIsAiMediaOpen] = useState(false);
  const [editingBoard, setEditingBoard] = useState<ChalkboardConfig | null | undefined>(undefined);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [isQualityOpen, setIsQualityOpen] = useState(false);
  const [isAiDirectorSceneOpen, setIsAiDirectorSceneOpen] = useState(false);
  const [visualToolsState, setVisualToolsState] = useState<{
    open: boolean;
    tab: VisualToolTab;
    editingId?: string;
  } | null>(null);
  const [isMathLabOpen, setIsMathLabOpen] = useState(false);
  const [isMediaRecorderOpen, setIsMediaRecorderOpen] = useState(false);
  const [showGrid, setShowGrid] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [sceneElapsedSec, setSceneElapsedSec] = useState(0);

  const draftRef = useRef<Project>(draft);
  draftRef.current = draft;
  const saveTimerRef = useRef<number | null>(null);
  const savedAtRef = useRef<string>(project.updatedAt);

  useEffect(() => {
    setDraft(project);
    savedAtRef.current = project.updatedAt;
    setHistoryPast([]);
    setHistoryFuture([]);
    setActiveSceneId(project.scenes[0]?.id ?? '');
    setSelectedId(null);
    setSaveState('saved');
    setSaveError(null);
    setIsPlaying(false);
    setSceneElapsedSec(0);
    try {
      const rawCrash = localStorage.getItem(`edumotion_crash_draft_${project.id}`);
      if (rawCrash) {
        const parsed = JSON.parse(rawCrash) as Project;
        if (parsed && parsed.id === project.id && Array.isArray(parsed.scenes)) {
          setCrashRecoveryDraft(parsed);
        } else {
          setCrashRecoveryDraft(null);
        }
      } else {
        setCrashRecoveryDraft(null);
      }
    } catch {
      setCrashRecoveryDraft(null);
    }
  }, [project.id]);

  // Sync external updates (e.g. snapshot restore, ChannelLogoModal, PdfWorkbookStudioModal) when idle
  useEffect(() => {
    if (
      saveState === 'saved' &&
      project.updatedAt &&
      project.updatedAt !== savedAtRef.current
    ) {
      savedAtRef.current = project.updatedAt;
      setDraft(project);
    }
  }, [project, saveState]);

  // Keep channelLogo/mediaAssets/workbooks synchronized even while editing
  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      channelLogo: project.channelLogo,
      mediaAssets: project.mediaAssets ?? prev.mediaAssets,
      workbooks: project.workbooks ?? prev.workbooks,
    }));
  }, [project.channelLogo, project.mediaAssets, project.workbooks]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const persistNow = useCallback(
    async (targetProject: Project) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setSaveState('saving');
      setSaveError(null);
      try {
        const saved = await onSaveProject(targetProject);
        savedAtRef.current = saved.updatedAt;
        setSaveState('saved');
        setCrashRecoveryDraft(null);
        try { localStorage.removeItem(`edumotion_crash_draft_${saved.id}`); } catch {}
        return saved;
      } catch (err) {
        setSaveState('error');
        setSaveError(err instanceof Error ? err.message : 'تعذّر الحفظ المحلي.');
        throw err;
      }
    },
    [onSaveProject]
  );

  const scheduleAutoSave = useCallback(
    (nextDraft: Project, recordHistory = true) => {
      if (recordHistory) {
        setHistoryPast((prev) => [...prev.slice(-24), draftRef.current]);
        setHistoryFuture([]);
      }
      setDraft(nextDraft);
      setSaveState('dirty');
      try {
        localStorage.setItem(`edumotion_crash_draft_${nextDraft.id}`, JSON.stringify(nextDraft));
      } catch {}
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        persistNow(draftRef.current).catch(() => {});
      }, studioSettings.autoSaveIntervalMs || 450);
    },
    [persistNow, studioSettings.autoSaveIntervalMs]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [draftRef.current, ...prev.slice(0, 24)]);
    setDraft(previous);
    setSaveState('dirty');
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistNow(previous).catch(() => {});
    }, 350);
  }, [historyPast, persistNow]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [...prev.slice(-24), draftRef.current]);
    setDraft(next);
    setSaveState('dirty');
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistNow(next).catch(() => {});
    }, 350);
  }, [historyFuture, persistNow]);

  const activeSceneIndex = Math.max(
    0,
    draft.scenes.findIndex((s) => s.id === activeSceneId)
  );
  const activeScene = draft.scenes[activeSceneIndex] ?? draft.scenes[0];

  // Auto-extract audio amplitude envelope for lip-sync when scene audio changes
  useEffect(() => {
    if (!activeScene?.audio || !activeScene.characters?.length) return;
    const missingEnv = activeScene.characters.some((c) => !c.audioAmplitudeEnvelope?.length);
    if (!missingEnv) return;

    let cancelled = false;
    const url = getSceneRecordingUrl(draft.id, activeScene.audio.fileName);
    extractAudioEnvelopeFromUrl(url).then((env) => {
      if (cancelled || env.length === 0) return;
      setDraft((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) =>
          sc.id === activeScene.id
            ? {
                ...sc,
                characters: (sc.characters ?? []).map((c) => ({
                  ...c,
                  audioAmplitudeEnvelope: env,
                })),
              }
            : sc
        ),
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [activeScene?.id, activeScene?.audio?.fileName, activeScene?.characters?.length, draft.id]);

  // Smooth playback timer loop (~60ms ticks for 2D/3D + skeletal character animation)
  useEffect(() => {
    if (!isPlaying || draft.scenes.length === 0) return;

    const tickSec = 0.06;
    const interval = window.setInterval(() => {
      setSceneElapsedSec((prev) => {
        const current = draftRef.current.scenes[activeSceneIndex];
        if (!current) {
          setIsPlaying(false);
          return 0;
        }
        const duration = sanitizeDuration(current.durationSec);
        const nextElapsed = prev + tickSec;
        if (nextElapsed >= duration) {
          if (activeSceneIndex < draftRef.current.scenes.length - 1) {
            const nextScene = draftRef.current.scenes[activeSceneIndex + 1];
            setActiveSceneId(nextScene.id);
            setSelectedId(null);
            return 0;
          }
          setIsPlaying(false);
          return duration;
        }
        return nextElapsed;
      });
    }, tickSec * 1000);

    return () => window.clearInterval(interval);
  }, [isPlaying, activeSceneIndex, draft.scenes.length]);

  const handleUpdateActiveScene = useCallback(
    (patch: Partial<Scene>) => {
      if (!activeScene) return;
      const nextScenes = draftRef.current.scenes.map((scene) =>
        scene.id === activeScene.id ? { ...scene, ...patch } : scene
      );
      scheduleAutoSave({ ...draftRef.current, scenes: nextScenes });
    },
    [activeScene, scheduleAutoSave]
  );

  // Global keyboard shortcuts (Space, Ctrl+Z, Ctrl+Y, ArrowLeft/Right, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingText) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedId && activeScene) {
        const el = (activeScene.elements ?? []).find((x) => x.id === selectedId);
        const ch = (activeScene.characters ?? []).find((x) => x.id === selectedId);
        const bd = (activeScene.chalkboards ?? []).find((x) => x.id === selectedId);
        if (el) { e.preventDefault(); setCopiedObject({ kind: 'element', data: structuredClone(el) }); showToast(language === 'ar' ? 'تم نسخ العنصر' : 'Element copied'); }
        else if (ch) { e.preventDefault(); setCopiedObject({ kind: 'character', data: structuredClone(ch) }); showToast(language === 'ar' ? 'تم نسخ الشخصية' : 'Character copied'); }
        else if (bd) { e.preventDefault(); setCopiedObject({ kind: 'board', data: structuredClone(bd) }); showToast(language === 'ar' ? 'تم نسخ السبورة' : 'Chalkboard copied'); }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && copiedObject && activeScene) {
        e.preventDefault();
        if (copiedObject.kind === 'element') {
          const cloned = { ...(copiedObject.data as any), id: generateId('el'), x: Math.min(92, ((copiedObject.data as any).x ?? 50) + 4), y: Math.min(92, ((copiedObject.data as any).y ?? 50) + 4) };
          handleUpdateActiveScene({ elements: [...(activeScene.elements ?? []), cloned] });
          setSelectedId(cloned.id);
        } else if (copiedObject.kind === 'character') {
          const cloned = { ...(copiedObject.data as any), id: generateId('char'), x: Math.min(90, ((copiedObject.data as any).x ?? 50) + 6) };
          handleUpdateActiveScene({ characters: [...(activeScene.characters ?? []), cloned] });
          setSelectedId(cloned.id);
        } else if (copiedObject.kind === 'board') {
          const cloned = { ...(copiedObject.data as any), id: generateId('board'), x: Math.min(88, ((copiedObject.data as any).x ?? 50) + 4) };
          handleUpdateActiveScene({ chalkboards: [...(activeScene.chalkboards ?? []), cloned] });
          setSelectedId(cloned.id);
        }
        showToast(language === 'ar' ? 'تم لصق العنصر' : 'Pasted');
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSceneElapsedSec((prev) =>
          Math.min(sanitizeDuration(activeScene?.durationSec ?? 5), prev + 0.5)
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSceneElapsedSec((prev) => Math.max(0, prev - 0.5));
      } else if (e.key === 'Delete' && selectedId && activeScene) {
        if ((activeScene.elements ?? []).some((el) => el.id === selectedId)) {
          handleUpdateActiveScene({
            elements: (activeScene.elements ?? []).filter((el) => el.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.characters ?? []).some((ch) => ch.id === selectedId)) {
          handleUpdateActiveScene({
            characters: (activeScene.characters ?? []).filter((ch) => ch.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.chalkboards ?? []).some((b) => b.id === selectedId)) {
          handleUpdateActiveScene({
            chalkboards: (activeScene.chalkboards ?? []).filter((b) => b.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.charts ?? []).some((c) => c.id === selectedId)) {
          handleUpdateActiveScene({
            charts: (activeScene.charts ?? []).filter((c) => c.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.maps ?? []).some((m) => m.id === selectedId)) {
          handleUpdateActiveScene({
            maps: (activeScene.maps ?? []).filter((m) => m.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.simulations ?? []).some((s) => s.id === selectedId)) {
          handleUpdateActiveScene({
            simulations: (activeScene.simulations ?? []).filter((s) => s.id !== selectedId),
          });
          setSelectedId(null);
        } else if ((activeScene.processSteps ?? []).some((p) => p.id === selectedId)) {
          handleUpdateActiveScene({
            processSteps: (activeScene.processSteps ?? []).filter((p) => p.id !== selectedId),
          });
          setSelectedId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeScene, selectedId, copiedObject, language, handleUndo, handleRedo, handleUpdateActiveScene]);

  const handleServerAudioUpdate = (updatedFromServer: Project) => {
    setDraft((prev) => ({
      ...prev,
      updatedAt: updatedFromServer.updatedAt,
      mediaAssets: updatedFromServer.mediaAssets ?? prev.mediaAssets,
      scenes: prev.scenes.map((localScene) => {
        const serverMatch = updatedFromServer.scenes.find((s) => s.id === localScene.id);
        return serverMatch ? { ...localScene, audio: serverMatch.audio } : localScene;
      }),
    }));
    onProjectReplacedFromServer(updatedFromServer);
  };

  const handleSelectScene = (sceneId: string) => {
    setActiveSceneId(sceneId);
    setSelectedId(null);
    setSceneElapsedSec(0);
  };

  const handleAddScene = () => {
    const newScene = createDefaultScene(draft.scenes.length);
    const nextDraft: Project = {
      ...draft,
      scenes: [...draft.scenes, newScene],
    };
    setActiveSceneId(newScene.id);
    setSelectedId(null);
    setSceneElapsedSec(0);
    setIsPlaying(false);
    scheduleAutoSave(nextDraft);
  };

  const handleDuplicateScene = (sceneId: string) => {
    const idx = draft.scenes.findIndex((s) => s.id === sceneId);
    if (idx === -1) return;
    const source = draft.scenes[idx];
    const cloned: Scene = {
      ...source,
      id: generateId('scn'),
      title: `${source.title} (${language === 'ar' ? 'نسخة' : 'Copy'})`,
      audio: null,
      elements: (source.elements ?? []).map((el) => ({
        ...el,
        id: generateId('el'),
        keyframes: el.keyframes.map((k) => ({ ...k, id: generateId('kf') })),
      })),
      characters: (source.characters ?? []).map((ch) => ({
        ...ch,
        id: generateId('chr'),
      })),
      chalkboards: (source.chalkboards ?? []).map((b) => ({
        ...b,
        id: generateId('brd'),
      })),
      charts: (source.charts ?? []).map((c) => ({ ...c, id: generateId('cht') })),
      maps: (source.maps ?? []).map((m) => ({ ...m, id: generateId('map') })),
      simulations: (source.simulations ?? []).map((s) => ({ ...s, id: generateId('sim') })),
      processSteps: (source.processSteps ?? []).map((p) => ({ ...p, id: generateId('prc') })),
      subtitles: (source.subtitles ?? []).map((c) => ({ ...c, id: generateId('sub') })),
    };
    const nextScenes = [...draft.scenes];
    nextScenes.splice(idx + 1, 0, cloned);
    setActiveSceneId(cloned.id);
    setSelectedId(null);
    setSceneElapsedSec(0);
    scheduleAutoSave({ ...draft, scenes: nextScenes });
  };

  const handleMoveScene = (fromIndex: number, toIndex: number) => {
    const nextScenes = reorderScenes(draft.scenes, fromIndex, toIndex);
    if (nextScenes === draft.scenes) return;
    scheduleAutoSave({ ...draft, scenes: nextScenes });
  };

  const handleDeleteScene = (sceneId: string) => {
    if (draft.scenes.length <= 1) return;
    const idx = draft.scenes.findIndex((s) => s.id === sceneId);
    const nextScenes = draft.scenes.filter((s) => s.id !== sceneId);
    if (activeSceneId === sceneId) {
      const fallback = nextScenes[Math.max(0, idx - 1)] ?? nextScenes[0];
      setActiveSceneId(fallback.id);
      setSelectedId(null);
      setSceneElapsedSec(0);
    }
    setIsPlaying(false);
    scheduleAutoSave({ ...draft, scenes: nextScenes });
  };

  const handleDragObjectPosition = (
    kind: StageSelectableKind,
    id: string,
    nextX: number,
    nextY: number
  ) => {
    if (!activeScene) return;
    const snap = (val: number) => (showGrid ? Math.round(val / 2) * 2 : val);
    const sx = snap(nextX);
    const sy = snap(nextY);
    if (kind === 'element') {
      const nextElements = (activeScene.elements ?? []).map((el) => {
        if (el.id !== id || el.locked) return el;
        const dx = sx - el.x;
        const dy = sy - el.y;
        return {
          ...el,
          x: sx,
          y: sy,
          keyframes: el.keyframes.map((kf) => ({
            ...kf,
            x: Math.max(5, Math.min(95, Math.round((kf.x + dx) * 10) / 10)),
            y: Math.max(5, Math.min(95, Math.round((kf.y + dy) * 10) / 10)),
          })),
        };
      });
      handleUpdateActiveScene({ elements: nextElements });
    } else if (kind === 'character') {
      const nextChars = (activeScene.characters ?? []).map((ch) =>
        ch.id === id && !ch.locked ? { ...ch, x: sx, y: sy } : ch
      );
      handleUpdateActiveScene({ characters: nextChars });
    } else if (kind === 'board') {
      const nextBoards = (activeScene.chalkboards ?? []).map((b) =>
        b.id === id ? { ...b, x: sx, y: sy } : b
      );
      handleUpdateActiveScene({ chalkboards: nextBoards });
    } else if (kind === 'chart') {
      handleUpdateActiveScene({
        charts: (activeScene.charts ?? []).map((c) =>
          c.id === id ? { ...c, x: sx, y: sy } : c
        ),
      });
    } else if (kind === 'map') {
      handleUpdateActiveScene({
        maps: (activeScene.maps ?? []).map((m) =>
          m.id === id ? { ...m, x: sx, y: sy } : m
        ),
      });
    } else if (kind === 'simulation') {
      handleUpdateActiveScene({
        simulations: (activeScene.simulations ?? []).map((s) =>
          s.id === id ? { ...s, x: sx, y: sy } : s
        ),
      });
    } else if (kind === 'process') {
      handleUpdateActiveScene({
        processSteps: (activeScene.processSteps ?? []).map((p) =>
          p.id === id ? { ...p, x: sx, y: sy } : p
        ),
      });
    }
  };

  const handleResizeObject = (
    kind: StageSelectableKind,
    id: string,
    nextWidth: number,
    nextHeight: number
  ) => {
    if (!activeScene) return;
    if (kind === 'element') {
      handleUpdateActiveScene({
        elements: (activeScene.elements ?? []).map((el) =>
          el.id === id && !el.locked
            ? { ...el, width: nextWidth, height: nextHeight }
            : el
        ),
      });
    } else if (kind === 'board') {
      handleUpdateActiveScene({
        chalkboards: (activeScene.chalkboards ?? []).map((b) =>
          b.id === id ? { ...b, width: nextWidth, height: nextHeight } : b
        ),
      });
    } else if (kind === 'chart') {
      handleUpdateActiveScene({
        charts: (activeScene.charts ?? []).map((c) =>
          c.id === id ? { ...c, width: nextWidth, height: nextHeight } : c
        ),
      });
    } else if (kind === 'map') {
      handleUpdateActiveScene({
        maps: (activeScene.maps ?? []).map((m) =>
          m.id === id ? { ...m, width: nextWidth, height: nextHeight } : m
        ),
      });
    } else if (kind === 'simulation') {
      handleUpdateActiveScene({
        simulations: (activeScene.simulations ?? []).map((s) =>
          s.id === id ? { ...s, width: nextWidth, height: nextHeight } : s
        ),
      });
    } else if (kind === 'process') {
      handleUpdateActiveScene({
        processSteps: (activeScene.processSteps ?? []).map((p) =>
          p.id === id ? { ...p, width: nextWidth, height: nextHeight } : p
        ),
      });
    }
  };

  const handleSeekGlobalTime = (globalTimeSec: number) => {
    let cursor = 0;
    for (const sc of draft.scenes) {
      const dur = sanitizeDuration(sc.durationSec);
      if (globalTimeSec <= cursor + dur || sc === draft.scenes[draft.scenes.length - 1]) {
        setActiveSceneId(sc.id);
        setSceneElapsedSec(Math.max(0, Math.min(dur, globalTimeSec - cursor)));
        return;
      }
      cursor += dur;
    }
  };

  const handleBack = async () => {
    setIsPlaying(false);
    if (saveState === 'dirty') {
      try {
        await persistNow(draftRef.current);
      } catch {
        return;
      }
    }
    onBackToProjects();
  };

  const handleSaveAsTemplate = async () => {
    await saveCustomTemplateApi({
      id: generateId('tpl'),
      nameAr: draft.title,
      nameEn: draft.title,
      subjectAr: draft.subject || 'تعليمي',
      subjectEn: draft.subject || 'Educational',
      aspectRatio: draft.aspectRatio ?? '16:9',
      descriptionAr: draft.description || 'قالب محفوظ من المشروع',
      descriptionEn: draft.description || 'Saved custom project template',
      isBuiltIn: false,
      project: {
        title: draft.title,
        description: draft.description,
        language: draft.language,
        aspectRatio: draft.aspectRatio,
        gradeLevel: draft.gradeLevel,
        subject: draft.subject,
        learningObjectives: draft.learningObjectives,
        quizzes: draft.quizzes,
        backgroundMusic: draft.backgroundMusic,
        scenes: draft.scenes,
      },
    });
    showToast(language === 'ar' ? 'تم حفظ المشروع كقالب جاهز!' : 'Saved as project template!');
  };

  const qaIssuesCount = useMemo(
    () => analyzeProjectQuality(draft).filter((i) => i.severity !== 'info').length,
    [draft]
  );

  const exportJsonPreview = JSON.stringify(buildProjectExportPayload(draft), null, 2);
  const editorMode: EditorMode = draft.editorMode ?? studioSettings.editorMode ?? 'pro';

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
      {/* Studio Editor Sub-Toolbar */}
      <div className="mb-4 space-y-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>{t.backToProjects}</span>
            </button>

            <div className="min-w-0 flex-1">
              <label htmlFor="editor-project-title" className="sr-only">
                {language === 'ar' ? 'عنوان المشروع' : 'Project Title'}
              </label>
              <input
                id="editor-project-title"
                type="text"
                value={draft.title}
                onChange={(e) => scheduleAutoSave({ ...draft, title: e.target.value })}
                className="w-full max-w-md rounded-md border border-transparent bg-transparent px-2 py-1 text-base font-extrabold text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="text-xs font-semibold">
              {saveState === 'saving' && (
                <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t.savingAtomic}</span>
                </span>
              )}
              {saveState === 'saved' && (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>{t.savedLocally}</span>
                </span>
              )}
              {saveState === 'dirty' && (
                <span className="text-amber-700 dark:text-amber-400">{t.unsavedChanges}</span>
              )}
              {saveState === 'error' && (
                <span className="text-red-700 dark:text-red-400">{saveError || 'Save Error'}</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              title="Undo (Ctrl+Z)"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyFuture.length === 0}
              title="Redo (Ctrl+Y)"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>{t.importFiles}</span>
            </button>

            <button
              type="button"
              onClick={() => persistNow(draftRef.current).catch(() => {})}
              disabled={saveState === 'saving'}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{t.saveNow}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowJsonModal(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Pro Production Tools Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsCharStudioOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'استوديو الشخصيات' : 'Characters'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAssetsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'الأصول والخلفيات' : 'Assets & Audio'}</span>
            </button>

            <button
              type="button"
              onClick={() => setEditingBoard(activeScene?.chalkboards?.[0] ?? null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'السبورة والمعادلات' : 'Chalkboard'}</span>
            </button>

            <button
              type="button"
              data-testid="open-visual-tools-btn"
              onClick={() => setVisualToolsState({ open: true, tab: 'chart' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'الرسوم والخرائط والمحاكاة' : 'Charts & Sim'}</span>
            </button>

            <button
              type="button"
              data-testid="open-math-lab-btn"
              onClick={() => setIsMathLabOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'الرياضيات والمحاسبة' : 'Math & Accounting'}</span>
            </button>

            <button
              type="button"
              data-testid="editor-pdf-studio-btn"
              onClick={onOpenPdfStudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'استوديو PDF' : 'PDF Studio'}</span>
            </button>

            <button
              type="button"
              data-testid="open-ai-media-studio-btn"
              onClick={() => setIsAiMediaOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-200 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'توليد صور وفيديو' : 'AI Images & Video'}</span>
            </button>

            <button
              type="button"
              data-testid="open-media-recorder-btn"
              onClick={() => setIsMediaRecorderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 cursor-pointer"
            >
              <Video className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'تسجيل الشاشة/الكاميرا' : 'Screen/Cam'}</span>
            </button>

            <button
              type="button"
              data-testid="editor-channel-logo-btn"
              onClick={onOpenChannelLogo}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                draft.channelLogo?.enabled
                  ? 'border-blue-400 bg-blue-100 text-blue-950 dark:border-blue-700 dark:bg-blue-900/60 dark:text-blue-100'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'لوجو القناة' : 'Channel Logo'}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-grid-btn"
              onClick={() => setShowGrid((g) => !g)}
              aria-pressed={showGrid}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                showGrid
                  ? 'border-blue-500 bg-blue-50 text-blue-900 dark:border-blue-600 dark:bg-blue-950/60 dark:text-blue-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'الشبكة' : 'Grid'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsQuizOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span>{language === 'ar' ? `الاختبارات (${draft.quizzes?.length ?? 0})` : `Quizzes (${draft.quizzes?.length ?? 0})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAiDirectorSceneOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'المخرج الذكي' : 'AI Director'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsQualityOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <ShieldCheck className={`h-3.5 w-3.5 ${qaIssuesCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
              <span>
                {language === 'ar' ? 'فحص الجودة' : 'Quality'}
                {qaIssuesCount > 0 ? ` (${qaIssuesCount})` : ''}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {crashRecoveryDraft && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <span>
            {language === 'ar'
              ? 'تم العثور على مسودة غير محفوظة من جلسة سابقة أُغلقت فجأة. هل تريد استعادتها؟'
              : 'An unsaved draft from an unexpected close was found. Restore it?'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                scheduleAutoSave(crashRecoveryDraft, true);
                setCrashRecoveryDraft(null);
                showToast(language === 'ar' ? 'تمت استعادة المسودة غير المحفوظة' : 'Unsaved draft restored');
              }}
              className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              {language === 'ar' ? 'استعادة المسودة' : 'Restore Draft'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCrashRecoveryDraft(null);
                try { localStorage.removeItem(`edumotion_crash_draft_${project.id}`); } catch {}
              }}
              className="rounded-lg border border-amber-400 px-3 py-1 font-bold hover:bg-amber-100 dark:hover:bg-amber-900 cursor-pointer"
            >
              {language === 'ar' ? 'تجاهل' : 'Discard'}
            </button>
          </div>
        </div>
      )}
      {toastMsg && (
              <span className="rounded bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200">
                {toastMsg}
              </span>
            )}
            <select
              aria-label={language === 'ar' ? 'نسبة الأبعاد' : 'Aspect Ratio'}
              value={draft.aspectRatio ?? '16:9'}
              onChange={(e) =>
                scheduleAutoSave({ ...draft, aspectRatio: e.target.value as AspectRatio })
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16 Shorts</option>
              <option value="1:1">1:1 Square</option>
            </select>

            <select
              aria-label={language === 'ar' ? 'وضع المحرر' : 'Editor Mode'}
              value={editorMode}
              onChange={(e) =>
                scheduleAutoSave({ ...draft, editorMode: e.target.value as EditorMode })
              }
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="pro">{language === 'ar' ? 'وضع محترف' : 'Pro'}</option>
              <option value="beginner">{language === 'ar' ? 'وضع مبسط' : 'Beginner'}</option>
            </select>

            <button
              type="button"
              onClick={handleSaveAsTemplate}
              title={language === 'ar' ? 'حفظ كقالب قابل لإعادة الاستخدام' : 'Save Project as Template'}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{language === 'ar' ? 'حفظ كقالب' : 'Template'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3-Pane Studio Authoring Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)_370px] lg:items-start">
        <div className="order-3 lg:order-1">
          <SceneListRail
            scenes={draft.scenes}
            activeSceneId={activeScene?.id ?? ''}
            language={language}
            onSelectScene={handleSelectScene}
            onAddScene={handleAddScene}
            onDuplicateScene={handleDuplicateScene}
            onMoveScene={handleMoveScene}
            onDeleteScene={handleDeleteScene}
          />
        </div>

        <div className="order-1 lg:order-2">
          <StagePreview
            projectId={draft.id}
            aspectRatio={draft.aspectRatio ?? '16:9'}
            backgroundMusic={draft.backgroundMusic}
            quizzes={draft.quizzes}
            mediaAssets={draft.mediaAssets}
            scenes={draft.scenes}
            activeSceneIndex={activeSceneIndex}
            isPlaying={isPlaying}
            sceneElapsedSec={sceneElapsedSec}
            selectedId={selectedId}
            language={language}
            previewQuality={studioSettings.previewQuality}
            enableAutoBlink={studioSettings.enableAutoBlink}
            channelLogo={draft.channelLogo ?? null}
            showGrid={showGrid}
            onTogglePlay={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                const currentDuration = activeScene
                  ? sanitizeDuration(activeScene.durationSec)
                  : 0;
                if (sceneElapsedSec >= currentDuration) {
                  setSceneElapsedSec(0);
                }
                setIsPlaying(true);
              }
            }}
            onStopPlayback={() => {
              setIsPlaying(false);
              setSceneElapsedSec(0);
              if (draft.scenes[0]) {
                setActiveSceneId(draft.scenes[0].id);
              }
            }}
            onPrevScene={() => {
              if (activeSceneIndex > 0) {
                setActiveSceneId(draft.scenes[activeSceneIndex - 1].id);
                setSelectedId(null);
                setSceneElapsedSec(0);
              }
            }}
            onNextScene={() => {
              if (activeSceneIndex < draft.scenes.length - 1) {
                setActiveSceneId(draft.scenes[activeSceneIndex + 1].id);
                setSelectedId(null);
                setSceneElapsedSec(0);
              }
            }}
            onSelectSceneIndex={(idx) => {
              const target = draft.scenes[idx];
              if (target) {
                setActiveSceneId(target.id);
                setSelectedId(null);
                setSceneElapsedSec(0);
              }
            }}
            onSelectObjectId={(id, kind) => {
              setSelectedId(id);
              if (kind === 'character') setInspectorTab('characters');
              else if (
                kind === 'element' ||
                kind === 'board' ||
                kind === 'chart' ||
                kind === 'map' ||
                kind === 'simulation' ||
                kind === 'process'
              ) {
                setInspectorTab('elements');
              }
            }}
            onDragObjectPosition={handleDragObjectPosition}
            onResizeObject={handleResizeObject}
          />
        </div>

        {activeScene && (
          <div className="order-2 lg:order-3">
            <SceneInspector
              projectId={draft.id}
              scene={activeScene}
              sceneIndex={activeSceneIndex}
              sceneElapsedSec={sceneElapsedSec}
              selectedId={selectedId}
              activeTab={inspectorTab}
              editorMode={editorMode}
              mediaAssets={draft.mediaAssets ?? []}
              quizzes={draft.quizzes ?? []}
              backgroundMusic={draft.backgroundMusic}
              language={language}
              onChangeTab={setInspectorTab}
              onSelectObjectId={setSelectedId}
              onUpdateScene={handleUpdateActiveScene}
              onUpdateMusic={(track) =>
                scheduleAutoSave({ ...draft, backgroundMusic: track })
              }
              onProjectUpdated={handleServerAudioUpdate}
              onOpenImportModal={onOpenImportModal}
              onOpenCharacterStudio={() => setIsCharStudioOpen(true)}
              onOpenAssetsLibrary={() => setIsAssetsOpen(true)}
              onOpenChalkboardModal={(board) => setEditingBoard(board)}
              onOpenAiDirectorSingleScene={() => setIsAiDirectorSceneOpen(true)}
              onOpenVisualTools={(tab, existingId) =>
                setVisualToolsState({ open: true, tab, editingId: existingId })
              }
              onOpenMathLab={() => setIsMathLabOpen(true)}
              onOpenMediaRecorder={() => setIsMediaRecorderOpen(true)}
            />
          </div>
        )}
      </div>

      {/* Multi-Track Timeline */}
      <TimelineEditor
        scenes={draft.scenes}
        backgroundMusic={draft.backgroundMusic}
        activeSceneIndex={activeSceneIndex}
        sceneElapsedSec={sceneElapsedSec}
        selectedId={selectedId}
        language={language}
        onSeekGlobalTime={handleSeekGlobalTime}
        onSelectObject={(sceneIdx, id, kind) => {
          const target = draft.scenes[sceneIdx];
          if (target) {
            setActiveSceneId(target.id);
            setSelectedId(id);
            if (kind === 'character') setInspectorTab('characters');
            else setInspectorTab('elements');
          }
        }}
        onMoveScene={handleMoveScene}
        onSplitScene={() => {
          if (!activeScene) return;
          const dur = sanitizeDuration(activeScene.durationSec);
          if (dur < 2) return;
          const splitAt = Math.max(1, Math.min(dur - 1, Math.round(sceneElapsedSec || dur / 2)));
          const firstHalf: Scene = { ...activeScene, durationSec: splitAt };
          const secondHalf: Scene = {
            ...structuredClone(activeScene),
            id: generateId('scene'),
            title: `${activeScene.title} (2)`,
            durationSec: Math.max(1, dur - splitAt),
          };
          const nextScenes = [
            ...draft.scenes.slice(0, activeSceneIndex),
            firstHalf,
            secondHalf,
            ...draft.scenes.slice(activeSceneIndex + 1),
          ];
          scheduleAutoSave({ ...draft, scenes: nextScenes });
          setActiveSceneId(secondHalf.id);
          setSceneElapsedSec(0);
          showToast(language === 'ar' ? 'تم تقسيم المشهد' : 'Scene split');
        }}
        onMergeNextScene={() => {
          if (!activeScene || activeSceneIndex >= draft.scenes.length - 1) return;
          const nextSc = draft.scenes[activeSceneIndex + 1];
          const merged: Scene = {
            ...activeScene,
            durationSec: sanitizeDuration(activeScene.durationSec) + sanitizeDuration(nextSc.durationSec),
            narrationText: [activeScene.narrationText, nextSc.narrationText].filter(Boolean).join(' '),
            elements: [...(activeScene.elements ?? []), ...(nextSc.elements ?? [])],
            characters: [...(activeScene.characters ?? []), ...(nextSc.characters ?? [])],
            subtitles: [...(activeScene.subtitles ?? []), ...(nextSc.subtitles ?? [])],
          };
          const nextScenes = [
            ...draft.scenes.slice(0, activeSceneIndex),
            merged,
            ...draft.scenes.slice(activeSceneIndex + 2),
          ];
          scheduleAutoSave({ ...draft, scenes: nextScenes });
          showToast(language === 'ar' ? 'تم دمج المشهدين' : 'Scenes merged');
        }}
      />

      {/* Modals */}
      <CharacterStudioModal
        isOpen={isCharStudioOpen}
        language={language}
        hasActiveScene={Boolean(activeScene)}
        onClose={() => setIsCharStudioOpen(false)}
        onInsertCharacter={(char: StageCharacterInstance) => {
          if (!activeScene) return;
          const existing = activeScene.characters ?? [];
          const slots = [24, 76, 48, 36, 64];
          const slotX = slots[existing.length % slots.length];
          const placedChar: StageCharacterInstance = {
            ...char,
            x: slotX,
            y: 84,
            flipX: existing.length % 2 === 1 ? !char.flipX : char.flipX,
          };
          handleUpdateActiveScene({
            characters: [...existing, placedChar],
          });
          setSelectedId(placedChar.id);
          setInspectorTab('characters');
        }}
      />

      <AIMediaStudioModal
        isOpen={isAiMediaOpen}
        language={language}
        project={draft}
        onClose={() => setIsAiMediaOpen(false)}
        onProjectUpdated={(updated) => {
          onProjectReplacedFromServer(updated);
          setDraft(updated);
          draftRef.current = updated;
          savedAtRef.current = updated.updatedAt;
          setSaveState('saved');
          showToast(language === 'ar' ? 'تم تحديث أصول المشروع.' : 'Project assets updated.');
        }}
        onInsertAsset={(asset: MediaAsset) => {
          if (!activeScene) {
            showToast(language === 'ar' ? 'تم حفظ الوسيط. افتح مشهدًا لإضافته إليه.' : 'Asset saved. Open a scene to insert it.');
            return;
          }
          if (asset.kind !== 'image' && asset.kind !== 'video') return;
          const element = createDefaultElement(asset.kind, activeScene.durationSec, {
            assetId: asset.id,
            assetFileName: asset.fileName,
            label: asset.originalName || (asset.kind === 'image' ? 'صورة مولدة' : 'فيديو مولد'),
            x: 50,
            y: 48,
            width: 58,
            height: 58,
          });
          handleUpdateActiveScene({ elements: [...(activeScene.elements ?? []), element] });
          setSelectedId(element.id);
          setInspectorTab('elements');
          showToast(language === 'ar' ? 'تمت إضافة الوسيط إلى المشهد الحالي.' : 'Media added to the active scene.');
        }}
      />

      <AssetsLibraryModal
        isOpen={isAssetsOpen}
        language={language}
        projectId={draft.id}
        onProjectUpdated={(uploadedProject) => {
          const current = draftRef.current;
          const updated = { ...current, mediaAssets: uploadedProject.mediaAssets };
          onProjectReplacedFromServer(updated);
          setDraft(updated);
          draftRef.current = updated;
          savedAtRef.current = updated.updatedAt;
          setSaveState('saved');
        }}
        hasActiveScene={Boolean(activeScene)}
        sceneDurationSec={activeScene?.durationSec ?? 6}
        sceneElapsedSec={sceneElapsedSec}
        onClose={() => setIsAssetsOpen(false)}
        onApplyEnvironment={(preset, baseColor) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            backgroundColor: baseColor,
            environment: {
              ...(activeScene.environment ?? createDefaultEnvironment()),
              preset,
            },
          });
        }}
        onInsertElement={(el) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            elements: [...(activeScene.elements ?? []), el],
          });
          setSelectedId(el.id);
          setInspectorTab('elements');
        }}
        onApplyParticles={(type) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            particles: { type, intensity: activeScene.particles?.intensity ?? 0.5 },
          });
        }}
        onAttachMusicTrack={(track) => {
          scheduleAutoSave({ ...draft, backgroundMusic: track });
          showToast(language === 'ar' ? 'تم ربط موسيقى الخلفية بالمشروع.' : 'Attached background music.');
        }}
        onAttachSceneSfx={(clip) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            sfxClips: [...(activeScene.sfxClips ?? []), clip],
          });
          showToast(language === 'ar' ? 'تمت إضافة المؤثر الصوتي.' : 'Attached SFX clip.');
        }}
        onOpenCharacterStudio={() => setIsCharStudioOpen(true)}
        onOpenImportModal={onOpenImportModal}
      />

      <ChalkboardModal
        isOpen={editingBoard !== undefined}
        language={language}
        sceneDurationSec={activeScene?.durationSec ?? 8}
        existingBoard={editingBoard ?? null}
        onClose={() => setEditingBoard(undefined)}
        onSaveBoard={(savedBoard) => {
          if (!activeScene) return;
          const existing = activeScene.chalkboards ?? [];
          const found = existing.some((b) => b.id === savedBoard.id);
          handleUpdateActiveScene({
            chalkboards: found
              ? existing.map((b) => (b.id === savedBoard.id ? savedBoard : b))
              : [...existing, savedBoard],
          });
          setInspectorTab('elements');
        }}
      />

      <QuizBuilderModal
        isOpen={isQuizOpen}
        project={draft}
        language={language}
        onClose={() => setIsQuizOpen(false)}
        onUpdateQuizzes={(quizzes: QuizItem[]) =>
          scheduleAutoSave({ ...draft, quizzes })
        }
        onUpdateQuestionBank={(questionBank: QuizItem[]) =>
          scheduleAutoSave({ ...draft, questionBank })
        }
        onUpdateAttempts={(quizAttempts) =>
          scheduleAutoSave({ ...draft, quizAttempts })
        }
        onInsertQuizScene={(quiz: QuizItem) => {
          const newScene: Scene = {
            ...createDefaultScene(draft.scenes.length),
            title: language === 'ar' ? 'اختبار تفاعلي سريع' : 'Interactive Quiz Check',
            narrationText: quiz.question,
            durationSec: quiz.timeLimitSec || 10,
            backgroundColor: '#0F172A',
            quizCardId: quiz.id,
          };
          scheduleAutoSave({
            ...draft,
            scenes: [...draft.scenes, newScene],
          });
          setActiveSceneId(newScene.id);
        }}
      />

      <VisualToolsModal
        isOpen={Boolean(visualToolsState?.open)}
        language={language}
        sceneDurationSec={activeScene?.durationSec ?? 8}
        initialTab={visualToolsState?.tab ?? 'chart'}
        editingChart={
          visualToolsState?.tab === 'chart' && visualToolsState.editingId
            ? (activeScene?.charts ?? []).find((c) => c.id === visualToolsState.editingId) ?? null
            : null
        }
        editingMap={
          visualToolsState?.tab === 'map' && visualToolsState.editingId
            ? (activeScene?.maps ?? []).find((m) => m.id === visualToolsState.editingId) ?? null
            : null
        }
        editingSimulation={
          visualToolsState?.tab === 'simulation' && visualToolsState.editingId
            ? (activeScene?.simulations ?? []).find((s) => s.id === visualToolsState.editingId) ?? null
            : null
        }
        editingProcess={
          visualToolsState?.tab === 'process' && visualToolsState.editingId
            ? (activeScene?.processSteps ?? []).find((p) => p.id === visualToolsState.editingId) ?? null
            : null
        }
        onClose={() => setVisualToolsState(null)}
        onSaveChart={(chart) => {
          if (!activeScene) return;
          const existing = activeScene.charts ?? [];
          const found = existing.some((c) => c.id === chart.id);
          handleUpdateActiveScene({
            charts: found
              ? existing.map((c) => (c.id === chart.id ? chart : c))
              : [...existing, chart],
          });
          setSelectedId(chart.id);
          setInspectorTab('elements');
        }}
        onSaveMap={(map) => {
          if (!activeScene) return;
          const existing = activeScene.maps ?? [];
          const found = existing.some((m) => m.id === map.id);
          handleUpdateActiveScene({
            maps: found
              ? existing.map((m) => (m.id === map.id ? map : m))
              : [...existing, map],
          });
          setSelectedId(map.id);
          setInspectorTab('elements');
        }}
        onSaveSimulation={(sim) => {
          if (!activeScene) return;
          const existing = activeScene.simulations ?? [];
          const found = existing.some((s) => s.id === sim.id);
          handleUpdateActiveScene({
            simulations: found
              ? existing.map((s) => (s.id === sim.id ? sim : s))
              : [...existing, sim],
          });
          setSelectedId(sim.id);
          setInspectorTab('elements');
        }}
        onSaveProcess={(proc) => {
          if (!activeScene) return;
          const existing = activeScene.processSteps ?? [];
          const found = existing.some((p) => p.id === proc.id);
          handleUpdateActiveScene({
            processSteps: found
              ? existing.map((p) => (p.id === proc.id ? proc : p))
              : [...existing, proc],
          });
          setSelectedId(proc.id);
          setInspectorTab('elements');
        }}
      />

      <MathAccountingModal
        isOpen={isMathLabOpen}
        language={language}
        sceneDurationSec={activeScene?.durationSec ?? 8}
        onClose={() => setIsMathLabOpen(false)}
        onInsertChalkboard={(board) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            chalkboards: [...(activeScene.chalkboards ?? []), board],
          });
          setSelectedId(board.id);
          setInspectorTab('elements');
          showToast(language === 'ar' ? 'تمت إضافة السبورة الرياضية/المحاسبية إلى المشهد.' : 'Added board to scene.');
        }}
        onInsertChart={(chart) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            charts: [...(activeScene.charts ?? []), chart],
          });
          setSelectedId(chart.id);
          setInspectorTab('elements');
          showToast(language === 'ar' ? 'تمت إضافة الرسم البياني إلى المشهد.' : 'Added chart to scene.');
        }}
        onInsertSimulation={(sim) => {
          if (!activeScene) return;
          handleUpdateActiveScene({
            simulations: [...(activeScene.simulations ?? []), sim],
          });
          setSelectedId(sim.id);
          setInspectorTab('elements');
          showToast(language === 'ar' ? 'تمت إضافة المحاكاة إلى المشهد.' : 'Added simulation to scene.');
        }}
      />

      <MediaRecorderModal
        isOpen={isMediaRecorderOpen}
        language={language}
        projectId={draft.id}
        activeSceneId={activeScene?.id ?? ''}
        projectTitle={draft.title}
        onClose={() => setIsMediaRecorderOpen(false)}
        onProjectUpdated={(updated) => {
          handleServerAudioUpdate(updated);
          showToast(language === 'ar' ? 'تم حفظ التسجيل في أصول المشروع.' : 'Recording saved to project assets.');
        }}
      />

      <QualityCenterModal
        isOpen={isQualityOpen}
        project={draft}
        language={language}
        onClose={() => setIsQualityOpen(false)}
        onApplyProject={(fixedProject) => scheduleAutoSave(fixedProject)}
        onJumpToScene={(idx) => {
          const target = draft.scenes[idx];
          if (target) {
            setActiveSceneId(target.id);
            setSceneElapsedSec(0);
          }
        }}
      />

      <AIDirectorModal
        isOpen={isAiDirectorSceneOpen}
        language={language}
        activeProject={draft}
        activeScene={activeScene ?? null}
        onClose={() => setIsAiDirectorSceneOpen(false)}
        onCreateProjectFromPlan={async () => {}}
        onReplaceActiveScene={(nextScene) => {
          handleUpdateActiveScene(nextScene);
        }}
      />

      {/* JSON Preview Modal */}
      {showJsonModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="json-preview-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 id="json-preview-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {language === 'ar' ? 'معاينة تصدير المشروع (JSON)' : 'Project Export Preview (JSON)'}
              </h2>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
            <pre
              dir="ltr"
              className="mt-4 flex-1 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 text-left font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {exportJsonPreview}
            </pre>
            <div className="mt-4 flex items-center justify-end gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <a
                href={getProjectExportUrl(draft.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                {language === 'ar' ? 'تنزيل ملف JSON' : 'Download JSON'}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Format Publishing & Real FFmpeg MP4 Export Modal */}
      <Suspense fallback={null}>
        <VideoExportModal
          isOpen={isExportMp4Open}
          project={draft}
          language={language}
          onClose={onCloseExportMp4}
          onOpenQualityCenter={() => setIsQualityOpen(true)}
        />
      </Suspense>
    </main>
  );
}
