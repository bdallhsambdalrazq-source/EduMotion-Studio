import { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Plus, Trash2, X } from 'lucide-react';
import type {
  AppLanguage,
  ChalkboardConfig,
  ChalkboardEquation,
  ChalkStroke,
} from '../types/studio';
import { createDefaultChalkboard, generateId } from '../utils/studioLogic';
import { formatEducationalEquation } from '../utils/arabicTextTools';

interface ChalkboardModalProps {
  isOpen: boolean;
  language: AppLanguage;
  sceneDurationSec: number;
  existingBoard: ChalkboardConfig | null;
  onClose: () => void;
  onSaveBoard: (board: ChalkboardConfig) => void;
}

const MATH_SYMBOLS = ['=', '+', '−', '×', '÷', '√', 'π', '∑', '²', '³', '→', '≤', '≥', '≠', 'H₂O', 'CO₂'];

export function ChalkboardModal({
  isOpen,
  language,
  sceneDurationSec,
  existingBoard,
  onClose,
  onSaveBoard,
}: ChalkboardModalProps) {
  const [board, setBoard] = useState<ChalkboardConfig>(() =>
    existingBoard ?? createDefaultChalkboard(sceneDurationSec)
  );
  const [newEq, setNewEq] = useState('');
  const [strokeColor, setStrokeColor] = useState('#FEF08A');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [drawing, setDrawing] = useState(false);
  const [currentPoints, setCurrentPoints] = useState<Array<{ x: number; y: number }>>([]);

  const padRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setBoard(existingBoard ? JSON.parse(JSON.stringify(existingBoard)) : createDefaultChalkboard(sceneDurationSec));
    }
  }, [isOpen, existingBoard, sceneDurationSec]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = padRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isChalk = board.style === 'chalkboard';
    ctx.fillStyle = isChalk ? '#0F3D2E' : '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw existing strokes + active stroke
    const allStrokes: Array<{ color: string; width: number; points: Array<{ x: number; y: number }> }> = [
      ...(board.strokes ?? []),
      ...(currentPoints.length > 1
        ? [{ color: strokeColor, width: strokeWidth, points: currentPoints }]
        : []),
    ];

    for (const s of allStrokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * canvas.width, s.points[0].y * canvas.height);
      for (let i = 1; i < s.points.length; i += 1) {
        ctx.lineTo(s.points[i].x * canvas.width, s.points[i].y * canvas.height);
      }
      ctx.stroke();
    }
  }, [isOpen, board.style, board.strokes, currentPoints, strokeColor, strokeWidth]);

  if (!isOpen) return null;

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawing(true);
    setCurrentPoints([getNormPoint(e)]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    setCurrentPoints((prev) => [...prev, getNormPoint(e)]);
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (currentPoints.length > 1) {
      const idx = board.strokes.length;
      const startSec = Math.min(sceneDurationSec - 1, Math.round((0.4 + idx * 0.9) * 10) / 10);
      const stroke: ChalkStroke = {
        id: generateId('stk'),
        color: strokeColor,
        width: strokeWidth,
        points: currentPoints,
        revealStartSec: startSec,
        revealEndSec: Math.min(sceneDurationSec, startSec + 1.4),
      };
      setBoard((prev) => ({ ...prev, strokes: [...prev.strokes, stroke] }));
    }
    setCurrentPoints([]);
  };

  const handleAddEquation = () => {
    if (!newEq.trim()) return;
    const eq: ChalkboardEquation = {
      id: generateId('eq'),
      text: newEq.trim(),
      color: board.style === 'chalkboard' ? '#FEF08A' : '#0F172A',
      fontSize: 26,
      revealSec: Math.min(sceneDurationSec - 0.5, board.equations.length * 1.6 + 0.4),
    };
    setBoard((prev) => ({ ...prev, equations: [...prev.equations, eq] }));
    setNewEq('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chalkboard-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <PenTool className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <h2 id="chalkboard-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar' ? 'السبورة الذكية التفاعلية والكتابة اليدوية' : 'Interactive Smart Chalkboard & Drawing'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-[1fr_320px]">
          {/* Left: Freehand Drawing Pad */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBoard({ ...board, style: 'chalkboard' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    board.style === 'chalkboard'
                      ? 'bg-emerald-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {language === 'ar' ? 'سبورة خضراء' : 'Chalkboard'}
                </button>
                <button
                  type="button"
                  onClick={() => setBoard({ ...board, style: 'whiteboard' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    board.style === 'whiteboard'
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {language === 'ar' ? 'سبورة بيضاء' : 'Whiteboard'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={strokeColor}
                  onChange={(e) => setStrokeColor(e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded border border-slate-300"
                />
                <input
                  type="range"
                  min={2}
                  max={10}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setBoard((prev) => ({ ...prev, strokes: prev.strokes.slice(0, -1) }))
                  }
                  disabled={board.strokes.length === 0}
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                >
                  {language === 'ar' ? 'تراجع' : 'Undo'}
                </button>
                <button
                  type="button"
                  onClick={() => setBoard((prev) => ({ ...prev, strokes: [] }))}
                  disabled={board.strokes.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>{language === 'ar' ? 'مسح' : 'Clear'}</span>
                </button>
              </div>
            </div>

            <canvas
              ref={padRef}
              width={640}
              height={380}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full cursor-crosshair rounded-xl border-4 border-amber-900/70 touch-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'ارسم خطوطًا أو أسهمًا أو رسومًا توضيحية مباشرة بالماوس أو القلم، وسيتم رسمها تدريجيًا مع تشغيل الفيديو.'
                : 'Draw diagrams or arrows directly above; strokes animate smoothly over time during playback and MP4 export.'}
            </p>
          </div>

          {/* Right: Title + Timed Equations + Math Palette */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {language === 'ar' ? 'عنوان السبورة' : 'Board Header'}
              </label>
              <input
                type="text"
                value={board.title}
                onChange={(e) => setBoard({ ...board, title: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {language === 'ar' ? 'إضافة معادلة أو خطوة حل' : 'Add Equation or Step'}
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={newEq}
                  onChange={(e) => setNewEq(e.target.value)}
                  placeholder="a^2 + b^2 = c^2"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddEquation}
                  className="inline-flex items-center rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {MATH_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setNewEq((v) => `${v}${sym}`)}
                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
              {board.equations.map((eq, idx) => (
                <div
                  key={eq.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <span dir="ltr" className="truncate font-mono font-semibold">
                    {formatEducationalEquation(eq.text)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={0.2}
                      min={0}
                      max={sceneDurationSec}
                      value={eq.revealSec}
                      onChange={(e) => {
                        const next = [...board.equations];
                        next[idx] = { ...eq, revealSec: Number(e.target.value) };
                        setBoard({ ...board, equations: next });
                      }}
                      title="Reveal time (sec)"
                      className="w-12 rounded border border-slate-300 px-1 py-0.5 font-mono-tabular text-[10px] dark:border-slate-600 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBoard({
                          ...board,
                          equations: board.equations.filter((item) => item.id !== eq.id),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {language === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveBoard(board);
              onClose();
            }}
            className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            {language === 'ar' ? 'حفظ السبورة في المشهد' : 'Save Board to Scene'}
          </button>
        </div>
      </div>
    </div>
  );
}
