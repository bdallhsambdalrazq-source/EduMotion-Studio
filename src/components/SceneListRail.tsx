import {
  ArrowDown,
  ArrowUp,
  Box,
  Copy,
  Mic,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AppLanguage, Scene } from '../types/studio';
import { formatDurationClock } from '../utils/studioLogic';
import { getUiText } from '../utils/i18n';

interface SceneListRailProps {
  scenes: Scene[];
  activeSceneId: string;
  language?: AppLanguage;
  onSelectScene: (sceneId: string) => void;
  onAddScene: () => void;
  onDuplicateScene: (sceneId: string) => void;
  onMoveScene: (fromIndex: number, toIndex: number) => void;
  onDeleteScene: (sceneId: string) => void;
}

export function SceneListRail({
  scenes,
  activeSceneId,
  language = 'ar',
  onSelectScene,
  onAddScene,
  onDuplicateScene,
  onMoveScene,
  onDeleteScene,
}: SceneListRailProps) {
  const t = getUiText(language);

  return (
    <aside
      aria-label={language === 'ar' ? 'قائمة المشاهد' : 'Scenes List'}
      className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.scenesHeader}
          </h2>
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {language === 'ar'
              ? `${scenes.length} مشاهد في المشروع`
              : `${scenes.length} scenes in project`}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddScene}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.addScene}</span>
        </button>
      </div>

      <div className="max-h-[420px] space-y-1.5 overflow-y-auto p-3 lg:max-h-[calc(100vh-280px)]">
        {scenes.map((scene, index) => {
          const isActive = scene.id === activeSceneId;
          const sceneNumber = String(index + 1).padStart(2, '0');

          return (
            <div
              key={scene.id}
              className={`rounded-lg border transition-colors ${
                isActive
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectScene(scene.id)}
                aria-current={isActive ? 'true' : undefined}
                className="flex w-full items-start gap-3 p-3 text-start focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer"
              >
                <span
                  style={{ backgroundColor: scene.backgroundColor }}
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300/60 shadow-inner"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {sceneNumber}
                    </span>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {scene.scene3d?.enabled && (
                        <Box
                          className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400"
                          aria-label="3D"
                        />
                      )}
                      {scene.audio && (
                        <Mic
                          className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                          aria-label={language === 'ar' ? 'يحتوي على صوت' : 'Has audio'}
                        />
                      )}
                      <span className="font-mono-tabular">
                        {formatDurationClock(scene.durationSec)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {scene.title.trim() || `${language === 'ar' ? 'المشهد' : 'Scene'} ${index + 1}`}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {scene.narrationText.trim() ||
                      (language === 'ar' ? 'بدون نص شرح بعد' : 'No narration yet')}
                  </p>
                </div>
              </button>

              {/* Row action toolbar */}
              <div className="flex items-center justify-end gap-1 border-t border-slate-100 px-2 py-1.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onMoveScene(index, index - 1)}
                  disabled={index === 0}
                  aria-label={language === 'ar' ? 'تحريك للأعلى' : 'Move up'}
                  title={language === 'ar' ? 'تحريك للأعلى' : 'Move up'}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveScene(index, index + 1)}
                  disabled={index === scenes.length - 1}
                  aria-label={language === 'ar' ? 'تحريك للأسفل' : 'Move down'}
                  title={language === 'ar' ? 'تحريك للأسفل' : 'Move down'}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateScene(scene.id)}
                  aria-label={language === 'ar' ? 'تكرار المشهد' : 'Duplicate scene'}
                  title={language === 'ar' ? 'تكرار المشهد' : 'Duplicate scene'}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteScene(scene.id)}
                  disabled={scenes.length <= 1}
                  aria-label={language === 'ar' ? 'حذف المشهد' : 'Delete scene'}
                  title={
                    scenes.length <= 1
                      ? language === 'ar'
                        ? 'يجب بقاء مشهد واحد على الأقل'
                        : 'At least one scene is required'
                      : language === 'ar'
                      ? 'حذف المشهد'
                      : 'Delete scene'
                  }
                  className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
