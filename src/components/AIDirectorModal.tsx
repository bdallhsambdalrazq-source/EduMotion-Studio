import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clapperboard,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AspectRatio,
  Project,
  Scene,
} from '../types/studio';
import type { DirectorPlanScene, DirectorProductionPlan } from '../../server/ai';
import {
  convertAiScriptToAnimation,
  fetchAiStatus,
  generateAiDirectorPlan,
  regenerateAiSingleScene,
} from '../services/api';
import {
  createDefaultCamera,
  createDefaultChalkboard,
  createDefaultChart,
  createDefaultElement,
  createDefaultEnvironment,
  createDefaultMap,
  createDefaultProcessDiagram,
  createDefaultScene3D,
  createDefaultSimulation,
  generateId,
  sanitizeDuration,
} from '../utils/studioLogic';
import {
  BUILT_IN_CHARACTER_TEMPLATES,
  instantiateCharacterFromTemplate,
} from '../utils/characterLibrary';
import { generateSubtitlesFromNarration } from '../utils/subtitleUtils';

interface AIDirectorModalProps {
  isOpen: boolean;
  language: AppLanguage;
  activeProject: Project | null;
  activeScene: Scene | null;
  onClose: () => void;
  onCreateProjectFromPlan: (input: {
    title: string;
    description: string;
    language: AppLanguage;
    aspectRatio: AspectRatio;
    learningObjectives?: string[];
    scenes: Scene[];
  }) => Promise<void>;
  onReplaceActiveScene?: (nextScene: Scene) => void;
}

type DirectorMode = 'idea' | 'script' | 'single_scene';

function convertPlanSceneToStudioScene(
  ps: DirectorPlanScene,
  index: number,
  lang: AppLanguage
): Scene {
  const dur = sanitizeDuration(ps.durationSec || 8);
  const includeChar = ps.useCharacter !== false;
  const characters = includeChar
    ? (() => {
        const tpl =
          BUILT_IN_CHARACTER_TEMPLATES.find((c) => c.id === ps.characterTemplateId) ??
          BUILT_IN_CHARACTER_TEMPLATES[0];
        const charInstance = instantiateCharacterFromTemplate(tpl, {
          x: 24,
          y: 72,
          action: ps.characterAction || 'explain',
          lang,
        });
        charInstance.defaultExpression = ps.characterExpression || 'happy';
        return [charInstance];
      })()
    : [];

  const chalkboards =
    ps.chalkboardEquations && ps.chalkboardEquations.length > 0
      ? [
          createDefaultChalkboard(dur, {
            x: includeChar ? 64 : 50,
            y: 44,
            width: includeChar ? 50 : 66,
            height: 46,
            title: ps.title,
            equations: ps.chalkboardEquations.slice(0, 4).map((eq, i) => ({
              id: generateId('eq'),
              text: eq,
              color: i === 0 ? '#FEF08A' : '#FFFFFF',
              fontSize: 24,
              revealSec: 0.4 + i * 1.4,
            })),
          }),
        ]
      : [];

  const charts = ps.visualChart
    ? [
        createDefaultChart(dur, {
          title: ps.visualChart.title,
          chartType: ps.visualChart.chartType,
          categories: ps.visualChart.categories,
          series: [
            {
              id: generateId('ser'),
              name: ps.visualChart.seriesName,
              color: '#38BDF8',
              values: ps.visualChart.values,
            },
          ],
        }),
      ]
    : [];

  const maps = ps.visualMap
    ? [
        createDefaultMap(dur, {
          title: ps.visualMap.title,
          region: ps.visualMap.region,
          markers: ps.visualMap.markerLabels.slice(0, 4).map((lbl, idx) => ({
            id: generateId('pin'),
            label: lbl,
            x: 25 + idx * 18,
            y: 45 + (idx % 2 === 0 ? -8 : 10),
            color: idx === 0 ? '#38BDF8' : '#F59E0B',
            stepOrder: idx + 1,
          })),
        }),
      ]
    : [];

  const simulations = ps.visualSimulation
    ? [
        createDefaultSimulation(dur, {
          title: ps.visualSimulation.title,
          simType: ps.visualSimulation.simType,
        }),
      ]
    : [];

  const processSteps = ps.visualSteps
    ? [
        createDefaultProcessDiagram(dur, {
          title: ps.visualSteps.title,
          style: ps.visualSteps.style,
          items: ps.visualSteps.items.slice(0, 5).map((it, idx) => ({
            id: generateId('stp'),
            title: it.title,
            detail: it.detail,
            codeLine: it.codeLine,
            revealSec: 0.4 + idx * 1.3,
          })),
        }),
      ]
    : [];

  const elements = ps.keyPointText?.trim()
    ? [
        createDefaultElement('shape', dur, {
          shapeKind: 'callout',
          text: ps.keyPointText.trim(),
          x: includeChar ? 64 : 50,
          y: 80,
          width: 46,
          height: 12,
          backgroundColor: '#1E40AF',
        }),
      ]
    : [];

  return {
    id: generateId('scn'),
    title: ps.title || `${lang === 'ar' ? 'المشهد' : 'Scene'} ${index + 1}`,
    narrationText: ps.narrationText || '',
    durationSec: dur,
    backgroundColor: '#0F172A',
    notes: '',
    audio: null,
    audioVolume: 1,
    audioStartOffsetSec: 0,
    transition: index === 0 ? 'fade' : 'slide-left',
    transitionDurationSec: 0.5,
    environment: {
      ...createDefaultEnvironment(),
      preset: ps.environmentPreset || 'classroom',
    },
    camera: createDefaultCamera(),
    particles: { type: 'none', intensity: 0.4 },
    characters,
    chalkboards,
    charts,
    maps,
    simulations,
    processSteps,
    elements,
    scene3d: {
      ...createDefaultScene3D(ps.preset3D || 'atom'),
      enabled: Boolean(ps.enable3D),
    },
    subtitles: generateSubtitlesFromNarration(ps.narrationText || '', dur),
  };
}

export function AIDirectorModal({
  isOpen,
  language,
  activeProject,
  activeScene,
  onClose,
  onCreateProjectFromPlan,
  onReplaceActiveScene,
}: AIDirectorModalProps) {
  const [mode, setMode] = useState<DirectorMode>('idea');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [idea, setIdea] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [sceneCount, setSceneCount] = useState(4);

  const [scriptText, setScriptText] = useState('');
  const [singleSceneInstruction, setSingleSceneInstruction] = useState('');

  const [plan, setPlan] = useState<DirectorProductionPlan | null>(null);
  const [singleSceneProposal, setSingleSceneProposal] = useState<DirectorPlanScene | null>(null);
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSingleSceneProposal(null);
    fetchAiStatus()
      .then((res) => setAiConfigured(res.configured))
      .catch(() => setAiConfigured(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGeneratePlan = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const result =
        mode === 'idea'
          ? await generateAiDirectorPlan({
              idea: idea.trim(),
              language,
              subject: subject.trim() || undefined,
              gradeLevel: gradeLevel.trim() || undefined,
              aspectRatio,
              sceneCount,
            })
          : await convertAiScriptToAnimation({
              script: scriptText.trim(),
              language,
            });
      setPlan(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPlan = async () => {
    if (!plan) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      const scenes = plan.scenes.map((ps, idx) =>
        convertPlanSceneToStudioScene(ps, idx, language)
      );
      await onCreateProjectFromPlan({
        title: plan.projectTitle,
        description: `${plan.projectDescription}\n${plan.visualStyleSummary || ''}`.trim(),
        language,
        aspectRatio,
        learningObjectives: plan.learningObjectives,
        scenes,
      });
      setPlan(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setApplying(false);
    }
  };

  const handleRegenerateSingleScene = async () => {
    if (!activeProject || !activeScene) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const regenerated = await regenerateAiSingleScene({
        projectTitle: activeProject.title,
        sceneTitle: activeScene.title,
        narrationText: activeScene.narrationText,
        instruction: singleSceneInstruction.trim(),
        language,
      });
      setSingleSceneProposal(regenerated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate scene proposal');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmApplySingleScene = () => {
    if (!activeScene || !singleSceneProposal || !onReplaceActiveScene) return;
    const converted = convertPlanSceneToStudioScene(singleSceneProposal, 0, language);
    onReplaceActiveScene({
      ...converted,
      id: activeScene.id,
      audio: activeScene.audio,
    });
    setSingleSceneProposal(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-director-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 id="ai-director-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {language === 'ar'
                  ? 'المساعد الإبداعي وإخراج الأنيميشن (AI Director)'
                  : 'AI Production Director & Script Choreographer'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'ar'
                  ? 'يقترح خطة الإنتاج والمشاهد والشخصيات والحركات — وتراجعها وتعدلها بنفسك قبل التطبيق.'
                  : 'Proposes full animated storyboards and choreography for you to review and edit before applying.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {aiConfigured === false && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {language === 'ar'
                  ? 'مفتاح GEMINI_API_KEY غير مفعّل حاليًا في البيئة. لن يتم تلفيق أي خطط وهمية؛ اضبط المفتاح في إعدادات الخادم أو الأسرار لتفعيل التوليد الحقيقي.'
                  : 'GEMINI_API_KEY is not configured. Configure it in server environment/secrets to enable AI generation.'}
              </span>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('idea');
                setPlan(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                mode === 'idea'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'فكرة إلى خطة إنتاج متكاملة' : 'Idea to Production Plan'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('script');
                setPlan(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                mode === 'script'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'تحويل سيناريو مكتوب إلى أنيميشن' : 'Script to Animation'}</span>
            </button>
            {activeProject && activeScene && (
              <button
                type="button"
                onClick={() => {
                  setMode('single_scene');
                  setPlan(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  mode === 'single_scene'
                    ? 'bg-blue-700 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? 'إعادة توليد المشهد الحالي فقط' : 'Regenerate Current Scene'}</span>
              </button>
            )}
          </div>

          {mode === 'idea' && !plan && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? 'فكرة الفيديو أو الدرس' : 'Video / Lesson Idea'}
                </label>
                <textarea
                  rows={3}
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder={
                    language === 'ar'
                      ? 'مثال: فيديو كرتوني يشرح قانون أوم والكهرباء لطلاب الإعدادي مع معلم وسبورة ومجسم ثلاثي الأبعاد...'
                      : 'e.g. Cartoon lesson explaining photosynthesis in a garden with a teacher and student...'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'المادة' : 'Subject'}
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={language === 'ar' ? 'الفيزياء / الرياضيات' : 'Science'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'الصف الدراسي' : 'Grade'}
                  </label>
                  <input
                    type="text"
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    placeholder={language === 'ar' ? 'الخامس الابتدائي' : 'Grade 5'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'الأبعاد' : 'Aspect Ratio'}
                  </label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="16:9">16:9 (YouTube)</option>
                    <option value="9:16">9:16 (Shorts / Reels)</option>
                    <option value="1:1">1:1 (Square)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'عدد المشاهد' : 'Scenes'}
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={sceneCount}
                    onChange={(e) => setSceneCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {mode === 'script' && !plan && (
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {language === 'ar'
                  ? 'أدخل السيناريو الوصفي للمشاهد والحركات'
                  : 'Enter Descriptive Action Script'}
              </label>
              <textarea
                rows={6}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder={
                  language === 'ar'
                    ? 'يدخل المعلم الفصل، يرحب بالطلاب وهو يلوح بيده، يقف بجانب السبورة ويشرح معادلة الطاقة E = mc² ثم يشير إليها بابتسامة...'
                    : 'Teacher enters classroom, waves to students, stands by chalkboard explaining E=mc^2...'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {mode === 'single_scene' && activeScene && !singleSceneProposal && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                <strong>{language === 'ar' ? 'المشهد الحالي:' : 'Current Scene:'}</strong> {activeScene.title}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'ar'
                    ? 'كيف تريد تحسين أو إعادة إخراج هذا المشهد؟'
                    : 'How should AI suggest an upgrade for this scene?'}
                </label>
                <textarea
                  rows={3}
                  value={singleSceneInstruction}
                  onChange={(e) => setSingleSceneInstruction(e.target.value)}
                  placeholder={
                    language === 'ar'
                      ? 'اجعل الشرح أبسط مع إضافة سبورة ومعادلة وتغيير البيئة إلى مختبر العلوم...'
                      : 'Make explanation simpler with a chalkboard equation inside a science lab...'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {mode === 'single_scene' && singleSceneProposal && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {language === 'ar' ? 'مراجعة مقترح المشهد قبل التطبيق' : 'Review Scene Proposal Before Applying'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSingleSceneProposal(null)}
                  className="text-xs font-semibold text-slate-600 underline dark:text-slate-300 cursor-pointer"
                >
                  {language === 'ar' ? 'تجاهل وإعادة الطلب' : 'Discard & Edit Prompt'}
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {language === 'ar' ? 'العنوان المقترح (قابل للتعديل)' : 'Proposed Title'}
                </label>
                <input
                  type="text"
                  value={singleSceneProposal.title}
                  onChange={(e) =>
                    setSingleSceneProposal({ ...singleSceneProposal, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {language === 'ar' ? 'نص الشرح المقترح' : 'Proposed Narration'}
                </label>
                <textarea
                  rows={3}
                  value={singleSceneProposal.narrationText}
                  onChange={(e) =>
                    setSingleSceneProposal({ ...singleSceneProposal, narrationText: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>⏱ {singleSceneProposal.durationSec}s</span>
                <span>• {singleSceneProposal.environmentPreset}</span>
                <span>• {singleSceneProposal.recommendedVisualMode || 'chalkboard'}</span>
                {singleSceneProposal.keyPointText && (
                  <span>• {singleSceneProposal.keyPointText}</span>
                )}
              </div>
            </div>
          )}

          {/* Editable Production Plan Review Stage */}
          {plan && (
            <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900 dark:bg-blue-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {language === 'ar' ? 'مراجعة خطة الإنتاج قبل الإنشاء' : 'Review & Edit Plan Before Applying'}
                </h3>
                <button
                  type="button"
                  onClick={() => setPlan(null)}
                  className="text-xs font-semibold text-blue-700 underline cursor-pointer dark:text-blue-400"
                >
                  {language === 'ar' ? 'تعديل المدخلات' : 'Edit Prompt'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={plan.projectTitle}
                  onChange={(e) => setPlan({ ...plan, projectTitle: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={plan.visualStyleSummary}
                  onChange={(e) => setPlan({ ...plan, visualStyleSummary: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="space-y-2.5">
                {plan.scenes.map((sc, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={sc.title}
                        onChange={(e) => {
                          const next = [...plan.scenes];
                          next[idx] = { ...sc, title: e.target.value };
                          setPlan({ ...plan, scenes: next });
                        }}
                        className="flex-1 rounded border border-slate-200 px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                      />
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {sc.environmentPreset} · {sc.characterAction} · {sc.durationSec}s
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={sc.narrationText}
                      onChange={(e) => {
                        const next = [...plan.scenes];
                        next[idx] = { ...sc, narrationText: e.target.value };
                        setPlan({ ...plan, scenes: next });
                      }}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {language === 'ar' ? 'إغلاق' : 'Close'}
          </button>

          {mode === 'single_scene' ? (
            singleSceneProposal ? (
              <button
                type="button"
                onClick={handleConfirmApplySingleScene}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{language === 'ar' ? 'اعتماد وتطبيق على المشهد' : 'Approve & Apply to Scene'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRegenerateSingleScene}
                disabled={busy || aiConfigured === false}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                <span>{language === 'ar' ? 'اقتراح تعديل المشهد للمراجعة' : 'Generate Scene Proposal'}</span>
              </button>
            )
          ) : !plan ? (
            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={busy || aiConfigured === false || (mode === 'idea' ? !idea.trim() : !scriptText.trim())}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{language === 'ar' ? 'إعداد خطة الإنتاج والمراجعة' : 'Generate Plan for Review'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApplyPlan}
              disabled={applying}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>{language === 'ar' ? 'اعتماد الخطة وإنشاء المشروع' : 'Approve & Create Project'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
