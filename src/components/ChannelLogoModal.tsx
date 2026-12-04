import { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  ChannelLogoConfig,
  ChannelLogoPosition,
} from '../types/studio';
import {
  deleteChannelLogoFile,
  getChannelLogoUrl,
  uploadChannelLogoFile,
} from '../services/api';

interface ChannelLogoModalProps {
  isOpen: boolean;
  language: AppLanguage;
  hasActiveProject: boolean;
  projectTitle?: string;
  projectLogo: ChannelLogoConfig | null;
  savedGlobalLogo: ChannelLogoConfig | null;
  onClose: () => void;
  onApplyToProject: (logo: ChannelLogoConfig | null) => Promise<void> | void;
  onSaveGlobalLogo: (logo: ChannelLogoConfig | null) => Promise<void> | void;
  onInsertBrandedScene?: (role: 'intro' | 'outro', logo: ChannelLogoConfig | null) => void;
}

const POSITION_OPTIONS: Array<{
  id: ChannelLogoPosition;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'top-right', labelAr: 'أعلى اليمين', labelEn: 'Top Right' },
  { id: 'top-left', labelAr: 'أعلى اليسار', labelEn: 'Top Left' },
  { id: 'bottom-right', labelAr: 'أسفل اليمين', labelEn: 'Bottom Right' },
  { id: 'bottom-left', labelAr: 'أسفل اليسار', labelEn: 'Bottom Left' },
];

export function ChannelLogoModal({
  isOpen,
  language,
  hasActiveProject,
  projectTitle,
  projectLogo,
  savedGlobalLogo,
  onClose,
  onApplyToProject,
  onSaveGlobalLogo,
  onInsertBrandedScene,
}: ChannelLogoModalProps) {
  const isAr = language === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<ChannelLogoConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveForFuture, setSaveForFuture] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (projectLogo) {
      setDraft({ ...projectLogo });
      setSaveForFuture(
        Boolean(savedGlobalLogo && savedGlobalLogo.fileName === projectLogo.fileName)
      );
    } else if (!hasActiveProject && savedGlobalLogo) {
      setDraft({ ...savedGlobalLogo, enabled: false });
      setSaveForFuture(true);
    } else {
      setDraft(null);
      setSaveForFuture(false);
    }
  }, [isOpen, hasActiveProject, projectLogo, savedGlobalLogo]);

  if (!isOpen) return null;

  const triggerFilePicker = () => {
    setErrorMessage(null);
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
      setErrorMessage(
        isAr
          ? 'يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP أو SVG).'
          : 'Please select a valid image file (PNG, JPG, WebP, or SVG).'
      );
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const uploaded = await uploadChannelLogoFile(file);
      const nextDraft: ChannelLogoConfig = {
        // Keep disabled by default so the user previews first and chooses explicitly
        enabled: draft ? draft.enabled : false,
        fileName: uploaded.fileName,
        originalName: uploaded.originalName,
        position: draft?.position ?? 'top-left',
        sizePct: draft?.sizePct ?? 12,
        opacity: draft?.opacity ?? 0.9,
        marginPct: draft?.marginPct ?? 3,
        updatedAt: new Date().toISOString(),
      };
      setDraft(nextDraft);
      setStatusMessage(
        isAr
          ? 'تم رفع اللوجو للمعاينة. يمكنك ضبط موضعه وحجمه وشفافيته ثم تفعيله عند الرغبة.'
          : 'Logo uploaded for preview. Adjust placement, size, and opacity, then enable when ready.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUseSavedGlobalLogo = () => {
    if (!savedGlobalLogo) return;
    setErrorMessage(null);
    setDraft({
      ...savedGlobalLogo,
      // Never auto-enable on a project until the user explicitly chooses
      enabled: false,
      updatedAt: new Date().toISOString(),
    });
    setSaveForFuture(true);
    setStatusMessage(
      isAr
        ? 'تم تحميل اللوجو المحفوظ للمعاينة. فعّل خيار الظهور إذا أردت وضعه على هذا المشروع.'
        : 'Saved logo loaded into preview. Enable visibility if you want it shown in this project.'
    );
  };

  const handleRemoveLogoFromProject = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const removedFileName = draft?.fileName;
      setDraft(null);
      if (hasActiveProject) {
        await onApplyToProject(null);
      }
      if (
        removedFileName &&
        !saveForFuture &&
        savedGlobalLogo?.fileName !== removedFileName
      ) {
        await deleteChannelLogoFile(removedFileName).catch(() => undefined);
      }
      setStatusMessage(
        isAr
          ? 'تمت إزالة اللوجو من المشروع وإخفاؤه من المشاهد والفيديو.'
          : 'Channel logo removed from the project and hidden from scenes/video.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to remove logo');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSavedGlobalLogo = async () => {
    if (!savedGlobalLogo) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const targetFile = savedGlobalLogo.fileName;
      await onSaveGlobalLogo(null);
      if (draft?.fileName !== targetFile) {
        await deleteChannelLogoFile(targetFile).catch(() => undefined);
      }
      setSaveForFuture(false);
      setStatusMessage(
        isAr
          ? 'تم مسح اللوجو المحفوظ للمشاريع القادمة.'
          : 'Cleared the saved reusable logo for future projects.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete saved logo');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGlobalOnly = async () => {
    if (!draft) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await onSaveGlobalLogo({
        ...draft,
        enabled: false,
        updatedAt: new Date().toISOString(),
      });
      setSaveForFuture(true);
      setStatusMessage(
        isAr
          ? 'تم حفظ اللوجو وإعداداته في مكتبة الاستوديو للاستخدام السريع في المشاريع القادمة.'
          : 'Logo & placement saved globally for quick reuse in future projects.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save global logo');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyAndClose = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const finalLogo = draft
        ? { ...draft, updatedAt: new Date().toISOString() }
        : null;
      if (hasActiveProject) {
        await onApplyToProject(finalLogo);
      }
      if (finalLogo && saveForFuture) {
        await onSaveGlobalLogo({
          ...finalLogo,
          // Saved template keeps layout defaults, never forces auto-display without user choice
          enabled: false,
        });
      }
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to apply logo');
    } finally {
      setBusy(false);
    }
  };

  const previewPositionStyle = (logo: ChannelLogoConfig): React.CSSProperties => {
    const margin = `${logo.marginPct ?? 3}%`;
    const style: React.CSSProperties = {
      width: `${logo.sizePct}%`,
      opacity: logo.opacity,
      maxHeight: '28%',
    };
    if (logo.position.startsWith('top')) style.top = margin;
    else style.bottom = margin;
    if (logo.position.endsWith('right')) style.right = margin;
    else style.left = margin;
    return style;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="channel-logo-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <ImagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="channel-logo-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {isAr ? 'لوجو القناة' : 'Channel Logo'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {hasActiveProject
                  ? isAr
                    ? `المشروع الحالي: ${projectTitle || ''} — لا يظهر اللوجو إلا باختيارك الصريح.`
                    : `Current project: ${projectTitle || ''} — Logo stays hidden unless enabled.`
                  : isAr
                  ? 'إدارة اللوجو المحفوظ لاستخدامه في المشاريع القادمة.'
                  : 'Manage saved reusable logo for upcoming projects.'}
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

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          onChange={handleFileSelected}
          className="hidden"
          data-testid="channel-logo-file-input"
        />

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-[1.15fr_1fr]">
          {/* Live Stage Preview Column */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {isAr ? 'معاينة اللوجو قبل استخدامه' : 'Live Logo Preview'}
              </span>
              {draft ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    draft.enabled
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {draft.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {draft.enabled
                    ? isAr
                      ? 'مفعّل في الفيديو والمشاهد'
                      : 'Enabled on Video & Scenes'
                    : isAr
                    ? 'معاينة فقط (غير ظاهر في الفيديو)'
                    : 'Preview Only (Hidden in Video)'}
                </span>
              ) : (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {isAr ? 'لا يوجد لوجو حاليًا' : 'No Logo Selected'}
                </span>
              )}
            </div>

            {/* 16:9 Stage Mockup */}
            <div
              dir="ltr"
              data-testid="channel-logo-preview-stage"
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-300 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 shadow-inner dark:border-slate-700"
            >
              {/* Mock educational frame content */}
              <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center pointer-events-none select-none">
                <span className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200">
                  {isAr ? 'نموذج إطار الدرس التعليمي (16:9)' : 'Lesson Video Frame Preview (16:9)'}
                </span>
                <p className="mt-3 text-base font-bold text-white/90">
                  {projectTitle || (isAr ? 'عنوان المشهد التعليمي' : 'Educational Scene Title')}
                </p>
                <p className="mt-1 text-xs text-slate-300/80">
                  {isAr
                    ? 'تأكد من عدم تغطية العنوان أو السبورة باللوجو'
                    : 'Verify logo placement does not cover lesson text'}
                </p>
              </div>

              {draft && (
                <img
                  src={getChannelLogoUrl(draft.fileName)}
                  alt={draft.originalName}
                  style={previewPositionStyle(draft)}
                  className={`absolute object-contain pointer-events-none transition-all duration-150 ${
                    draft.enabled ? 'ring-0' : 'ring-2 ring-dashed ring-amber-400/75 rounded'
                  }`}
                />
              )}

              {!draft && (
                <div className="absolute inset-0 flex items-end justify-center pb-4 pointer-events-none">
                  <span className="text-[11px] text-slate-400">
                    {isAr
                      ? 'اضغط على «إضافة اللوجو» لرفع صورة شعار قناتك'
                      : 'Click "Add Logo" to upload your channel image'}
                  </span>
                </div>
              )}
            </div>

            {/* Real Action Buttons: Add / Change / Remove */}
            <div className="flex flex-wrap items-center gap-2">
              {!draft ? (
                <button
                  type="button"
                  onClick={triggerFilePicker}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>{isAr ? 'إضافة اللوجو' : 'Add Logo'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={triggerFilePicker}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>{isAr ? 'تغيير اللوجو' : 'Change Logo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveLogoFromProject}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{isAr ? 'إزالة اللوجو' : 'Remove Logo'}</span>
                  </button>
                </>
              )}

              {savedGlobalLogo && savedGlobalLogo.fileName !== draft?.fileName && (
                <button
                  type="button"
                  onClick={handleUseSavedGlobalLogo}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <BookmarkCheck className="h-4 w-4 text-emerald-600" />
                  <span>
                    {isAr ? 'استخدام اللوجو المحفوظ مسبقًا' : 'Use Saved Logo'}
                  </span>
                </button>
              )}
            </div>

            {/* Saved Global Logo Status Card */}
            {savedGlobalLogo && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/70">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getChannelLogoUrl(savedGlobalLogo.fileName)}
                    alt={savedGlobalLogo.originalName}
                    className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-900 object-contain p-1 dark:border-slate-600"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {isAr ? 'اللوجو المحفوظ للمشاريع القادمة:' : 'Saved Reusable Logo:'}{' '}
                      {savedGlobalLogo.originalName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isAr
                        ? 'جاهز للاستخدام عند اختيارك فقط — لا يضاف تلقائيًا.'
                        : 'Ready on demand — never added automatically.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDeleteSavedGlobalLogo}
                  disabled={busy}
                  title={isAr ? 'حذف من المحفوظات' : 'Delete saved logo'}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 cursor-pointer"
                >
                  {isAr ? 'مسح المحفوظ' : 'Clear Saved'}
                </button>
              </div>
            )}
          </div>

          {/* Controls Column */}
          <div className="space-y-4">
            {/* Explicit Policy Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <p className="text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                {isAr
                  ? 'خصوصية وتحكم كامل: لن يظهر أي لوجو على المشاهد أو الفيديو المصدّر إلا إذا فعّلت خيار الظهور بنفسك.'
                  : 'Full control: No logo will appear on any scene or exported video unless you explicitly turn it on.'}
              </p>
            </div>

            {draft ? (
              <>
                {/* Enable / Disable Toggle */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <div>
                      <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                        {isAr ? 'إظهار اللوجو في الفيديو والمشاهد' : 'Show Logo in Video & Scenes'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {draft.enabled
                          ? isAr
                            ? 'مفعّل — سيظهر في المعاينة وتصدير الفيديو والملفات'
                            : 'Active — visible on stage and exports'
                          : isAr
                          ? 'متوقف — مخفي ولن يظهر على الفيديو'
                          : 'Off — hidden from stage and video'}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) =>
                        setDraft({ ...draft, enabled: e.target.checked })
                      }
                      data-testid="channel-logo-enable-toggle"
                      className="h-5 w-5 accent-indigo-700 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Position */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                    {isAr ? 'مكان اللوجو في الشاشة' : 'Logo Placement'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {POSITION_OPTIONS.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, position: pos.id })}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          draft.position === pos.id
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {isAr ? pos.labelAr : pos.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Size Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>{isAr ? 'حجم اللوجو (نسبة العرض)' : 'Logo Size (% width)'}</span>
                    <span className="font-mono-tabular text-indigo-700 dark:text-indigo-300">
                      {draft.sizePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={30}
                    step={1}
                    value={draft.sizePct}
                    onChange={(e) =>
                      setDraft({ ...draft, sizePct: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-indigo-700 cursor-pointer"
                  />
                </div>

                {/* Opacity Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>{isAr ? 'شفافية اللوجو' : 'Logo Opacity'}</span>
                    <span className="font-mono-tabular text-indigo-700 dark:text-indigo-300">
                      {Math.round(draft.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={Math.round(draft.opacity * 100)}
                    onChange={(e) =>
                      setDraft({ ...draft, opacity: Number(e.target.value) / 100 })
                    }
                    className="mt-1.5 w-full accent-indigo-700 cursor-pointer"
                  />
                </div>

                {/* Margin Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>{isAr ? 'المسافة من الحافة' : 'Edge Margin'}</span>
                    <span className="font-mono-tabular text-indigo-700 dark:text-indigo-300">
                      {draft.marginPct ?? 3}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={draft.marginPct ?? 3}
                    onChange={(e) =>
                      setDraft({ ...draft, marginPct: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-indigo-700 cursor-pointer"
                  />
                </div>

                {/* Optional Brand Identity & Intro/Outro Scene Controls */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                    {isAr ? 'الهوية البصرية الاختيارية للقناة' : 'Optional Channel Brand Identity'}
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={draft.channelName ?? ''}
                      onChange={(e) => setDraft({ ...draft, channelName: e.target.value })}
                      placeholder={isAr ? 'اسم القناة / الأكاديمية' : 'Channel / Academy Name'}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <select
                      value={draft.brandFont ?? 'Cairo'}
                      onChange={(e) => setDraft({ ...draft, brandFont: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="Cairo">Cairo</option>
                      <option value="Tajawal">Tajawal</option>
                      <option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic</option>
                      <option value="Amiri">Amiri</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-900">
                      <span>{isAr ? 'لون أساسي' : 'Primary'}</span>
                      <input
                        type="color"
                        value={draft.primaryColor ?? '#1D4ED8'}
                        onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                        className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-900">
                      <span>{isAr ? 'لون ثانوي' : 'Accent'}</span>
                      <input
                        type="color"
                        value={draft.secondaryColor ?? '#0F172A'}
                        onChange={(e) => setDraft({ ...draft, secondaryColor: e.target.value })}
                        className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>

                  {hasActiveProject && onInsertBrandedScene && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertBrandedScene('intro', draft);
                          setStatusMessage(
                            isAr
                              ? 'تم إدراج مشهد افتتاحي بالهوية في بداية المشروع.'
                              : 'Branded Intro scene inserted at the beginning.'
                          );
                        }}
                        className="rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
                      >
                        {isAr ? '+ مشهد افتتاحي بالهوية' : '+ Branded Intro Scene'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertBrandedScene('outro', draft);
                          setStatusMessage(
                            isAr
                              ? 'تم إدراج مشهد ختامي بالهوية في نهاية المشروع.'
                              : 'Branded Outro scene inserted at the end.'
                          );
                        }}
                        className="rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
                      >
                        {isAr ? '+ مشهد ختامي بالهوية' : '+ Branded Outro Scene'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Save for Future Projects */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60 space-y-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={saveForFuture}
                      onChange={(e) => setSaveForFuture(e.target.checked)}
                      className="h-4 w-4 accent-indigo-700 cursor-pointer"
                    />
                    <span>
                      {isAr
                        ? 'حفظ اللوجو لاستخدامه في المشاريع القادمة'
                        : 'Save logo for future projects'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveGlobalOnly}
                    disabled={busy}
                    className="w-full rounded-lg border border-indigo-200 bg-white py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
                  >
                    {isAr ? 'حفظ الآن في مكتبة اللوجو الدائمة' : 'Save Now to Reusable Library'}
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isAr
                    ? 'ارفع صورة اللوجو بالضغط على «إضافة اللوجو» لتظهر هنا أدوات التحكم في المكان والحجم والشفافية.'
                    : 'Upload a logo via "Add Logo" to unlock placement, sizing, opacity, and video visibility controls.'}
                </p>
              </div>
            )}

            {errorMessage && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {errorMessage}
              </div>
            )}
            {statusMessage && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? 'الصيغ المدعومة: PNG بخلفية شفافة، JPG، WebP، SVG'
              : 'Supported formats: Transparent PNG, JPG, WebP, SVG'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
            {hasActiveProject && (
              <button
                type="button"
                onClick={handleApplyAndClose}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isAr ? 'حفظ وتطبيق على المشروع' : 'Save & Apply to Project'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
