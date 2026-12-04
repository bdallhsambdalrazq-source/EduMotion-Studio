import { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Box,
  Calculator,
  Camera,
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Mic,
  PenTool,
  Plus,
  RefreshCw,
  Shapes,
  Sparkles,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  User,
  Video,
  Volume2,
} from 'lucide-react';
import type {
  AppLanguage,
  CameraKeyframe,
  CanvasElement,
  ChalkboardConfig,
  CharacterActionClip,
  CharacterActionId,
  EditorMode,
  ElementKeyframe,
  ElementMaskKind,
  EnvironmentPresetId,
  FacialExpressionId,
  JointPose,
  Keyframe3D,
  MediaAsset,
  ParticleType,
  Project,
  ProjectMusicTrack,
  QuizItem,
  Scene,
  SceneTransitionType,
  ShapeKind,
  StageCharacterInstance,
  SubtitleCue,
  ThreePresetId,
} from '../types/studio';
import {
  createDefaultCamera,
  createDefaultElement,
  createDefaultEnvironment,
  createDefaultScene3D,
  DURATION_PRESETS,
  generateId,
  sanitizeDuration,
  SCENE_COLOR_PRESETS,
  THREE_PRESET_OPTIONS,
} from '../utils/studioLogic';
import {
  CHARACTER_ACTION_OPTIONS,
  NEUTRAL_JOINT_POSE,
} from '../utils/characterLibrary';
import { cloneActionClipsWithNewIds } from '../utils/characterAnimation';
import { cloneKeyframesWithNewIds } from '../utils/animationEngine';
import {
  BUILT_IN_ENVIRONMENTS,
  BUILT_IN_PARTICLES,
  EDUCATIONAL_FONT_OPTIONS,
} from '../utils/studioTemplates';
import {
  exportSubtitlesToSrt,
  exportSubtitlesToVtt,
  generateSubtitlesFromNarration,
  parseSubtitlesText,
} from '../utils/subtitleUtils';
import { enhanceAiScene, generateAiTts, uploadSceneAudio } from '../services/api';
import { getUiText } from '../utils/i18n';
import { AudioRecorderPanel } from './AudioRecorderPanel';

export type InspectorTab =
  | 'scene'
  | 'characters'
  | 'elements'
  | 'camera'
  | '3d'
  | 'audio'
  | 'subtitles';

interface SceneInspectorProps {
  projectId: string;
  scene: Scene;
  sceneIndex: number;
  sceneElapsedSec: number;
  selectedId: string | null;
  activeTab: InspectorTab;
  editorMode: EditorMode;
  mediaAssets: MediaAsset[];
  quizzes: QuizItem[];
  backgroundMusic?: ProjectMusicTrack | null;
  language: AppLanguage;
  onChangeTab: (tab: InspectorTab) => void;
  onSelectObjectId: (id: string | null) => void;
  onUpdateScene: (patch: Partial<Scene>) => void;
  onUpdateMusic?: (track: ProjectMusicTrack | null) => void;
  onProjectUpdated: (updatedProject: Project) => void;
  onOpenImportModal: () => void;
  onOpenCharacterStudio: () => void;
  onOpenAssetsLibrary: () => void;
  onOpenChalkboardModal: (board: ChalkboardConfig | null) => void;
  onOpenAiDirectorSingleScene: () => void;
  onOpenVisualTools?: (
    tab: 'chart' | 'map' | 'simulation' | 'process',
    existingId?: string
  ) => void;
  onOpenMathLab?: () => void;
  onOpenMediaRecorder?: () => void;
}

const TRANSITION_OPTIONS: Array<{ id: SceneTransitionType; ar: string; en: string }> = [
  { id: 'fade', ar: 'تلاشي ناعم (Fade)', en: 'Smooth Fade' },
  { id: 'slide-right', ar: 'انزلاق لليمين', en: 'Slide Right' },
  { id: 'slide-left', ar: 'انزلاق لليسار', en: 'Slide Left' },
  { id: 'zoom', ar: 'تكبير تدريجي (Zoom)', en: 'Zoom In' },
  { id: 'none', ar: 'بدون انتقال', en: 'None' },
];

export function SceneInspector({
  projectId,
  scene,
  sceneIndex,
  sceneElapsedSec,
  selectedId,
  activeTab,
  editorMode,
  mediaAssets,
  quizzes,
  backgroundMusic,
  language,
  onChangeTab,
  onSelectObjectId,
  onUpdateScene,
  onUpdateMusic,
  onProjectUpdated,
  onOpenImportModal,
  onOpenCharacterStudio,
  onOpenAssetsLibrary,
  onOpenChalkboardModal,
  onOpenAiDirectorSingleScene,
  onOpenVisualTools,
  onOpenMathLab,
  onOpenMediaRecorder,
}: SceneInspectorProps) {
  const t = getUiText(language);

  const [aiEnhancing, setAiEnhancing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiProposal, setAiProposal] = useState<{
    improvedTitle: string;
    improvedNarration: string;
    visualSuggestion: string;
    keyPointText: string;
  } | null>(null);
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [ttsVoice, setTtsVoice] = useState('Aoede');
  const [audioUploadBusy, setAudioUploadBusy] = useState(false);
  const [audioMsg, setAudioMsg] = useState<string | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  const [copiedKeyframes, setCopiedKeyframes] = useState<ElementKeyframe[] | null>(null);
  const [copiedClips, setCopiedClips] = useState<CharacterActionClip[] | null>(null);

  const elements = scene.elements ?? [];
  const characters = scene.characters ?? [];
  const chalkboards = scene.chalkboards ?? [];
  const selectedElement =
    elements.find((el) => el.id === selectedId) ?? elements[0] ?? null;
  const selectedCharacter =
    characters.find((c) => c.id === selectedId) ?? characters[0] ?? null;
  const env = scene.environment ?? createDefaultEnvironment();
  const camera = scene.camera ?? createDefaultCamera();
  const particles = scene.particles ?? { type: 'none' as ParticleType, intensity: 0.4 };
  const scene3d = scene.scene3d ?? createDefaultScene3D('atom');
  const subtitles = scene.subtitles ?? [];
  const imageAssets = mediaAssets.filter((m) => m.kind === 'image');

  const updateElements = (nextElements: CanvasElement[]) => {
    onUpdateScene({ elements: nextElements });
  };

  const updateSelectedElement = (patch: Partial<CanvasElement>) => {
    if (!selectedElement) return;
    updateElements(
      elements.map((el) => (el.id === selectedElement.id ? { ...el, ...patch } : el))
    );
  };

  const updateCharacters = (nextChars: StageCharacterInstance[]) => {
    onUpdateScene({ characters: nextChars });
  };

  const updateSelectedCharacter = (patch: Partial<StageCharacterInstance>) => {
    if (!selectedCharacter) return;
    updateCharacters(
      characters.map((c) => (c.id === selectedCharacter.id ? { ...c, ...patch } : c))
    );
  };

  const handleAddElement = (
    type: 'text' | 'shape' | 'image',
    extra?: { shapeKind?: ShapeKind; assetId?: string; assetFileName?: string; label?: string }
  ) => {
    const newEl = createDefaultElement(type, scene.durationSec, extra);
    if (extra?.label) newEl.label = extra.label;
    updateElements([...elements, newEl]);
    onSelectObjectId(newEl.id);
    onChangeTab('elements');
  };

  const handleEnhanceWithAi = async () => {
    setAiError(null);
    setAiEnhancing(true);
    try {
      const res = await enhanceAiScene({
        sceneTitle: scene.title,
        narrationText: scene.narrationText,
        language,
      });
      setAiProposal({
        improvedTitle: res.improvedTitle || scene.title,
        improvedNarration: res.improvedNarration || scene.narrationText,
        visualSuggestion: res.visualSuggestion || '',
        keyPointText: res.keyPointText || '',
      });
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : language === 'ar'
          ? 'تعذّر تحسين المشهد بالذكاء الاصطناعي.'
          : 'Failed to enhance scene.'
      );
    } finally {
      setAiEnhancing(false);
    }
  };

  const handleApplyAiProposal = () => {
    if (!aiProposal) return;
    const nextElements = [...elements];
    if (aiProposal.keyPointText.trim()) {
      nextElements.push(
        createDefaultElement('text', scene.durationSec, { text: aiProposal.keyPointText.trim() })
      );
    }
    onUpdateScene({
      title: aiProposal.improvedTitle || scene.title,
      narrationText: aiProposal.improvedNarration || scene.narrationText,
      visualSuggestion: aiProposal.visualSuggestion || scene.visualSuggestion,
      elements: nextElements,
    });
    setAiProposal(null);
  };

  const handleImportLocalAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioErr(null);
    setAudioMsg(null);
    setAudioUploadBusy(true);
    try {
      const approxDuration = await new Promise<number>((resolve) => {
        const audio = document.createElement('audio');
        const url = URL.createObjectURL(file);
        audio.onloadedmetadata = () => {
          const d = Number.isFinite(audio.duration) ? audio.duration : 5;
          URL.revokeObjectURL(url);
          resolve(Math.max(1, Math.round(d * 10) / 10));
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(5);
        };
        audio.src = url;
      });
      const result = await uploadSceneAudio(
        projectId,
        scene.id,
        file,
        approxDuration,
        'imported'
      );
      onProjectUpdated(result.project);
      setAudioMsg(
        language === 'ar'
          ? `تم إرفاق الملف الصوتي "${file.name}" بالمشهد.`
          : `Attached audio file "${file.name}".`
      );
    } catch (err) {
      setAudioErr(err instanceof Error ? err.message : 'Failed to upload audio.');
    } finally {
      setAudioUploadBusy(false);
      e.target.value = '';
    }
  };

  const handleGenerateTts = async () => {
    setAudioErr(null);
    setAudioMsg(null);
    if (!scene.narrationText.trim()) {
      setAudioErr(
        language === 'ar'
          ? 'أدخل نص الشرح أولًا في تبويب «المشهد» لتوليد التعليق الصوتي.'
          : 'Enter narration text in the Scene tab first.'
      );
      return;
    }
    setTtsGenerating(true);
    try {
      const res = await generateAiTts({
        projectId,
        sceneId: scene.id,
        text: scene.narrationText,
        language,
        voiceName: ttsVoice,
      });
      onProjectUpdated(res.project);
      setAudioMsg(
        language === 'ar'
          ? 'تم توليد التعليق الصوتي عبر Gemini TTS وحفظه في مجلد المشروع.'
          : 'AI TTS voiceover generated and saved.'
      );
    } catch (err) {
      setAudioErr(
        err instanceof Error
          ? err.message
          : language === 'ar'
          ? 'تعذّر توليد التعليق الصوتي.'
          : 'TTS generation failed.'
      );
    } finally {
      setTtsGenerating(false);
    }
  };

  const handleDownloadSubtitles = (fmt: 'srt' | 'vtt') => {
    const content =
      fmt === 'srt' ? exportSubtitlesToSrt(subtitles) : exportSubtitlesToVtt(subtitles);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scene-${sceneIndex + 1}.${fmt}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSubtitlesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSubtitlesText(text);
      if (parsed.length > 0) {
        onUpdateScene({ subtitles: parsed });
      }
    } finally {
      e.target.value = '';
    }
  };

  const allTabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; proOnly?: boolean }> = [
    { id: 'scene', label: t.tabScene, icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'characters', label: t.tabCharacters, icon: <User className="h-3.5 w-3.5" /> },
    { id: 'elements', label: t.tabElements, icon: <Shapes className="h-3.5 w-3.5" /> },
    { id: 'camera', label: t.tabCamera, icon: <Camera className="h-3.5 w-3.5" />, proOnly: true },
    { id: '3d', label: t.tab3D, icon: <Box className="h-3.5 w-3.5" /> },
    { id: 'audio', label: t.tabAudio, icon: <Mic className="h-3.5 w-3.5" /> },
    { id: 'subtitles', label: t.tabSubtitles, icon: <Subtitles className="h-3.5 w-3.5" /> },
  ];
  const visibleTabs = allTabs.filter((tab) => !(editorMode === 'beginner' && tab.proOnly));

  return (
    <aside
      aria-label={language === 'ar' ? 'خصائص المشهد' : 'Scene Inspector'}
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="border-b border-slate-100 px-4 pt-4 pb-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {language === 'ar' ? `خصائص المشهد ${sceneIndex + 1}` : `Scene ${sceneIndex + 1} Inspector`}
          </h2>
          <button
            type="button"
            onClick={onOpenAiDirectorSingleScene}
            title={language === 'ar' ? 'إعادة بناء هذا المشهد بـ AI' : 'Regenerate Scene with AI'}
            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{language === 'ar' ? 'إعادة توليد' : 'AI Regen'}</span>
          </button>
        </div>

        {/* Multi-Tab Bar */}
        <div
          role="tablist"
          className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
        >
          {visibleTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                title={tab.label}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[9px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-h-[calc(100vh-290px)] overflow-y-auto p-4 space-y-4">
        {/* TAB 1: SCENE & ENVIRONMENT & PARTICLES */}
        {activeTab === 'scene' && (
          <>
            <div>
              <label
                htmlFor="scene-title-input"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {language === 'ar' ? 'عنوان المشهد' : 'Scene Title'}
              </label>
              <input
                id="scene-title-input"
                type="text"
                value={scene.title}
                onChange={(e) => onUpdateScene({ title: e.target.value })}
                placeholder={language === 'ar' ? 'أدخل عنوان المشهد...' : 'Enter scene title...'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="scene-narration-input"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  {language === 'ar' ? 'نص الشرح' : 'Narration Text'}
                </label>
                <button
                  type="button"
                  onClick={handleEnhanceWithAi}
                  disabled={aiEnhancing}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                >
                  {aiEnhancing ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{language === 'ar' ? 'تحسين بـ AI' : 'Enhance AI'}</span>
                </button>
              </div>
              <textarea
                id="scene-narration-input"
                rows={3}
                value={scene.narrationText}
                onChange={(e) => onUpdateScene({ narrationText: e.target.value })}
                placeholder={
                  language === 'ar'
                    ? 'اكتب نص الشرح الذي سيظهر على الشريحة ويُقرأ صوتيًا...'
                    : 'Write the educational explanation for this scene...'
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {aiError && (
                <p role="alert" className="mt-1 text-xs font-semibold text-red-700 dark:text-red-400">
                  {aiError}
                </p>
              )}
              {aiProposal && (
                <div className="mt-2 space-y-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 text-xs dark:border-blue-800 dark:bg-blue-950/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-900 dark:text-blue-200">
                      {language === 'ar' ? 'مراجعة اقتراح AI قبل التطبيق:' : 'Review AI Suggestion:'}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-200">
                    <p><strong>{language === 'ar' ? 'العنوان:' : 'Title:'}</strong> {aiProposal.improvedTitle}</p>
                    <p><strong>{language === 'ar' ? 'الشرح:' : 'Narration:'}</strong> {aiProposal.improvedNarration}</p>
                    {aiProposal.keyPointText && (
                      <p><strong>{language === 'ar' ? 'ملخص بارز:' : 'Key Point:'}</strong> {aiProposal.keyPointText}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyAiProposal}
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      <span>{language === 'ar' ? 'اعتماد وتطبيق' : 'Approve & Apply'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiProposal(null)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      {language === 'ar' ? 'رفض / تجاهل' : 'Dismiss'}
                    </button>
                  </div>
                </div>
              )}
              {scene.visualSuggestion && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <strong>{language === 'ar' ? 'مقترح بصري:' : 'Visual Idea:'}</strong>{' '}
                  {scene.visualSuggestion}
                </p>
              )}
            </div>

            {/* Duration */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="scene-duration-input"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  {language === 'ar' ? 'المدة (بالثواني)' : 'Duration (seconds)'}
                </label>
                {scene.audio && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScene({
                        durationSec: sanitizeDuration(Math.ceil(scene.audio!.durationSec) + 1),
                      })
                    }
                    className="text-[10px] font-bold text-blue-700 underline dark:text-blue-400 cursor-pointer"
                  >
                    {language === 'ar' ? 'مطابقة مدة الصوت' : 'Match Audio'}
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="scene-duration-input"
                  type="number"
                  min={1}
                  max={300}
                  value={scene.durationSec}
                  onChange={(e) =>
                    onUpdateScene({ durationSec: sanitizeDuration(Number(e.target.value)) })
                  }
                  className="w-20 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="grid flex-1 grid-cols-5 gap-1">
                  {DURATION_PRESETS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateScene({ durationSec: sec })}
                      className={`rounded-md py-1.5 font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        scene.durationSec === sec
                          ? 'bg-slate-900 text-white dark:bg-blue-600'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {sec}
                      {language === 'ar' ? 'ث' : 's'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Environment Preset & Lighting */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {language === 'ar' ? 'بيئة المشهد والإضاءة' : 'Environment & Lighting'}
                </span>
                <button
                  type="button"
                  onClick={onOpenAssetsLibrary}
                  className="text-[11px] font-bold text-blue-700 underline dark:text-blue-400 cursor-pointer"
                >
                  {language === 'ar' ? 'مكتبة الخلفيات' : 'Browse Assets'}
                </button>
              </div>
              <select
                value={env.preset}
                onChange={(e) => {
                  const preset = e.target.value as EnvironmentPresetId;
                  const meta = BUILT_IN_ENVIRONMENTS.find((x) => x.id === preset);
                  onUpdateScene({
                    backgroundColor: meta?.baseColor ?? scene.backgroundColor,
                    environment: { ...env, preset },
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {BUILT_IN_ENVIRONMENTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {language === 'ar' ? item.nameAr : item.nameEn}
                  </option>
                ))}
              </select>

              {editorMode === 'pro' && (
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <label className="flex items-center justify-between gap-2 font-semibold">
                    <span>{language === 'ar' ? 'ظل السينما' : 'Vignette'}</span>
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.05}
                      value={env.vignette}
                      onChange={(e) =>
                        onUpdateScene({
                          environment: { ...env, vignette: Number(e.target.value) },
                        })
                      }
                      className="w-20"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 font-semibold cursor-pointer">
                    <span>{language === 'ar' ? 'إضاءة بؤرية' : 'Spotlight'}</span>
                    <input
                      type="checkbox"
                      checked={env.spotlightEnabled}
                      onChange={(e) =>
                        onUpdateScene({
                          environment: { ...env, spotlightEnabled: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Particle Effects */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? 'مؤثرات الجو' : 'Particles'}
                </label>
                <select
                  value={particles.type}
                  onChange={(e) =>
                    onUpdateScene({
                      particles: { ...particles, type: e.target.value as ParticleType },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {BUILT_IN_PARTICLES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {language === 'ar' ? p.ar : p.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? 'كثافة المؤثر' : 'Intensity'}
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.1}
                  disabled={particles.type === 'none'}
                  value={particles.intensity}
                  onChange={(e) =>
                    onUpdateScene({
                      particles: { ...particles, intensity: Number(e.target.value) },
                    })
                  }
                  className="mt-2.5 w-full"
                />
              </div>
            </div>

            {/* Background Color */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="scene-bgcolor-input"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  {language === 'ar' ? 'لون الخلفية' : 'Background Color'}
                </label>
                <div className="flex items-center gap-2">
                  <span dir="ltr" className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {scene.backgroundColor}
                  </span>
                  <input
                    id="scene-bgcolor-input"
                    type="color"
                    value={scene.backgroundColor}
                    onChange={(e) =>
                      onUpdateScene({ backgroundColor: e.target.value.toUpperCase() })
                    }
                    className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-transparent p-0"
                  />
                </div>
              </div>
              <div className="mt-2 grid grid-cols-8 gap-1.5">
                {SCENE_COLOR_PRESETS.map((preset) => {
                  const isSelected =
                    scene.backgroundColor.toUpperCase() === preset.hex.toUpperCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => onUpdateScene({ backgroundColor: preset.hex })}
                      aria-label={preset.label}
                      title={preset.label}
                      style={{ backgroundColor: preset.hex }}
                      className={`h-7 w-full rounded-md border transition-transform cursor-pointer ${
                        isSelected
                          ? 'scale-105 border-blue-600 ring-2 ring-blue-600 ring-offset-1'
                          : 'border-slate-300 hover:scale-105 dark:border-slate-700'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Transition & Quiz Link */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? 'انتقال المشهد' : 'Transition'}
                </label>
                <select
                  value={scene.transition ?? 'fade'}
                  onChange={(e) =>
                    onUpdateScene({ transition: e.target.value as SceneTransitionType })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {TRANSITION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {language === 'ar' ? opt.ar : opt.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? 'بطاقة اختبار' : 'Quiz Overlay'}
                </label>
                <select
                  value={scene.quizCardId ?? ''}
                  onChange={(e) =>
                    onUpdateScene({ quizCardId: e.target.value || undefined })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">{language === 'ar' ? 'بدون سؤال' : 'None'}</option>
                  {quizzes.map((q, qi) => (
                    <option key={q.id} value={q.id}>
                      {qi + 1}. {q.question.slice(0, 32)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="scene-notes-input"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {language === 'ar' ? 'الملاحظات' : 'Production Notes'}
              </label>
              <textarea
                id="scene-notes-input"
                rows={2}
                value={scene.notes}
                onChange={(e) => onUpdateScene({ notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </>
        )}

        {/* TAB 2: ARTICULATED CARTOON CHARACTERS */}
        {activeTab === 'characters' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={onOpenCharacterStudio}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <User className="h-4 w-4" />
              <span>
                {language === 'ar'
                  ? '+ إضافة أو تخصيص شخصية كرتونية'
                  : '+ Add / Customize Cartoon Character'}
              </span>
            </button>

            {characters.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {language === 'ar'
                  ? 'لا توجد شخصيات كرتونية في هذا المشهد بعد. افتح استوديو الشخصيات لإدراج معلم أو طالب متحرك.'
                  : 'No cartoon characters in this scene yet. Open Character Studio to insert an articulated rig.'}
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  {characters.map((ch) => {
                    const active = selectedCharacter?.id === ch.id;
                    return (
                      <div
                        key={ch.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectObjectId(ch.id)}
                          className="flex-1 truncate text-start font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {ch.name} ({ch.defaultAction})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCharacters(
                              characters.map((c) =>
                                c.id === ch.id ? { ...c, hidden: !c.hidden } : c
                              )
                            )
                          }
                          title={language === 'ar' ? 'إظهار / إخفاء' : 'Show/Hide'}
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {ch.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = characters.filter((x) => x.id !== ch.id);
                            updateCharacters(next);
                            if (active) onSelectObjectId(next[0]?.id ?? null);
                          }}
                          aria-label={language === 'ar' ? 'حذف الشخصية' : 'Delete character'}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {selectedCharacter && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الاسم' : 'Name'}
                        </label>
                        <input
                          type="text"
                          value={selectedCharacter.name}
                          onChange={(e) =>
                            updateSelectedCharacter({ name: e.target.value })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الحجم (Scale)' : 'Scale'} ({selectedCharacter.scale.toFixed(1)})
                        </label>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          value={selectedCharacter.scale}
                          onChange={(e) =>
                            updateSelectedCharacter({ scale: Number(e.target.value) })
                          }
                          className="mt-2 w-full"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold">
                          X ({Math.round(selectedCharacter.x)}%)
                        </label>
                        <input
                          type="range"
                          min={8}
                          max={92}
                          value={selectedCharacter.x}
                          onChange={(e) =>
                            updateSelectedCharacter({ x: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          Y ({Math.round(selectedCharacter.y)}%)
                        </label>
                        <input
                          type="range"
                          min={20}
                          max={90}
                          value={selectedCharacter.y}
                          onChange={(e) =>
                            updateSelectedCharacter({ y: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الحركة الأساسية' : 'Base Action'}
                        </label>
                        <select
                          value={selectedCharacter.defaultAction}
                          onChange={(e) =>
                            updateSelectedCharacter({
                              defaultAction: e.target.value as CharacterActionId,
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {CHARACTER_ACTION_OPTIONS.map((a) => (
                            <option key={a.id} value={a.id}>
                              {language === 'ar' ? a.ar : a.en}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'تعبير الوجه' : 'Expression'}
                        </label>
                        <select
                          value={selectedCharacter.defaultExpression}
                          onChange={(e) =>
                            updateSelectedCharacter({
                              defaultExpression: e.target.value as FacialExpressionId,
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="happy">{language === 'ar' ? 'سعيد' : 'Happy'}</option>
                          <option value="neutral">{language === 'ar' ? 'طبيعي' : 'Neutral'}</option>
                          <option value="speaking">{language === 'ar' ? 'متحدث' : 'Speaking'}</option>
                          <option value="thinking">{language === 'ar' ? 'مفكر' : 'Thinking'}</option>
                          <option value="surprised">{language === 'ar' ? 'مندهش' : 'Surprised'}</option>
                          <option value="sad">{language === 'ar' ? 'حزين' : 'Sad'}</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-semibold">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedCharacter.flipX}
                          onChange={(e) =>
                            updateSelectedCharacter({ flipX: e.target.checked })
                          }
                          className="h-3.5 w-3.5 accent-blue-600"
                        />
                        <span>{language === 'ar' ? 'عكس الاتجاه (يمين/يسار)' : 'Flip Horizontal'}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedCharacter.lipSyncEnabled}
                          onChange={(e) =>
                            updateSelectedCharacter({ lipSyncEnabled: e.target.checked })
                          }
                          className="h-3.5 w-3.5 accent-blue-600"
                        />
                        <span>{language === 'ar' ? 'تحريك الفم مع الكلام' : 'Lip-Sync'}</span>
                      </label>
                    </div>

                    {/* Action Clips Timeline */}
                    <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold">
                          {language === 'ar' ? 'مقاطع الحركة الزمنية' : 'Action Clips'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCopiedClips(
                                cloneActionClipsWithNewIds(
                                  selectedCharacter.actionClips,
                                  () => generateId('clip')
                                )
                              )
                            }
                            title={language === 'ar' ? 'نسخ الحركات' : 'Copy Clips'}
                            className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                          >
                            <ClipboardCopy className="h-3 w-3" />
                          </button>
                          {copiedClips && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedCharacter({
                                  actionClips: cloneActionClipsWithNewIds(
                                    copiedClips,
                                    () => generateId('clip')
                                  ),
                                })
                              }
                              title={language === 'ar' ? 'لصق الحركات' : 'Paste Clips'}
                              className="rounded border border-slate-300 bg-white p-1 text-blue-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                            >
                              <ClipboardPaste className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const start = Math.round(sceneElapsedSec * 10) / 10;
                              const clip: CharacterActionClip = {
                                id: generateId('clip'),
                                action: 'wave',
                                startSec: start,
                                endSec: Math.min(scene.durationSec, start + 2.5),
                              };
                              updateSelectedCharacter({
                                actionClips: [...selectedCharacter.actionClips, clip],
                              });
                            }}
                            className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-blue-600 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{language === 'ar' ? 'حركة' : 'Clip'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 space-y-1.5">
                        {selectedCharacter.actionClips.map((clip, ci) => (
                          <div
                            key={clip.id}
                            className="grid grid-cols-[1fr_48px_48px_20px] items-center gap-1 rounded border border-slate-200 bg-white p-1 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                          >
                            <select
                              value={clip.action}
                              onChange={(e) => {
                                const next = [...selectedCharacter.actionClips];
                                next[ci] = {
                                  ...clip,
                                  action: e.target.value as CharacterActionId,
                                };
                                updateSelectedCharacter({ actionClips: next });
                              }}
                              className="rounded border border-slate-200 px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800"
                            >
                              {CHARACTER_ACTION_OPTIONS.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {language === 'ar' ? a.ar : a.en}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              step={0.5}
                              min={0}
                              value={clip.startSec}
                              onChange={(e) => {
                                const next = [...selectedCharacter.actionClips];
                                next[ci] = { ...clip, startSec: Number(e.target.value) };
                                updateSelectedCharacter({ actionClips: next });
                              }}
                              className="rounded border border-slate-200 px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-800"
                            />
                            <input
                              type="number"
                              step={0.5}
                              min={0.5}
                              value={clip.endSec}
                              onChange={(e) => {
                                const next = [...selectedCharacter.actionClips];
                                next[ci] = { ...clip, endSec: Number(e.target.value) };
                                updateSelectedCharacter({ actionClips: next });
                              }}
                              className="rounded border border-slate-200 px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedCharacter({
                                  actionClips: selectedCharacter.actionClips.filter(
                                    (x) => x.id !== clip.id
                                  ),
                                })
                              }
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Pro Manual Joint Sliders */}
                    {editorMode === 'pro' && (
                      <div className="space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold">
                            {language === 'ar' ? 'تحريك المفاصل يدويًا (Rig)' : 'Manual Joint Rig'}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateSelectedCharacter({ manualPose: undefined })}
                            className="text-[10px] font-semibold text-blue-600 underline cursor-pointer"
                          >
                            {language === 'ar' ? 'إعادة ضبط' : 'Reset'}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                          {(
                            [
                              ['headTiltDeg', language === 'ar' ? 'ميل الرأس' : 'Head Tilt', -35, 35],
                              ['torsoLeanDeg', language === 'ar' ? 'ميل الجذع' : 'Torso Lean', -40, 40],
                              ['rightShoulderDeg', language === 'ar' ? 'كتف يمين' : 'R. Shoulder', -140, 140],
                              ['rightElbowDeg', language === 'ar' ? 'كوع يمين' : 'R. Elbow', -140, 140],
                              ['leftShoulderDeg', language === 'ar' ? 'كتف يسار' : 'L. Shoulder', -140, 140],
                              ['leftElbowDeg', language === 'ar' ? 'كوع يسار' : 'L. Elbow', -140, 140],
                            ] as Array<[keyof JointPose, string, number, number]>
                          ).map(([jointKey, label, min, max]) => {
                            const val =
                              selectedCharacter.manualPose?.[jointKey] ??
                              NEUTRAL_JOINT_POSE[jointKey];
                            return (
                              <label key={jointKey} className="block">
                                <div className="flex justify-between">
                                  <span>{label}</span>
                                  <span className="font-mono-tabular">{Math.round(val)}°</span>
                                </div>
                                <input
                                  type="range"
                                  min={min}
                                  max={max}
                                  value={val}
                                  onChange={(e) =>
                                    updateSelectedCharacter({
                                      manualPose: {
                                        ...(selectedCharacter.manualPose ?? {}),
                                        [jointKey]: Number(e.target.value),
                                      },
                                    })
                                  }
                                  className="w-full"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: 2D ELEMENTS, MASKS, KEYFRAMES & CHALKBOARDS */}
        {activeTab === 'elements' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleAddElement('text')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <Type className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? '+ نص' : '+ Text'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddElement('shape', { shapeKind: 'speech_bubble' })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <Shapes className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? '+ فقاعة / شكل' : '+ Shape'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenChalkboardModal(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? '+ سبورة ذكية' : '+ Chalkboard'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenImportModal}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? 'صورة' : 'Image'}</span>
              </button>
              {onOpenVisualTools && (
                <button
                  type="button"
                  onClick={() => onOpenVisualTools('chart')}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300 cursor-pointer"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>{language === 'ar' ? 'رسم/خريطة/تجربة' : 'Charts/Maps/Labs'}</span>
                </button>
              )}
              {onOpenMathLab && (
                <button
                  type="button"
                  onClick={onOpenMathLab}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>{language === 'ar' ? 'الرياضيات والمحاسبة' : 'Math & Accounting'}</span>
                </button>
              )}
            </div>

            {/* Smart Chalkboards List */}
            {chalkboards.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300">
                  {language === 'ar' ? 'السبورات التفاعلية في المشهد:' : 'Scene Chalkboards:'}
                </p>
                {chalkboards.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenChalkboardModal(b)}
                      className="flex-1 truncate text-start font-bold text-slate-800 hover:text-blue-700 dark:text-slate-100 cursor-pointer"
                    >
                      {b.title} ({b.equations.length} {language === 'ar' ? 'معادلات' : 'eq'})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene({
                          chalkboards: chalkboards.filter((x) => x.id !== b.id),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Educational Visual Objects Lists (Charts, Maps, Simulations, Process Steps) */}
            {((scene.charts?.length ?? 0) > 0 ||
              (scene.maps?.length ?? 0) > 0 ||
              (scene.simulations?.length ?? 0) > 0 ||
              (scene.processSteps?.length ?? 0) > 0) && (
              <div className="space-y-1.5 rounded-lg border border-cyan-200 bg-cyan-50/40 p-2.5 dark:border-cyan-900 dark:bg-cyan-950/20">
                <p className="text-[11px] font-bold text-cyan-900 dark:text-cyan-300">
                  {language === 'ar' ? 'الرسوم والخرائط والتجارب والخطوات:' : 'Charts, Maps, Simulations & Code:'}
                </p>
                {(scene.charts ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectObjectId(item.id);
                        onOpenVisualTools?.('chart', item.id);
                      }}
                      className="flex-1 truncate text-start font-bold text-slate-800 hover:text-blue-700 dark:text-slate-100 cursor-pointer"
                    >
                      📊 {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ charts: (scene.charts ?? []).filter((x) => x.id !== item.id) })}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {(scene.maps ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectObjectId(item.id);
                        onOpenVisualTools?.('map', item.id);
                      }}
                      className="flex-1 truncate text-start font-bold text-slate-800 hover:text-blue-700 dark:text-slate-100 cursor-pointer"
                    >
                      🗺️ {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ maps: (scene.maps ?? []).filter((x) => x.id !== item.id) })}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {(scene.simulations ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectObjectId(item.id);
                        onOpenVisualTools?.('simulation', item.id);
                      }}
                      className="flex-1 truncate text-start font-bold text-slate-800 hover:text-blue-700 dark:text-slate-100 cursor-pointer"
                    >
                      ⚗️ {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ simulations: (scene.simulations ?? []).filter((x) => x.id !== item.id) })}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {(scene.processSteps ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectObjectId(item.id);
                        onOpenVisualTools?.('process', item.id);
                      }}
                      className="flex-1 truncate text-start font-bold text-slate-800 hover:text-blue-700 dark:text-slate-100 cursor-pointer"
                    >
                      🧩 {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateScene({ processSteps: (scene.processSteps ?? []).filter((x) => x.id !== item.id) })}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {imageAssets.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                <p className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {language === 'ar' ? 'الصور المستوردة:' : 'Project Image Assets:'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {imageAssets.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        handleAddElement('image', {
                          assetId: img.id,
                          assetFileName: img.fileName,
                          label: img.originalName,
                        })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      + {img.originalName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {elements.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {language === 'ar'
                  ? 'لا توجد عناصر 2D إضافية. أضف نصًا أو فقاعة حوار أو سبورة ذكية.'
                  : 'No 2D elements in this scene yet.'}
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  {elements.map((el) => {
                    const active = selectedElement?.id === el.id;
                    return (
                      <div
                        key={el.id}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectObjectId(el.id)}
                          className="flex-1 truncate text-start font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {el.text || el.label}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateElements(
                              elements.map((x) =>
                                x.id === el.id ? { ...x, locked: !x.locked } : x
                              )
                            )
                          }
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {el.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateElements(
                              elements.map((x) =>
                                x.id === el.id ? { ...x, hidden: !x.hidden } : x
                              )
                            )
                          }
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {el.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = elements.filter((x) => x.id !== el.id);
                            updateElements(next);
                            if (active) onSelectObjectId(next[0]?.id ?? null);
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {selectedElement && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    {selectedElement.type !== 'image' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={selectedElement.text}
                          onChange={(e) => updateSelectedElement({ text: e.target.value })}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                          <select
                            value={selectedElement.fontFamily ?? 'Cairo'}
                            onChange={(e) =>
                              updateSelectedElement({ fontFamily: e.target.value })
                            }
                            className="col-span-2 rounded border border-slate-300 bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-900"
                          >
                            {EDUCATIONAL_FONT_OPTIONS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={14}
                            max={90}
                            value={selectedElement.fontSize}
                            onChange={(e) =>
                              updateSelectedElement({ fontSize: Number(e.target.value) })
                            }
                            className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold">
                          X ({Math.round(selectedElement.x)}%)
                        </label>
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={selectedElement.x}
                          onChange={(e) =>
                            updateSelectedElement({ x: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          Y ({Math.round(selectedElement.y)}%)
                        </label>
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={selectedElement.y}
                          onChange={(e) =>
                            updateSelectedElement({ y: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'العرض' : 'Width'} ({Math.round(selectedElement.width)}%)
                        </label>
                        <input
                          type="range"
                          min={8}
                          max={96}
                          value={selectedElement.width}
                          onChange={(e) =>
                            updateSelectedElement({ width: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الارتفاع' : 'Height'} ({Math.round(selectedElement.height)}%)
                        </label>
                        <input
                          type="range"
                          min={6}
                          max={92}
                          value={selectedElement.height}
                          onChange={(e) =>
                            updateSelectedElement({ height: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الدوران' : 'Rotation'} ({Math.round(selectedElement.rotationDeg)}°)
                        </label>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedElement.rotationDeg}
                          onChange={(e) =>
                            updateSelectedElement({ rotationDeg: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الشفافية' : 'Opacity'} ({Math.round(selectedElement.opacity * 100)}%)
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={Math.round(selectedElement.opacity * 100)}
                          onChange={(e) =>
                            updateSelectedElement({ opacity: Number(e.target.value) / 100 })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'الشكل / القناع' : 'Shape / Mask'}
                        </label>
                        {selectedElement.type === 'shape' ? (
                          <select
                            value={selectedElement.shapeKind ?? 'rect'}
                            onChange={(e) =>
                              updateSelectedElement({ shapeKind: e.target.value as ShapeKind })
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="rect">{language === 'ar' ? 'مستطيل' : 'Rectangle'}</option>
                            <option value="circle">{language === 'ar' ? 'دائرة' : 'Circle'}</option>
                            <option value="pill">{language === 'ar' ? 'كبسولة' : 'Pill'}</option>
                            <option value="speech_bubble">{language === 'ar' ? 'فقاعة حوار' : 'Speech Bubble'}</option>
                            <option value="thought_bubble">{language === 'ar' ? 'فقاعة تفكير' : 'Thought Bubble'}</option>
                            <option value="arrow">{language === 'ar' ? 'سهم' : 'Arrow'}</option>
                            <option value="callout">{language === 'ar' ? 'بطاقة تنبيه' : 'Callout'}</option>
                            <option value="star">{language === 'ar' ? 'نجمة' : 'Star'}</option>
                          </select>
                        ) : (
                          <select
                            value={selectedElement.mask ?? 'none'}
                            onChange={(e) =>
                              updateSelectedElement({ mask: e.target.value as ElementMaskKind })
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="none">{language === 'ar' ? 'بدون قناع' : 'No Mask'}</option>
                            <option value="circle">{language === 'ar' ? 'قناع دائري' : 'Circle Mask'}</option>
                            <option value="arch">{language === 'ar' ? 'قوس علوي' : 'Arch Mask'}</option>
                            <option value="star">{language === 'ar' ? 'قناع نجمة' : 'Star Mask'}</option>
                          </select>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold">
                          {language === 'ar' ? 'ترتيب الطبقة (Z) / مجموعة' : 'Layer Z / Group'}
                        </label>
                        <div className="mt-0.5 flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={selectedElement.zIndex ?? 20}
                            onChange={(e) =>
                              updateSelectedElement({ zIndex: Number(e.target.value) })
                            }
                            className="w-14 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                          <input
                            type="text"
                            value={selectedElement.groupId ?? ''}
                            placeholder={language === 'ar' ? 'مجموعة' : 'Group'}
                            onChange={(e) =>
                              updateSelectedElement({ groupId: e.target.value || undefined })
                            }
                            className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    </div>

                    {selectedElement.type === 'video' && (
                      <div className="grid grid-cols-2 gap-3 rounded-lg border border-violet-200 bg-violet-50/70 p-3 dark:border-violet-900 dark:bg-violet-950/20">
                        <div className="col-span-2 text-xs font-black text-violet-900 dark:text-violet-200">
                          {language === 'ar' ? 'إعدادات صوت مقطع الفيديو' : 'Video clip audio'}
                        </div>
                        <div>
                          <label className="flex items-center justify-between text-[11px] font-bold">
                            <span>{language === 'ar' ? 'مستوى الصوت الأصلي' : 'Original audio volume'}</span>
                            <span>{Math.round((selectedElement.videoVolume ?? 1) * 100)}%</span>
                          </label>
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={0.05}
                            value={selectedElement.videoVolume ?? 1}
                            onChange={(e) => updateSelectedElement({ videoVolume: Number(e.target.value) })}
                            className="mt-1 w-full"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold">
                            {language === 'ar' ? 'بداية الصوت من المصدر (ث)' : 'Source audio offset (s)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={3600}
                            step={0.1}
                            value={selectedElement.videoSourceStartSec ?? 0}
                            onChange={(e) => updateSelectedElement({ videoSourceStartSec: Math.max(0, Number(e.target.value) || 0) })}
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="flex items-center justify-between text-[11px] font-bold">
                            <span>{language === 'ar' ? 'سرعة تشغيل الفيديو' : 'Video playback speed'}</span>
                            <span>{(selectedElement.videoPlaybackRate ?? 1).toFixed(2)}x</span>
                          </label>
                          <input
                            type="range"
                            min={0.25}
                            max={2.5}
                            step={0.25}
                            value={selectedElement.videoPlaybackRate ?? 1}
                            onChange={(e) => updateSelectedElement({ videoPlaybackRate: Number(e.target.value) })}
                            className="mt-1 w-full"
                          />
                        </div>
                        <p className="col-span-2 text-[10px] leading-relaxed text-violet-800 dark:text-violet-300">
                          {language === 'ar'
                            ? 'سيتم مزج الصوت الأصلي للمقطع تلقائيًا عند تصدير MP4 مع التعليق الصوتي والمؤثرات والموسيقى. إذا كان المقطع بلا صوت فلن يؤثر ذلك على التصدير.'
                            : 'The source audio is mixed into MP4 exports with narration, effects and music. Silent clips do not affect export.'}
                        </p>
                      </div>
                    )}

                    {/* Quick Align, Z-Order & Duplicate Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ x: 50 })}
                        title={language === 'ar' ? 'توسيط أفقي' : 'Center X'}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      >
                        <AlignCenterHorizontal className="h-3 w-3" />
                        <span>{language === 'ar' ? 'توسيط أفقي' : 'Center X'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedElement({ y: 50 })}
                        title={language === 'ar' ? 'توسيط عمودي' : 'Center Y'}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      >
                        <AlignCenterVertical className="h-3 w-3" />
                        <span>{language === 'ar' ? 'توسيط عمودي' : 'Center Y'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElement({ zIndex: Math.min(99, (selectedElement.zIndex ?? 20) + 1) })
                        }
                        title={language === 'ar' ? 'إحضار للأمام' : 'Bring Forward'}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedElement({ zIndex: Math.max(1, (selectedElement.zIndex ?? 20) - 1) })
                        }
                        title={language === 'ar' ? 'إرسال للخلف' : 'Send Backward'}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const dup: CanvasElement = {
                            ...selectedElement,
                            id: generateId('el'),
                            label: `${selectedElement.label} (Copy)`,
                            x: Math.min(92, selectedElement.x + 4),
                            y: Math.min(92, selectedElement.y + 4),
                            keyframes: cloneKeyframesWithNewIds(
                              selectedElement.keyframes,
                              () => generateId('kf')
                            ),
                          };
                          updateElements([...elements, dup]);
                          onSelectObjectId(dup.id);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{language === 'ar' ? 'نسخ العنصر' : 'Duplicate'}</span>
                      </button>
                    </div>

                    {/* Keyframes CRUD + Copy/Paste + Bezier */}
                    <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold">
                          {language === 'ar' ? 'حركة العنصر (Keyframes)' : 'Motion Keyframes'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCopiedKeyframes(
                                cloneKeyframesWithNewIds(
                                  selectedElement.keyframes,
                                  () => generateId('kf')
                                )
                              )
                            }
                            title={language === 'ar' ? 'نسخ الحركة' : 'Copy Keyframes'}
                            className="rounded border border-slate-300 bg-white p-1 text-slate-600 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                          >
                            <ClipboardCopy className="h-3 w-3" />
                          </button>
                          {copiedKeyframes && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElement({
                                  keyframes: cloneKeyframesWithNewIds(
                                    copiedKeyframes,
                                    () => generateId('kf')
                                  ),
                                })
                              }
                              title={language === 'ar' ? 'لصق الحركة' : 'Paste Keyframes'}
                              className="rounded border border-slate-300 bg-white p-1 text-blue-600 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                            >
                              <ClipboardPaste className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const kf: ElementKeyframe = {
                                id: generateId('kf'),
                                timeSec: Math.max(
                                  0,
                                  Math.round(
                                    (sceneElapsedSec - selectedElement.startTimeSec) * 10
                                  ) / 10
                                ),
                                x: selectedElement.x,
                                y: selectedElement.y,
                                scale: 1,
                                rotationDeg: selectedElement.rotationDeg,
                                opacity: selectedElement.opacity,
                                easing: 'easeInOut',
                              };
                              updateSelectedElement({
                                keyframes: [...selectedElement.keyframes, kf],
                              });
                            }}
                            className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-blue-600 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Keyframe</span>
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 space-y-1.5">
                        {selectedElement.keyframes.map((kf, kIdx) => (
                          <div
                            key={kf.id}
                            className="grid grid-cols-[50px_46px_46px_1fr_20px] items-center gap-1 rounded border border-slate-200 bg-white p-1 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                          >
                            <input
                              type="number"
                              step={0.1}
                              min={0}
                              value={kf.timeSec}
                              onChange={(e) => {
                                const next = [...selectedElement.keyframes];
                                next[kIdx] = { ...kf, timeSec: Number(e.target.value) };
                                updateSelectedElement({ keyframes: next });
                              }}
                              className="w-full rounded border border-slate-200 px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-800"
                            />
                            <input
                              type="number"
                              value={kf.x}
                              onChange={(e) => {
                                const next = [...selectedElement.keyframes];
                                next[kIdx] = { ...kf, x: Number(e.target.value) };
                                updateSelectedElement({ keyframes: next });
                              }}
                              className="w-full rounded border border-slate-200 px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-800"
                            />
                            <input
                              type="number"
                              value={kf.y}
                              onChange={(e) => {
                                const next = [...selectedElement.keyframes];
                                next[kIdx] = { ...kf, y: Number(e.target.value) };
                                updateSelectedElement({ keyframes: next });
                              }}
                              className="w-full rounded border border-slate-200 px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-800"
                            />
                            <select
                              value={kf.easing}
                              onChange={(e) => {
                                const next = [...selectedElement.keyframes];
                                next[kIdx] = {
                                  ...kf,
                                  easing: e.target.value as ElementKeyframe['easing'],
                                };
                                updateSelectedElement({ keyframes: next });
                              }}
                              className="w-full rounded border border-slate-200 px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="linear">Linear</option>
                              <option value="easeOut">EaseOut</option>
                              <option value="easeInOut">EaseInOut</option>
                              <option value="bezier">Bezier</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedElement({
                                  keyframes: selectedElement.keyframes.filter(
                                    (item) => item.id !== kf.id
                                  ),
                                })
                              }
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 4: CAMERA TRACK (ZOOM / PAN / FOLLOW / SHAKE) */}
        {activeTab === 'camera' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {language === 'ar' ? 'تتبع شخصية بالكاميرا (Auto Follow)' : 'Camera Follow Character'}
              </label>
              <select
                value={camera.followCharacterId ?? ''}
                onChange={(e) =>
                  onUpdateScene({
                    camera: { ...camera, followCharacterId: e.target.value || null },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">{language === 'ar' ? 'كاميرا ثابتة / يدوية' : 'Manual Camera'}</option>
                {characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <span>{language === 'ar' ? 'اهتزاز سينمائي (Shake)' : 'Camera Shake'}</span>
                <span className="font-mono-tabular">{(camera.shakeIntensity ?? 0).toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.05}
                value={camera.shakeIntensity ?? 0}
                onChange={(e) =>
                  onUpdateScene({
                    camera: { ...camera, shakeIntensity: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateScene({
                    camera: {
                      ...camera,
                      keyframes: [
                        { id: generateId('cam'), timeSec: 0, x: 0, y: 0, zoom: 1, rotationDeg: 0, easing: 'easeInOut' },
                        { id: generateId('cam'), timeSec: scene.durationSec, x: 0, y: -4, zoom: 1.25, rotationDeg: 0, easing: 'easeInOut' },
                      ],
                    },
                  })
                }
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
              >
                {language === 'ar' ? 'تقريب سينمائي بطيء' : 'Slow Zoom-In Preset'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateScene({ camera: createDefaultCamera() })}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
              >
                {language === 'ar' ? 'إعادة ضبط الكاميرا' : 'Reset Camera'}
              </button>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">
                  {language === 'ar' ? 'نقاط حركة الكاميرا' : 'Camera Keyframes'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const kf: CameraKeyframe = {
                      id: generateId('cam'),
                      timeSec: Math.round(sceneElapsedSec * 10) / 10,
                      x: 0,
                      y: 0,
                      zoom: 1.2,
                      rotationDeg: 0,
                      easing: 'easeInOut',
                    };
                    onUpdateScene({
                      camera: { ...camera, keyframes: [...camera.keyframes, kf] },
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>{language === 'ar' ? '+ نقطة كاميرا' : '+ Cam KF'}</span>
                </button>
              </div>

              <div className="mt-2 space-y-1.5">
                {camera.keyframes.map((kf, idx) => (
                  <div
                    key={kf.id}
                    className="grid grid-cols-[48px_48px_48px_52px_20px] items-center gap-1 rounded border border-slate-200 bg-slate-50 p-1.5 text-[10px] dark:border-slate-700 dark:bg-slate-800"
                  >
                    <input
                      type="number"
                      step={0.5}
                      value={kf.timeSec}
                      title="Time (s)"
                      onChange={(e) => {
                        const next = [...camera.keyframes];
                        next[idx] = { ...kf, timeSec: Number(e.target.value) };
                        onUpdateScene({ camera: { ...camera, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={0.1}
                      min={0.7}
                      max={2.4}
                      value={kf.zoom}
                      title="Zoom"
                      onChange={(e) => {
                        const next = [...camera.keyframes];
                        next[idx] = { ...kf, zoom: Number(e.target.value) };
                        onUpdateScene({ camera: { ...camera, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={2}
                      value={kf.x}
                      title="Pan X%"
                      onChange={(e) => {
                        const next = [...camera.keyframes];
                        next[idx] = { ...kf, x: Number(e.target.value) };
                        onUpdateScene({ camera: { ...camera, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={2}
                      value={kf.y}
                      title="Pan Y%"
                      onChange={(e) => {
                        const next = [...camera.keyframes];
                        next[idx] = { ...kf, y: Number(e.target.value) };
                        onUpdateScene({ camera: { ...camera, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene({
                          camera: {
                            ...camera,
                            keyframes: camera.keyframes.filter((x) => x.id !== kf.id),
                          },
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: THREE.JS 3D STAGE */}
        {activeTab === '3d' && (
          <div className="space-y-4">
            <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60 cursor-pointer">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {language === 'ar'
                  ? 'تفعيل العرض ثلاثي الأبعاد (Three.js)'
                  : 'Enable 3D Three.js Layer'}
              </span>
              <input
                type="checkbox"
                checked={scene3d.enabled}
                onChange={(e) =>
                  onUpdateScene({ scene3d: { ...scene3d, enabled: e.target.checked } })
                }
                className="h-4 w-4 accent-blue-600"
              />
            </label>

            <div>
              <label
                htmlFor="preset-3d-select"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {language === 'ar' ? 'النموذج / الشخصية ثلاثية الأبعاد' : '3D Model / Avatar'}
              </label>
              <select
                id="preset-3d-select"
                value={scene3d.preset}
                onChange={(e) =>
                  onUpdateScene({
                    scene3d: { ...scene3d, preset: e.target.value as ThreePresetId },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {THREE_PRESET_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {language === 'ar' ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold">
                  {language === 'ar' ? 'اللون الرئيسي' : 'Primary Color'}
                </label>
                <input
                  type="color"
                  value={scene3d.primaryColor}
                  onChange={(e) =>
                    onUpdateScene({
                      scene3d: { ...scene3d, primaryColor: e.target.value },
                    })
                  }
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold">
                  {language === 'ar' ? 'اللون الثانوي' : 'Secondary Color'}
                </label>
                <input
                  type="color"
                  value={scene3d.secondaryColor}
                  onChange={(e) =>
                    onUpdateScene({
                      scene3d: { ...scene3d, secondaryColor: e.target.value },
                    })
                  }
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="flex justify-between text-[11px] font-bold">
                  <span>{language === 'ar' ? 'سرعة الدوران' : 'Orbit Speed'}</span>
                  <span className="font-mono-tabular">{scene3d.orbitSpeed.toFixed(1)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.1}
                  value={scene3d.orbitSpeed}
                  onChange={(e) =>
                    onUpdateScene({
                      scene3d: { ...scene3d, orbitSpeed: Number(e.target.value) },
                    })
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label className="flex justify-between text-[11px] font-bold">
                  <span>{language === 'ar' ? 'الحجم (Scale)' : 'Scale'}</span>
                  <span className="font-mono-tabular">{scene3d.scale.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  value={scene3d.scale}
                  onChange={(e) =>
                    onUpdateScene({
                      scene3d: { ...scene3d, scale: Number(e.target.value) },
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">3D Keyframes</span>
                <button
                  type="button"
                  onClick={() => {
                    const kf: Keyframe3D = {
                      id: generateId('kf3d'),
                      timeSec: Math.round(sceneElapsedSec * 10) / 10,
                      rotationXDeg: 14,
                      rotationYDeg: scene3d.keyframes.length * 90,
                      scale: scene3d.scale,
                      posX: scene3d.offsetX,
                      posY: scene3d.offsetY,
                    };
                    onUpdateScene({
                      scene3d: { ...scene3d, keyframes: [...scene3d.keyframes, kf] },
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-[10px] font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>+ Keyframe 3D</span>
                </button>
              </div>
              <div className="mt-2 space-y-1.5">
                {scene3d.keyframes.map((kf, idx) => (
                  <div
                    key={kf.id}
                    className="grid grid-cols-[52px_58px_58px_52px_24px] items-center gap-1 rounded border border-slate-200 bg-slate-50 p-1.5 text-[10px] dark:border-slate-700 dark:bg-slate-800"
                  >
                    <input
                      type="number"
                      step={0.5}
                      value={kf.timeSec}
                      onChange={(e) => {
                        const next = [...scene3d.keyframes];
                        next[idx] = { ...kf, timeSec: Number(e.target.value) };
                        onUpdateScene({ scene3d: { ...scene3d, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      value={kf.rotationYDeg}
                      onChange={(e) => {
                        const next = [...scene3d.keyframes];
                        next[idx] = { ...kf, rotationYDeg: Number(e.target.value) };
                        onUpdateScene({ scene3d: { ...scene3d, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={kf.scale}
                      onChange={(e) => {
                        const next = [...scene3d.keyframes];
                        next[idx] = { ...kf, scale: Number(e.target.value) };
                        onUpdateScene({ scene3d: { ...scene3d, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={0.2}
                      value={kf.posX}
                      onChange={(e) => {
                        const next = [...scene3d.keyframes];
                        next[idx] = { ...kf, posX: Number(e.target.value) };
                        onUpdateScene({ scene3d: { ...scene3d, keyframes: next } });
                      }}
                      className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene({
                          scene3d: {
                            ...scene3d,
                            keyframes: scene3d.keyframes.filter((x) => x.id !== kf.id),
                          },
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: AUDIO, FADES, SFX & MUSIC */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            <AudioRecorderPanel
              projectId={projectId}
              scene={scene}
              language={language}
              onProjectUpdated={onProjectUpdated}
            />

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              {onOpenMediaRecorder && (
                <button
                  type="button"
                  onClick={onOpenMediaRecorder}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
                >
                  <Video className="h-4 w-4" />
                  <span>
                    {language === 'ar'
                      ? 'تسجيل الشاشة أو الكاميرا مع الصوت'
                      : 'Record Screen / Camera + Audio'}
                  </span>
                </button>
              )}
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <FileAudio className="h-4 w-4 text-blue-600" />
                <span>
                  {audioUploadBusy
                    ? language === 'ar'
                      ? 'جارٍ رفع الصوت...'
                      : 'Uploading audio...'
                    : language === 'ar'
                    ? 'استيراد ملف صوتي من الجهاز'
                    : 'Import Local Audio File'}
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  disabled={audioUploadBusy}
                  onChange={handleImportLocalAudio}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  {language === 'ar' ? 'تعليق صوتي AI (Gemini TTS)' : 'AI Voiceover (TTS)'}
                </span>
                <select
                  value={ttsVoice}
                  onChange={(e) => setTtsVoice(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Aoede">Aoede</option>
                  <option value="Puck">Puck</option>
                  <option value="Charon">Charon</option>
                  <option value="Kore">Kore</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleGenerateTts}
                disabled={ttsGenerating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {ttsGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>
                  {ttsGenerating
                    ? language === 'ar'
                      ? 'جارٍ توليد الصوت...'
                      : 'Generating...'
                    : language === 'ar'
                    ? 'تحويل نص الشرح إلى صوت احترافي'
                    : 'Synthesize Narration'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div>
                <label className="flex items-center justify-between text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="h-3.5 w-3.5" />
                    {language === 'ar' ? 'المستوى' : 'Volume'}
                  </span>
                  <span className="font-mono-tabular">
                    {Math.round((scene.audioVolume ?? 1) * 100)}%
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={scene.audioVolume ?? 1}
                  onChange={(e) => onUpdateScene({ audioVolume: Number(e.target.value) })}
                  className="mt-1 w-full"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold">
                  {language === 'ar' ? 'تأخير البدء (ث)' : 'Offset (s)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={scene.durationSec}
                  step={0.5}
                  value={scene.audioStartOffsetSec ?? 0}
                  onChange={(e) =>
                    onUpdateScene({ audioStartOffsetSec: Math.max(0, Number(e.target.value)) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold">
                  {language === 'ar' ? 'تلاشي دخول (ث)' : 'Fade In (s)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={3}
                  step={0.2}
                  value={scene.audioFadeInSec ?? 0}
                  onChange={(e) =>
                    onUpdateScene({ audioFadeInSec: Math.max(0, Number(e.target.value)) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold">
                  {language === 'ar' ? 'تلاشي خروج (ث)' : 'Fade Out (s)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={3}
                  step={0.2}
                  value={scene.audioFadeOutSec ?? 0}
                  onChange={(e) =>
                    onUpdateScene({ audioFadeOutSec: Math.max(0, Number(e.target.value)) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Project Music & Scene SFX */}
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  {language === 'ar' ? 'الموسيقى والمؤثرات الصوتية' : 'Music & SFX'}
                </span>
                <button
                  type="button"
                  onClick={onOpenAssetsLibrary}
                  className="text-[11px] font-bold text-blue-700 underline dark:text-blue-400 cursor-pointer"
                >
                  {language === 'ar' ? '+ إضافة من المكتبة' : '+ Open Audio Library'}
                </button>
              </div>
              {backgroundMusic?.fileName && (
                <div className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 dark:bg-slate-900">
                  <span className="truncate font-semibold">
                    ♪ {backgroundMusic.originalName}
                  </span>
                  {onUpdateMusic && (
                    <button
                      type="button"
                      onClick={() => onUpdateMusic(null)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
              {(scene.sfxClips ?? []).map((clip) => (
                <div
                  key={clip.id}
                  className="flex items-center justify-between rounded bg-white px-2.5 py-1 text-[11px] dark:bg-slate-900"
                >
                  <span className="truncate">
                    SFX: {clip.label} ({clip.startSec}s)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScene({
                        sfxClips: (scene.sfxClips ?? []).filter((c) => c.id !== clip.id),
                      })
                    }
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            {audioMsg && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {audioMsg}
              </p>
            )}
            {audioErr && (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
                {audioErr}
              </p>
            )}
          </div>
        )}

        {/* TAB 7: SUBTITLES */}
        {activeTab === 'subtitles' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateScene({
                    subtitles: generateSubtitlesFromNarration(
                      scene.narrationText || scene.title,
                      scene.durationSec
                    ),
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? 'توليد تلقائي من الشرح' : 'Auto from Narration'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const cue: SubtitleCue = {
                    id: generateId('sub'),
                    startSec: Math.round(sceneElapsedSec * 10) / 10,
                    endSec: Math.min(
                      scene.durationSec,
                      Math.round((sceneElapsedSec + 2.5) * 10) / 10
                    ),
                    text: language === 'ar' ? 'ترجمة توضيحية جديدة' : 'New subtitle cue',
                  };
                  onUpdateScene({ subtitles: [...subtitles, cue] });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? 'إضافة سطر' : 'Add Cue'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>{language === 'ar' ? 'استيراد SRT/VTT' : 'Import SRT/VTT'}</span>
                <input
                  type="file"
                  accept=".srt,.vtt"
                  onChange={handleImportSubtitlesFile}
                  className="sr-only"
                />
              </label>

              {subtitles.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleDownloadSubtitles('srt')}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSubtitles('vtt')}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>VTT</span>
                  </button>
                </>
              )}
            </div>

            {subtitles.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {language === 'ar'
                  ? 'لا توجد ترجمات لهذا المشهد بعد.'
                  : 'No subtitle cues for this scene yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {subtitles.map((cue, idx) => (
                  <div
                    key={cue.id}
                    className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        value={cue.startSec}
                        onChange={(e) => {
                          const next = [...subtitles];
                          next[idx] = { ...cue, startSec: Number(e.target.value) };
                          onUpdateScene({ subtitles: next });
                        }}
                        className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <span className="text-xs text-slate-400">→</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0.2}
                        value={cue.endSec}
                        onChange={(e) => {
                          const next = [...subtitles];
                          next[idx] = { ...cue, endSec: Number(e.target.value) };
                          onUpdateScene({ subtitles: next });
                        }}
                        className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateScene({
                            subtitles: subtitles.filter((c) => c.id !== cue.id),
                          })
                        }
                        className="ms-auto rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={cue.text}
                      onChange={(e) => {
                        const next = [...subtitles];
                        next[idx] = { ...cue, text: e.target.value };
                        onUpdateScene({ subtitles: next });
                      }}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
