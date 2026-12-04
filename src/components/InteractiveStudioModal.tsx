import { useState } from 'react';
import { CheckCircle2, GitBranch, MousePointerClick, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { AppLanguage, InteractiveActivity, InteractiveActivityKind, Project } from '../types/studio';
import { createDefaultInteractiveActivity, evaluateDragDropMatches } from '../utils/interactiveStudio';

interface InteractiveStudioModalProps {
  isOpen: boolean;
  language: AppLanguage;
  project: Project | null;
  onClose: () => void;
  onSaveProject: (project: Project) => Promise<void>;
}

export function InteractiveStudioModal({
  isOpen,
  language,
  project,
  onClose,
  onSaveProject,
}: InteractiveStudioModalProps) {
  const isAr = language === 'ar';
  const [selectedMatches, setSelectedMatches] = useState<Record<string, string>>({});
  const [matchResult, setMatchResult] = useState<{ correct: number; total: number; percent: number } | null>(null);

  if (!isOpen || !project) return null;

  const activities = project.interactiveActivities ?? [];

  const saveActivities = async (next: InteractiveActivity[]) => {
    await onSaveProject({
      ...project,
      interactiveActivities: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAdd = async (kind: InteractiveActivityKind) => {
    const act = createDefaultInteractiveActivity(kind, language);
    await saveActivities([act, ...activities]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'استوديو التعلم التفاعلي' : 'Interactive Learning Studio'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'أنشئ نقاط توقف تفاعلية، أنشطة سحب وإفلات، وخرائط ذهنية قابلة لإعادة الاستخدام.'
                  : 'Create interactive video pause checkpoints, drag-and-drop activities, and mind maps.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => handleAdd('hotspot_pause')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            {isAr ? '+ نقطة توقف وسؤال أثناء الفيديو' : '+ Video Pause Checkpoint'}
          </button>
          <button
            type="button"
            onClick={() => handleAdd('drag_drop')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {isAr ? '+ نشاط مطابقة وسحب وإفلات' : '+ Drag & Drop Matching'}
          </button>
          <button
            type="button"
            onClick={() => handleAdd('mind_map')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5" />
            {isAr ? '+ خريطة ذهنية تفاعلية' : '+ Interactive Mind Map'}
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {activities.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500 dark:border-slate-700">
              {isAr
                ? 'لا توجد أنشطة تفاعلية بعد. اختر نوع النشاط من الأعلى لإضافته.'
                : 'No interactive activities yet. Pick an activity type above to add one.'}
            </div>
          ) : (
            activities.map((act) => (
              <div key={act.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={act.title}
                    onChange={(e) =>
                      saveActivities(activities.map((a) => (a.id === act.id ? { ...a, title: e.target.value } : a)))
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => saveActivities(activities.filter((a) => a.id !== act.id))}
                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {act.kind === 'drag_drop' && act.dragPairs && (
                  <div className="mt-3 space-y-2 text-xs">
                    {act.dragPairs.map((pair) => (
                      <div key={pair.id} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-100 px-3 py-2 font-semibold dark:bg-slate-800">
                          {pair.left}
                        </div>
                        <select
                          value={selectedMatches[pair.id] || ''}
                          onChange={(e) => setSelectedMatches({ ...selectedMatches, [pair.id]: e.target.value })}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="">{isAr ? 'اختر المطابقة...' : 'Select match...'}</option>
                          {act.dragPairs!.map((opt) => (
                            <option key={opt.id} value={opt.right}>
                              {opt.right}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setMatchResult(evaluateDragDropMatches(act.dragPairs!, selectedMatches))}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isAr ? 'تحقق من الإجابة' : 'Check Matches'}
                      </button>
                      {matchResult && (
                        <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {matchResult.correct} / {matchResult.total} ({matchResult.percent}%)
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {act.kind === 'mind_map' && act.mindMapNodes && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    {act.mindMapNodes.map((node) => (
                      <span
                        key={node.id}
                        style={{ borderColor: node.color || '#2563EB' }}
                        className="rounded-full border-2 bg-slate-50 px-3 py-1 font-semibold dark:bg-slate-800"
                      >
                        {node.parentId ? '↳ ' : '★ '}
                        {node.label}
                      </span>
                    ))}
                  </div>
                )}

                {act.kind === 'hotspot_pause' && (
                  <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-blue-50 p-2.5 text-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                      <strong>{isAr ? 'زمن التوقف:' : 'Pause At:'}</strong> {act.pauseAtSec ?? 5}s
                    </div>
                    <div className="rounded-lg bg-slate-100 p-2.5 dark:bg-slate-800">
                      {act.questionPrompt}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
