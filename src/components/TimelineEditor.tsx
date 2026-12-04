import { useRef, useState } from 'react';
import { Merge, Scissors, ZoomIn, ZoomOut } from 'lucide-react';
import {
  Box,
  Camera,
  Film,
  GripVertical,
  Layers,
  Mic,
  Music2,
  Sparkles,
  Subtitles,
  User,
} from 'lucide-react';
import type { AppLanguage, ProjectMusicTrack, Scene } from '../types/studio';
import { formatDurationClock, sanitizeDuration } from '../utils/studioLogic';
import { getUiText } from '../utils/i18n';
import type { StageSelectableKind } from './StagePreview';

interface TimelineEditorProps {
  scenes: Scene[];
  backgroundMusic?: ProjectMusicTrack | null;
  activeSceneIndex: number;
  sceneElapsedSec: number;
  selectedId: string | null;
  language: AppLanguage;
  onSeekGlobalTime: (globalTimeSec: number) => void;
  onSelectObject: (sceneIndex: number, id: string, kind: StageSelectableKind) => void;
  onMoveScene: (fromIndex: number, toIndex: number) => void;
  onSplitScene?: () => void;
  onMergeNextScene?: () => void;
}

export function TimelineEditor({
  scenes,
  backgroundMusic,
  activeSceneIndex,
  sceneElapsedSec,
  selectedId,
  language,
  onSeekGlobalTime,
  onSelectObject,
  onMoveScene,
  onSplitScene,
  onMergeNextScene,
}: TimelineEditorProps) {
  const t = getUiText(language);
  const tracksRef = useRef<HTMLDivElement | null>(null);
  const [dragSceneIndex, setDragSceneIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);

  let cursor = 0;
  const windows = scenes.map((scene, index) => {
    const dur = sanitizeDuration(scene.durationSec);
    const startSec = cursor;
    cursor += dur;
    return { scene, index, startSec, durationSec: dur };
  });

  const totalDuration = Math.max(1, cursor);
  const activeWin = windows[activeSceneIndex] ?? windows[0];
  const globalElapsed = activeWin
    ? Math.min(totalDuration, activeWin.startSec + sceneElapsedSec)
    : 0;
  const playheadPct = Math.max(0, Math.min(100, (globalElapsed / totalDuration) * 100));

  const handleRulerPointer = (clientX: number) => {
    const el = tracksRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio =
      language === 'ar'
        ? (rect.right - clientX) / rect.width
        : (clientX - rect.left) / rect.width;
    const clamped = Math.max(0, Math.min(1, ratio));
    onSeekGlobalTime(clamped * totalDuration);
  };

  return (
    <section
      aria-label={t.timelineTitle}
      className="mt-5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.timelineTitle}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'ar'
              ? 'اسحب المشاهد لإعادة الترتيب أو انقر للتنقل عبر المسارات'
              : 'Drag scenes to reorder or click anywhere across tracks to scrub'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onSplitScene && (
            <button
              type="button"
              onClick={onSplitScene}
              disabled={!activeWin || activeWin.durationSec < 2}
              title={language === 'ar' ? 'تقسيم المشهد عند المؤشر' : 'Split scene at playhead'}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Scissors className="h-3 w-3" />
              <span>{language === 'ar' ? 'تقسيم' : 'Split'}</span>
            </button>
          )}
          {onMergeNextScene && (
            <button
              type="button"
              onClick={onMergeNextScene}
              disabled={activeSceneIndex >= scenes.length - 1}
              title={language === 'ar' ? 'دمج مع المشهد التالي' : 'Merge with next scene'}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Merge className="h-3 w-3" />
              <span>{language === 'ar' ? 'دمج' : 'Merge'}</span>
            </button>
          )}
          <div className="inline-flex items-center rounded-md border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTimelineZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              aria-label={language === 'ar' ? 'تصغير الخط الزمني' : 'Zoom out timeline'}
              className="p-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimelineZoom(1)}
              className="px-1.5 font-mono-tabular text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {Math.round(timelineZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setTimelineZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
              aria-label={language === 'ar' ? 'تكبير الخط الزمني' : 'Zoom in timeline'}
              className="p-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300">
            {formatDurationClock(globalElapsed)} / {formatDurationClock(totalDuration)}
          </div>
        </div>
      </div>

      {/* Interactive Scrubber + Multi-Track Container */}
      <div className="overflow-x-auto pb-1">
        <div className="space-y-1.5" style={{ minWidth: `${Math.round(680 * timelineZoom)}px`, width: `${Math.round(100 * timelineZoom)}%` }}>
          {/* Ruler Track */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {language === 'ar' ? 'المؤشر الزمني' : 'Playhead'}
            </span>
            <div
              ref={tracksRef}
              role="slider"
              tabIndex={0}
              aria-label={language === 'ar' ? 'شريط التمرير الزمني' : 'Timeline scrubber'}
              aria-valuemin={0}
              aria-valuemax={totalDuration}
              aria-valuenow={Math.round(globalElapsed * 10) / 10}
              onClick={(e) => handleRulerPointer(e.clientX)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  onSeekGlobalTime(
                    Math.max(0, Math.min(totalDuration, globalElapsed + (language === 'ar' ? -1 : 1)))
                  );
                } else if (e.key === 'ArrowLeft') {
                  onSeekGlobalTime(
                    Math.max(0, Math.min(totalDuration, globalElapsed + (language === 'ar' ? 1 : -1)))
                  );
                }
              }}
              className="relative h-6 cursor-pointer rounded-md border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
            >
              {[0, 25, 50, 75, 100].map((pct) => (
                <div
                  key={pct}
                  style={{ insetInlineStart: `${pct}%` }}
                  className="pointer-events-none absolute top-0 h-full border-s border-slate-300/70 dark:border-slate-600/70"
                >
                  <span className="px-1 font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                    {formatDurationClock((pct / 100) * totalDuration)}
                  </span>
                </div>
              ))}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 z-10 h-full w-0.5 bg-red-600"
              >
                <div className="absolute -top-1 -start-1.5 h-3 w-3 rounded-sm bg-red-600" />
              </div>
            </div>
          </div>

          {/* Track 1: Scenes Track */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Layers className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{language === 'ar' ? 'المشاهد' : 'Scenes'}</span>
            </div>
            <div className="relative flex h-10 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) => {
                const widthPct = (win.durationSec / totalDuration) * 100;
                const isActive = win.index === activeSceneIndex;
                const isDropTarget = dragOverIndex === win.index && dragSceneIndex !== win.index;
                return (
                  <div
                    key={win.scene.id}
                    draggable
                    onDragStart={() => setDragSceneIndex(win.index)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(win.index);
                    }}
                    onDragLeave={() => setDragOverIndex(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragSceneIndex !== null && dragSceneIndex !== win.index) {
                        onMoveScene(dragSceneIndex, win.index);
                      }
                      setDragSceneIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragSceneIndex(null);
                      setDragOverIndex(null);
                    }}
                    onClick={() => onSeekGlobalTime(win.startSec)}
                    style={{ width: `${widthPct}%` }}
                    title={`${win.scene.title || `#${win.index + 1}`} (${win.durationSec}s)`}
                    className={`group relative flex h-full cursor-pointer items-center gap-1.5 border-e border-slate-200 px-2 text-xs transition-colors last:border-e-0 dark:border-slate-700 ${
                      isActive
                        ? 'bg-blue-100 text-blue-950 ring-1 ring-inset ring-blue-600 dark:bg-blue-900/50 dark:text-blue-100'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    } ${isDropTarget ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                  >
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-70" />
                    <span
                      style={{ backgroundColor: win.scene.backgroundColor }}
                      className="h-3 w-3 shrink-0 rounded-sm border border-black/20"
                    />
                    <span className="truncate font-semibold">
                      {win.index + 1}. {win.scene.title || (language === 'ar' ? 'مشهد' : 'Scene')}
                    </span>
                    <span className="ms-auto hidden font-mono-tabular text-[10px] opacity-70 sm:inline">
                      {win.durationSec}s
                    </span>
                  </div>
                );
              })}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 2: Camera Keyframes Track */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Camera className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              <span>{language === 'ar' ? 'الكاميرا' : 'Camera'}</span>
            </div>
            <div className="relative h-6 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) =>
                (win.scene.camera?.keyframes ?? []).map((kf) => {
                  const tPos = win.startSec + Math.min(win.durationSec, kf.timeSec);
                  return (
                    <button
                      key={kf.id}
                      type="button"
                      onClick={() => onSeekGlobalTime(tPos)}
                      style={{ insetInlineStart: `${(tPos / totalDuration) * 100}%` }}
                      title={`Zoom ${kf.zoom.toFixed(1)}x @ ${kf.timeSec}s`}
                      className="absolute top-1 h-4 -translate-x-1/2 cursor-pointer rounded bg-amber-500 px-1.5 font-mono-tabular text-[9px] font-bold text-slate-950 hover:bg-amber-400"
                    >
                      {kf.zoom.toFixed(1)}x
                    </button>
                  );
                })
              )}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 3: Characters & Action Clips Track */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <User className="h-3.5 w-3.5 text-cyan-600" aria-hidden="true" />
              <span>{language === 'ar' ? 'الشخصيات' : 'Characters'}</span>
            </div>
            <div className="relative h-7 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) =>
                (win.scene.characters ?? []).map((ch) => {
                  const isSel = ch.id === selectedId && win.index === activeSceneIndex;
                  const clips = ch.actionClips?.length
                    ? ch.actionClips
                    : [{ id: ch.id, action: ch.defaultAction, startSec: 0, endSec: win.durationSec }];
                  return clips.map((clip) => {
                    const s = win.startSec + Math.max(0, Math.min(win.durationSec, clip.startSec));
                    const e = win.startSec + Math.max(s - win.startSec + 0.3, Math.min(win.durationSec, clip.endSec));
                    return (
                      <button
                        key={`${ch.id}_${clip.id}`}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, ch.id, 'character');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, ((e - s) / totalDuration) * 100)}%`,
                        }}
                        title={`${ch.name}: ${clip.action}`}
                        className={`absolute top-1 h-5 cursor-pointer truncate rounded-sm px-1.5 text-start text-[10px] font-semibold ${
                          isSel
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-cyan-700 text-white hover:bg-cyan-600'
                        }`}
                      >
                        {ch.name} · {clip.action}
                      </button>
                    );
                  });
                })
              )}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 4: 2D Elements, Chalkboards & 3D */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Box className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{language === 'ar' ? 'العناصر و3D' : 'Elements & 3D'}</span>
            </div>
            <div className="relative h-8 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) => (
                <div key={win.scene.id} className="contents">
                  {win.scene.scene3d?.enabled && (
                    <div
                      onClick={() => onSeekGlobalTime(win.startSec)}
                      style={{
                        insetInlineStart: `${(win.startSec / totalDuration) * 100}%`,
                        width: `${(win.durationSec / totalDuration) * 100}%`,
                      }}
                      className="absolute top-0.5 h-3 cursor-pointer truncate rounded-sm bg-indigo-600/80 px-1 text-[9px] font-semibold text-white"
                    >
                      3D: {win.scene.scene3d.preset}
                    </div>
                  )}
                  {(win.scene.chalkboards ?? []).map((b) => {
                    const s = win.startSec + Math.min(win.durationSec, b.startTimeSec);
                    const d = Math.min(win.durationSec - (s - win.startSec), Math.max(0.5, b.durationSec));
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, b.id, 'board');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, (d / totalDuration) * 100)}%`,
                        }}
                        className="absolute bottom-0.5 h-3.5 cursor-pointer truncate rounded-sm bg-emerald-700 px-1 text-start text-[10px] font-semibold text-white"
                      >
                        {b.title}
                      </button>
                    );
                  })}
                  {(win.scene.charts ?? []).map((ch) => {
                    const s = win.startSec + Math.min(win.durationSec, ch.startTimeSec);
                    const d = Math.min(win.durationSec - (s - win.startSec), Math.max(0.5, ch.durationSec));
                    const isSel = ch.id === selectedId && win.index === activeSceneIndex;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, ch.id, 'chart');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, (d / totalDuration) * 100)}%`,
                        }}
                        className={`absolute top-0.5 h-3 cursor-pointer truncate rounded-sm px-1 text-start text-[9px] font-semibold ${
                          isSel ? 'bg-amber-500 text-slate-950' : 'bg-cyan-700 text-white'
                        }`}
                      >
                        {ch.title}
                      </button>
                    );
                  })}
                  {(win.scene.maps ?? []).map((mp) => {
                    const s = win.startSec + Math.min(win.durationSec, mp.startTimeSec);
                    const d = Math.min(win.durationSec - (s - win.startSec), Math.max(0.5, mp.durationSec));
                    const isSel = mp.id === selectedId && win.index === activeSceneIndex;
                    return (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, mp.id, 'map');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, (d / totalDuration) * 100)}%`,
                        }}
                        className={`absolute top-0.5 h-3 cursor-pointer truncate rounded-sm px-1 text-start text-[9px] font-semibold ${
                          isSel ? 'bg-amber-500 text-slate-950' : 'bg-teal-700 text-white'
                        }`}
                      >
                        {mp.title}
                      </button>
                    );
                  })}
                  {(win.scene.simulations ?? []).map((sim) => {
                    const s = win.startSec + Math.min(win.durationSec, sim.startTimeSec);
                    const d = Math.min(win.durationSec - (s - win.startSec), Math.max(0.5, sim.durationSec));
                    const isSel = sim.id === selectedId && win.index === activeSceneIndex;
                    return (
                      <button
                        key={sim.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, sim.id, 'simulation');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, (d / totalDuration) * 100)}%`,
                        }}
                        className={`absolute top-0.5 h-3 cursor-pointer truncate rounded-sm px-1 text-start text-[9px] font-semibold ${
                          isSel ? 'bg-amber-500 text-slate-950' : 'bg-indigo-700 text-white'
                        }`}
                      >
                        {sim.title}
                      </button>
                    );
                  })}
                  {(win.scene.processSteps ?? []).map((proc) => {
                    const s = win.startSec + Math.min(win.durationSec, proc.startTimeSec);
                    const d = Math.min(win.durationSec - (s - win.startSec), Math.max(0.5, proc.durationSec));
                    const isSel = proc.id === selectedId && win.index === activeSceneIndex;
                    return (
                      <button
                        key={proc.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, proc.id, 'process');
                          onSeekGlobalTime(s + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(s / totalDuration) * 100}%`,
                          width: `${Math.max(2, (d / totalDuration) * 100)}%`,
                        }}
                        className={`absolute top-0.5 h-3 cursor-pointer truncate rounded-sm px-1 text-start text-[9px] font-semibold ${
                          isSel ? 'bg-amber-500 text-slate-950' : 'bg-purple-700 text-white'
                        }`}
                      >
                        {proc.title}
                      </button>
                    );
                  })}
                  {(win.scene.elements ?? []).map((el) => {
                    const elStart = win.startSec + Math.min(win.durationSec, el.startTimeSec);
                    const elDur = Math.min(
                      win.durationSec - (elStart - win.startSec),
                      Math.max(0.4, el.durationSec)
                    );
                    const isSel = el.id === selectedId && win.index === activeSceneIndex;
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => {
                          onSelectObject(win.index, el.id, 'element');
                          onSeekGlobalTime(elStart + 0.05);
                        }}
                        style={{
                          insetInlineStart: `${(elStart / totalDuration) * 100}%`,
                          width: `${Math.max(2, (elDur / totalDuration) * 100)}%`,
                        }}
                        title={el.label}
                        className={`absolute bottom-0.5 h-3.5 cursor-pointer truncate rounded-sm px-1 text-start text-[10px] font-semibold transition-colors ${
                          isSel
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-sky-600 text-white hover:bg-sky-500'
                        }`}
                      >
                        {el.text || el.label}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 5: Particles & SFX Effects */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-pink-500" aria-hidden="true" />
              <span>{language === 'ar' ? 'المؤثرات وSFX' : 'Effects & SFX'}</span>
            </div>
            <div className="relative h-6 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) => (
                <div key={win.scene.id} className="contents">
                  {win.scene.particles && win.scene.particles.type !== 'none' && (
                    <div
                      onClick={() => onSeekGlobalTime(win.startSec)}
                      style={{
                        insetInlineStart: `${(win.startSec / totalDuration) * 100}%`,
                        width: `${(win.durationSec / totalDuration) * 100}%`,
                      }}
                      className="absolute top-0.5 h-2.5 cursor-pointer truncate rounded-sm bg-pink-600/80 px-1 text-[8px] font-bold text-white"
                    >
                      {win.scene.particles.type}
                    </div>
                  )}
                  {(win.scene.sfxClips ?? []).map((clip) => {
                    const s = win.startSec + Math.min(win.durationSec, clip.startSec);
                    return (
                      <button
                        key={clip.id}
                        type="button"
                        onClick={() => onSeekGlobalTime(s)}
                        style={{ insetInlineStart: `${(s / totalDuration) * 100}%` }}
                        className="absolute bottom-0.5 h-3 cursor-pointer rounded bg-fuchsia-600 px-1 text-[9px] font-semibold text-white"
                      >
                        ♪ {clip.label}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 6: Voiceover Audio & Background Music */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Mic className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{language === 'ar' ? 'الصوت والموسيقى' : 'Voice & Music'}</span>
            </div>
            <div className="relative h-7 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {backgroundMusic?.fileName && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0.5 flex h-2.5 items-center bg-teal-600/35 px-2 text-[9px] font-bold text-teal-950 dark:text-teal-200">
                  <Music2 className="me-1 h-2.5 w-2.5" />
                  <span className="truncate">{backgroundMusic.originalName}</span>
                </div>
              )}
              {windows.map((win) => {
                if (!win.scene.audio) return null;
                const offset = Math.max(
                  0,
                  Math.min(win.durationSec - 0.5, win.scene.audioStartOffsetSec ?? 0)
                );
                const audioStart = win.startSec + offset;
                const audioSpan = Math.min(
                  win.durationSec - offset,
                  Math.max(0.5, win.scene.audio.durationSec)
                );
                return (
                  <button
                    key={win.scene.id}
                    type="button"
                    onClick={() => onSeekGlobalTime(audioStart)}
                    style={{
                      insetInlineStart: `${(audioStart / totalDuration) * 100}%`,
                      width: `${Math.max(2, (audioSpan / totalDuration) * 100)}%`,
                    }}
                    className="absolute top-0.5 h-4 cursor-pointer truncate rounded bg-emerald-600 px-1.5 text-start text-[10px] font-semibold text-white hover:bg-emerald-500"
                  >
                    {win.scene.audio.source === 'tts'
                      ? 'TTS'
                      : win.scene.audio.source === 'imported'
                      ? language === 'ar'
                        ? 'مستورد'
                        : 'Imported'
                      : language === 'ar'
                      ? 'ميكروفون'
                      : 'Mic'}
                    : {win.scene.audio.durationSec.toFixed(1)}s
                  </button>
                );
              })}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>

          {/* Track 7: Subtitles Track */}
          <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Subtitles className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{language === 'ar' ? 'الترجمة' : 'Subtitles'}</span>
            </div>
            <div className="relative h-7 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
              {windows.map((win) =>
                (win.scene.subtitles ?? []).map((cue) => {
                  const s = win.startSec + Math.min(win.durationSec, cue.startSec);
                  const e = win.startSec + Math.min(win.durationSec, cue.endSec);
                  const span = Math.max(0.3, e - s);
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => onSeekGlobalTime(s + 0.05)}
                      style={{
                        insetInlineStart: `${(s / totalDuration) * 100}%`,
                        width: `${Math.max(1.5, (span / totalDuration) * 100)}%`,
                      }}
                      title={cue.text}
                      className="absolute top-1 h-5 cursor-pointer truncate rounded bg-violet-600 px-1.5 text-start text-[10px] font-semibold text-white hover:bg-violet-500"
                    >
                      {cue.text}
                    </button>
                  );
                })
              )}
              <div
                style={{ insetInlineStart: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 bg-red-600/70"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
