import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Film,
  GraduationCap,
  Images,
  Loader2,
  Presentation,
  ShieldCheck,
  Subtitles,
  X,
} from 'lucide-react';
import type { AppLanguage, AspectRatio, Project } from '../types/studio';
import {
  fetchExportCapabilities,
  getChannelLogoUrl,
  getProjectMediaUrl,
} from '../services/api';
import {
  exportProjectToMp4,
  type VideoExportProgress,
} from '../utils/videoExportEngine';
import {
  formatDurationClock,
  getAspectDimensions,
  getProjectTotalDuration,
  makeSafeExportFilename,
  sanitizeDuration,
} from '../utils/studioLogic';
import { analyzeProjectQuality } from '../utils/qualityChecker';
import { exportSubtitlesToSrt } from '../utils/subtitleUtils';
import { renderUnifiedStageFrame } from '../utils/stageCompositor';
import {
  generateDocxHandout,
  generateFramesZip,
  generateInteractiveLessonHtml,
  generateInteractivePresentationHtml,
  generatePdfFromJpegPages,
  generatePptxDeck,
  generateScorm12Package,
  renderHandoutCoverCanvas,
  renderHandoutQuizSummaryCanvas,
  type PdfJpegPageInput,
} from '../utils/multiFormatExporter';

interface VideoExportModalProps {
  isOpen: boolean;
  project: Project;
  language: AppLanguage;
  onClose: () => void;
  onOpenQualityCenter?: () => void;
}

type ExportTab = 'video' | 'pdf' | 'slides' | 'interactive' | 'docs';
type ExportPresetId = 'youtube_720p' | 'youtube_1080p' | 'youtube_4k' | 'shorts_916' | 'square_11';

const EXPORT_PRESETS: Record<
  ExportPresetId,
  { ar: string; en: string; ratio: AspectRatio; width: number; height: number }
> = {
  youtube_720p: {
    ar: 'YouTube HD 720p (16:9 سريع)',
    en: 'YouTube HD 720p (16:9 Fast)',
    ratio: '16:9',
    width: 1280,
    height: 720,
  },
  youtube_1080p: {
    ar: 'YouTube Full HD 1080p (16:9)',
    en: 'YouTube Full HD 1080p (16:9)',
    ratio: '16:9',
    width: 1920,
    height: 1080,
  },
  youtube_4k: {
    ar: 'YouTube 4K UHD (3840×2160)',
    en: 'YouTube 4K UHD (3840×2160)',
    ratio: '16:9',
    width: 3840,
    height: 2160,
  },
  shorts_916: {
    ar: 'Shorts / Reels / TikTok (1080×1920)',
    en: 'Shorts / Reels / TikTok (1080×1920)',
    ratio: '9:16',
    width: 1080,
    height: 1920,
  },
  square_11: {
    ar: 'مربع اجتماعي (1080×1080)',
    en: 'Square Social (1080×1080)',
    ratio: '1:1',
    width: 1080,
    height: 1080,
  },
};

function triggerUint8Download(bytes: Uint8Array, fileName: string, mimeType: string) {
  if (bytes.byteLength === 0) {
    throw new Error('Generated export buffer is empty');
  }
  const blob = new Blob([bytes.slice().buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function triggerTextDownload(text: string, fileName: string, mimeType: string) {
  const bytes = new TextEncoder().encode(text);
  triggerUint8Download(bytes, fileName, mimeType);
}

async function loadImageOptional(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function renderAllSceneFrames(
  project: Project,
  language: AppLanguage,
  mime: 'image/jpeg' | 'image/png',
  width: number,
  height: number
): Promise<Array<{ bytes: Uint8Array; width: number; height: number }>> {
  const imageCache = new Map<string, HTMLImageElement>();
  const imgs = (project.mediaAssets ?? []).filter((m) => m.kind === 'image');
  await Promise.all(
    imgs.map(async (m) => {
      const loaded = await loadImageOptional(getProjectMediaUrl(project.id, m.fileName));
      if (loaded) imageCache.set(m.fileName, loaded);
    })
  );

  let logoImage: HTMLImageElement | null = null;
  if (project.channelLogo?.enabled && project.channelLogo.fileName) {
    logoImage = await loadImageOptional(getChannelLogoUrl(project.channelLogo.fileName));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const out: Array<{ bytes: Uint8Array; width: number; height: number }> = [];
  for (let i = 0; i < project.scenes.length; i += 1) {
    const sc = project.scenes[i];
    const dur = sanitizeDuration(sc.durationSec);
    renderUnifiedStageFrame(ctx, width, height, {
      scene: sc,
      sceneIndex: i,
      totalScenes: project.scenes.length,
      localTimeSec: Math.min(dur * 0.65, Math.max(0.5, dur - 0.5)),
      lang: language,
      imageCache,
      showTextOverlay: true,
      showSubtitles: false,
      enableAutoBlink: true,
      isExport: true,
      channelLogo: project.channelLogo ?? null,
      logoImage: project.channelLogo?.enabled ? logoImage : null,
      quizCard: sc.quizCardId
        ? (project.quizzes ?? []).find((q) => q.id === sc.quizCardId) ?? null
        : null,
    });

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, 0.92)
    );
    if (!blob) throw new Error('Failed to encode scene frame');
    const buf = new Uint8Array(await blob.arrayBuffer());
    out.push({ bytes: buf, width, height });
  }
  return out;
}

export function VideoExportModal({
  isOpen,
  project,
  language,
  onClose,
  onOpenQualityCenter,
}: VideoExportModalProps) {
  const isAr = language === 'ar';
  const defaultPreset: ExportPresetId =
    project.aspectRatio === '9:16'
      ? 'shorts_916'
      : project.aspectRatio === '1:1'
      ? 'square_11'
      : 'youtube_720p';

  const [tab, setTab] = useState<ExportTab>('video');
  const [preset, setPreset] = useState<ExportPresetId>(defaultPreset);
  const [fps, setFps] = useState<24 | 30>(24);
  const [quality, setQuality] = useState<'high' | 'fast'>('high');
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean | null>(null);
  const [ffmpegPath, setFfmpegPath] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<VideoExportProgress | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [multiSuccessMsg, setMultiSuccessMsg] = useState<string | null>(null);
  const [multiBusy, setMultiBusy] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPreset(
      project.aspectRatio === '9:16'
        ? 'shorts_916'
        : project.aspectRatio === '1:1'
        ? 'square_11'
        : 'youtube_720p'
    );
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    setDownloadUrl(null);
    setProgress(null);
    fetchExportCapabilities()
      .then((res) => {
        setFfmpegAvailable(res.ffmpegAvailable);
        setFfmpegPath(res.ffmpegPath);
      })
      .catch(() => setFfmpegAvailable(false));

    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen, project.aspectRatio]);

  if (!isOpen) return null;

  const totalDuration = getProjectTotalDuration(project);
  const audioCount = project.scenes.filter((s) => s.audio !== null).length;
  const charCount = project.scenes.reduce((sum, s) => sum + (s.characters?.length ?? 0), 0);
  const subtitleCount = project.scenes.reduce(
    (sum, s) => sum + (s.subtitles?.length ?? 0),
    0
  );
  const qaIssues = analyzeProjectQuality(project);
  const qaErrorsAndWarnings = qaIssues.filter((i) => i.severity !== 'info').length;

  const handleStartExport = async () => {
    setErrorMsg(null);
    setDownloadUrl(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);

    const cfg = EXPORT_PRESETS[preset] ?? {
      ...getAspectDimensions(project.aspectRatio ?? '16:9'),
      ratio: project.aspectRatio ?? '16:9',
    };
    try {
      const result = await exportProjectToMp4({
        project,
        width: cfg.width,
        height: cfg.height,
        fps,
        quality,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setDownloadUrl(result.downloadUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
          ? 'فشل تصدير الفيديو.'
          : 'Video export failed.'
      );
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleExportStudentPdf = async () => {
    setMultiBusy(true);
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    try {
      const dims = getAspectDimensions(project.aspectRatio ?? '16:9');
      const pages: PdfJpegPageInput[] = [];

      const coverCanvas = document.createElement('canvas');
      coverCanvas.width = dims.width;
      coverCanvas.height = dims.height;
      const coverCtx = coverCanvas.getContext('2d');
      if (coverCtx) {
        renderHandoutCoverCanvas(coverCtx, dims.width, dims.height, project, language);
        const coverBlob = await new Promise<Blob | null>((r) =>
          coverCanvas.toBlob(r, 'image/jpeg', 0.92)
        );
        if (coverBlob) {
          pages.push({
            jpegBytes: new Uint8Array(await coverBlob.arrayBuffer()),
            width: coverCanvas.width,
            height: coverCanvas.height,
          });
        }
      }

      const sceneFrames = await renderAllSceneFrames(
        project,
        language,
        'image/jpeg',
        dims.width,
        dims.height
      );
      for (const f of sceneFrames) {
        pages.push({ jpegBytes: f.bytes, width: f.width, height: f.height });
      }

      if ((project.quizzes ?? []).length > 0) {
        const quizCanvas = document.createElement('canvas');
        quizCanvas.width = dims.width;
        quizCanvas.height = dims.height;
        const quizCtx = quizCanvas.getContext('2d');
        if (quizCtx) {
          renderHandoutQuizSummaryCanvas(quizCtx, dims.width, dims.height, project, language);
          const quizBlob = await new Promise<Blob | null>((r) =>
            quizCanvas.toBlob(r, 'image/jpeg', 0.92)
          );
          if (quizBlob) {
            pages.push({
              jpegBytes: new Uint8Array(await quizBlob.arrayBuffer()),
              width: quizCanvas.width,
              height: quizCanvas.height,
            });
          }
        }
      }

      const pdfBytes = generatePdfFromJpegPages(pages, { title: project.title });
      const fileName = makeSafeExportFilename(`${project.title}-student-handout`, 'pdf');
      triggerUint8Download(pdfBytes, fileName, 'application/pdf');
      setMultiSuccessMsg(
        isAr
          ? `تم إنشاء وتنزيل ملزمة الطالب PDF (${pages.length} صفحات).`
          : `Exported Student PDF (${pages.length} pages).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setMultiBusy(false);
    }
  };

  const handleExportPptx = async () => {
    setMultiBusy(true);
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    try {
      const dims = getAspectDimensions(project.aspectRatio ?? '16:9');
      const frames = await renderAllSceneFrames(
        project,
        language,
        'image/jpeg',
        dims.width,
        dims.height
      );
      const pptxBytes = await generatePptxDeck({
        project,
        slideJpegs: frames.map((f) => f.bytes),
        lang: language,
      });
      triggerUint8Download(
        pptxBytes,
        makeSafeExportFilename(project.title, 'pptx'),
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      );
      setMultiSuccessMsg(
        isAr
          ? `تم تصدير عرض PowerPoint (.pptx) بـ ${frames.length} شرائح مع ملاحظات المحاضر.`
          : `Exported PowerPoint (.pptx) with ${frames.length} slides.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PPTX export failed');
    } finally {
      setMultiBusy(false);
    }
  };

  const handleExportHtmlSlides = () => {
    setErrorMsg(null);
    const html = generateInteractivePresentationHtml(project, language);
    triggerTextDownload(
      html,
      makeSafeExportFilename(`${project.title}-slides`, 'html'),
      'text/html;charset=utf-8'
    );
    setMultiSuccessMsg(
      isAr ? 'تم تصدير العرض التفاعلي بصيغة HTML.' : 'Exported Interactive HTML Slides.'
    );
  };

  const handleExportInteractiveLesson = () => {
    setErrorMsg(null);
    const html = generateInteractiveLessonHtml(project, language);
    triggerTextDownload(
      html,
      makeSafeExportFilename(`${project.title}-lesson`, 'html'),
      'text/html;charset=utf-8'
    );
    setMultiSuccessMsg(
      isAr ? 'تم تصدير الدرس التفاعلي الذاتي (.html).' : 'Exported Interactive HTML5 Lesson.'
    );
  };

  const handleExportScorm = async () => {
    setMultiBusy(true);
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    try {
      const zipBytes = await generateScorm12Package({ project, lang: language });
      triggerUint8Download(
        zipBytes,
        makeSafeExportFilename(`${project.title}-scorm12`, 'zip'),
        'application/zip'
      );
      setMultiSuccessMsg(
        isAr
          ? 'تم تصدير حزمة SCORM 1.2 (.zip) متوافقة مع Moodle وأنظمة إدارة التعلم.'
          : 'Exported SCORM 1.2 (.zip) LMS package.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'SCORM export failed');
    } finally {
      setMultiBusy(false);
    }
  };

  const handleExportDocx = async () => {
    setMultiBusy(true);
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    try {
      const docxBytes = await generateDocxHandout({ project, lang: language });
      triggerUint8Download(
        docxBytes,
        makeSafeExportFilename(`${project.title}-handout`, 'docx'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      setMultiSuccessMsg(
        isAr ? 'تم تصدير مذكرة الدرس بصيغة Word (.docx).' : 'Exported Word Handout (.docx).'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'DOCX export failed');
    } finally {
      setMultiBusy(false);
    }
  };

  const handleExportFramesZip = async (ext: 'png' | 'jpg') => {
    setMultiBusy(true);
    setErrorMsg(null);
    setMultiSuccessMsg(null);
    try {
      const dims = getAspectDimensions(project.aspectRatio ?? '16:9');
      const frames = await renderAllSceneFrames(
        project,
        language,
        ext === 'png' ? 'image/png' : 'image/jpeg',
        dims.width,
        dims.height
      );
      const zipBytes = await generateFramesZip({
        frames: frames.map((f) => f.bytes),
        ext,
        baseName: project.title,
      });
      triggerUint8Download(
        zipBytes,
        makeSafeExportFilename(`${project.title}-${ext}-frames`, 'zip'),
        'application/zip'
      );
      setMultiSuccessMsg(
        isAr
          ? `تم تصدير ${frames.length} إطارات (${ext.toUpperCase()}) داخل أرشيف ZIP.`
          : `Exported ${frames.length} ${ext.toUpperCase()} frames in ZIP.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Frames export failed');
    } finally {
      setMultiBusy(false);
    }
  };

  const handleDownloadFullSrt = () => {
    let cursor = 0;
    const shifted = [];
    for (const sc of project.scenes) {
      for (const c of sc.subtitles ?? []) {
        shifted.push({
          ...c,
          startSec: cursor + c.startSec,
          endSec: cursor + c.endSec,
        });
      }
      cursor += sanitizeDuration(sc.durationSec);
    }
    const content = exportSubtitlesToSrt(shifted);
    triggerTextDownload(
      content,
      makeSafeExportFilename(project.title, 'srt'),
      'text/plain;charset=utf-8'
    );
    setMultiSuccessMsg(isAr ? 'تم تنزيل ملف الترجمة SRT.' : 'Exported SRT subtitles.');
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-mp4-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2 id="export-mp4-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'مركز التصدير والنشر متعدد الصيغ' : 'Multi-Format Publishing Center'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'انشر نفس الدرس كفيديو MP4 أو ملزمة PDF أو PowerPoint أو درس تفاعلي HTML / SCORM 1.2 أو Word.'
                  : 'Publish your lesson as MP4 Video, Printable PDF, PowerPoint PPTX, Interactive HTML5 / SCORM 1.2, or Word DOCX.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (exporting) handleCancel();
              onClose();
            }}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Format Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-slate-100 bg-slate-50 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          {(
            [
              { id: 'video', icon: Film, ar: 'فيديو MP4', en: 'MP4 Video' },
              { id: 'pdf', icon: FileText, ar: 'ملزمة PDF للطلاب', en: 'Student PDF' },
              { id: 'slides', icon: Presentation, ar: 'عروض PowerPoint', en: 'PowerPoint & Slides' },
              { id: 'interactive', icon: GraduationCap, ar: 'درس تفاعلي & SCORM', en: 'HTML5 & SCORM 1.2' },
              { id: 'docs', icon: BookOpen, ar: 'Word وصور وترجمة', en: 'DOCX, Frames & SRT' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`export-tab-${item.id}`}
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                  setMultiSuccessMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  tab === item.id
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isAr ? item.ar : item.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Pre-flight QA notice */}
          {qaErrorsAndWarnings > 0 && onOpenQualityCenter && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <span>
                {isAr
                  ? `تم رصد ${qaErrorsAndWarnings} ملاحظات في مركز الجودة قبل التصدير.`
                  : `${qaErrorsAndWarnings} quality notices detected before export.`}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQualityCenter();
                }}
                className="inline-flex items-center gap-1 rounded bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 cursor-pointer"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>{isAr ? 'مراجعة' : 'Review'}</span>
              </button>
            </div>
          )}

          {/* Composition Summary */}
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3.5 text-xs dark:border-slate-700 sm:grid-cols-4">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                {isAr ? 'المدة الإجمالية' : 'Duration'}
              </dt>
              <dd className="mt-0.5 font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                {formatDurationClock(totalDuration)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                {isAr ? 'المشاهد' : 'Scenes'}
              </dt>
              <dd className="mt-0.5 font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                {project.scenes.length}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                {isAr ? 'الشخصيات / الأسئلة' : 'Chars / Quizzes'}
              </dt>
              <dd className="mt-0.5 font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                {charCount} / {(project.quizzes ?? []).length}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                {isAr ? 'لوجو القناة' : 'Channel Logo'}
              </dt>
              <dd className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                {project.channelLogo?.enabled
                  ? isAr
                    ? 'مفعّل'
                    : 'Enabled'
                  : isAr
                  ? 'غير مفعّل'
                  : 'Off'}
              </dd>
            </div>
          </dl>

          {tab === 'video' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                {ffmpegAvailable === null ? (
                  <span className="text-slate-600 dark:text-slate-300">
                    {isAr ? 'جارٍ فحص محرك FFmpeg...' : 'Checking FFmpeg encoder...'}
                  </span>
                ) : ffmpegAvailable ? (
                  <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isAr
                          ? 'محرك FFmpeg (H.264 + AAC) جاهز للتصدير الحقيقي'
                          : 'FFmpeg (H.264 + AAC) ready'}
                      </span>
                    </span>
                    <span dir="ltr" className="truncate font-mono text-[10px] opacity-80">
                      {ffmpegPath}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 font-semibold text-red-700 dark:text-red-400">
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isAr
                        ? 'لم يتم العثور على FFmpeg في هذا النظام.'
                        : 'FFmpeg binary not detected on this system.'}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="export-res-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    {isAr ? 'قالب الدقة والمنصة' : 'Resolution & Platform Preset'}
                  </label>
                  <select
                    id="export-res-select"
                    value={preset}
                    disabled={exporting}
                    onChange={(e) => setPreset(e.target.value as ExportPresetId)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {Object.entries(EXPORT_PRESETS).map(([key, val]) => (
                      <option key={key} value={key}>
                        {isAr ? val.ar : val.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="export-fps-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    {isAr ? 'الإطارات / السرعة' : 'FPS / Quality'}
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <select
                      id="export-fps-select"
                      value={fps}
                      disabled={exporting}
                      onChange={(e) => setFps(Number(e.target.value) === 30 ? 30 : 24)}
                      className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value={24}>24p</option>
                      <option value={30}>30p</option>
                    </select>
                    <select
                      value={quality}
                      disabled={exporting}
                      onChange={(e) => setQuality(e.target.value === 'fast' ? 'fast' : 'high')}
                      aria-label={isAr ? 'جودة التصدير' : 'Render Quality'}
                      className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="high">{isAr ? 'عالية' : 'High'}</option>
                      <option value="fast">{isAr ? 'سريع' : 'Fast'}</option>
                    </select>
                  </div>
                </div>
              </div>

              {progress && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <span>
                      {progress.phase === 'preparing'
                        ? isAr
                          ? 'تحضير الأصول وبيئة 2D/3D...'
                          : 'Preparing assets & 2D/3D stage...'
                        : progress.phase === 'rendering'
                        ? isAr
                          ? `تصيير الإطارات (${progress.currentFrame} / ${progress.totalFrames})`
                          : `Rendering frames (${progress.currentFrame} / ${progress.totalFrames})`
                        : progress.phase === 'encoding'
                        ? isAr
                          ? 'دمج الصوت والموسيقى والترميز عبر FFmpeg...'
                          : 'Muxing voiceover, music & encoding MP4...'
                        : isAr
                        ? 'اكتمل تصدير الفيديو بنجاح!'
                        : 'MP4 export completed!'}
                    </span>
                    <span className="font-mono-tabular">
                      {progress.percent}%
                      {progress.etaSeconds !== null && progress.etaSeconds > 0
                        ? ` · ~${progress.etaSeconds}s`
                        : ''}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      style={{ width: `${progress.percent}%` }}
                      className="h-full bg-blue-600 transition-all duration-150"
                    />
                  </div>
                </div>
              )}

              {downloadUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/50">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    {isAr
                      ? 'ملف MP4 جاهز للتنزيل والتشغيل:'
                      : 'Your MP4 file is ready:'}
                  </span>
                  <a
                    href={downloadUrl}
                    download={makeSafeExportFilename(project.title, 'mp4')}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{isAr ? 'تنزيل ملف MP4' : 'Download MP4'}</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {tab === 'pdf' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'تصدير ملزمة PDF احترافية للطلاب والطباعة' : 'Printable Student Handout PDF'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'يتضمن غلاف الدرس والأهداف، جميع المشاهد والسبورات والمعادلات والخرائط بدقة عالية (مع إظهار اللوجو فقط إذا فعّلته)، وملخص أسئلة المراجعة في النهاية.'
                  : 'Includes lesson cover & objectives, high-DPI scene frames (logo included only if enabled), and quiz review sheet.'}
              </p>
              <button
                type="button"
                data-testid="export-pdf-btn"
                onClick={handleExportStudentPdf}
                disabled={multiBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {multiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                <span>{isAr ? 'إنشاء وتنزيل ملف PDF' : 'Generate & Download PDF'}</span>
              </button>
            </div>
          )}

          {tab === 'slides' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  PowerPoint (.pptx)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'ملف عرض تقديمي فعلي بصيغة PPTX يفتح في Microsoft PowerPoint مع شريحة لكل مشهد وملاحظات المحاضر.'
                    : 'Genuine OOXML PowerPoint deck with high-DPI slide visuals and speaker notes.'}
                </p>
                <button
                  type="button"
                  data-testid="export-pptx-btn"
                  onClick={handleExportPptx}
                  disabled={multiBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {multiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Presentation className="h-4 w-4" />}
                  <span>{isAr ? 'تنزيل PowerPoint (.pptx)' : 'Download PPTX'}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? 'عرض شرائح تفاعلي (HTML5)' : 'Interactive Slides Deck (.html)'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'ملف HTML مستقل يعمل في أي متصفح دون إنترنت مع تنقل بالأسهم وملاحظات المحاضر.'
                    : 'Standalone offline HTML5 deck with keyboard navigation and speaker notes.'}
                </p>
                <button
                  type="button"
                  data-testid="export-html-slides-btn"
                  onClick={handleExportHtmlSlides}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <FileCode2 className="h-4 w-4 text-blue-600" />
                  <span>{isAr ? 'تنزيل شرائح HTML' : 'Download HTML Slides'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'interactive' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? 'درس تفاعلي كامل للطلاب (HTML5)' : 'Interactive Lesson Package (HTML5)'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'صفحة تعليمية متكاملة تشمل الأهداف، محاور الشرح، السبورات، الرسوم، واختبارات التقييم الذاتي بالتصحيح الفوري.'
                    : 'Complete self-paced lesson page with objectives, visual cards, and self-grading quizzes.'}
                </p>
                <button
                  type="button"
                  data-testid="export-html-lesson-btn"
                  onClick={handleExportInteractiveLesson}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <FileCode2 className="h-4 w-4" />
                  <span>{isAr ? 'تنزيل درس تفاعلي (.html)' : 'Download Interactive Lesson'}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  SCORM 1.2 LMS (.zip)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr ? (
                    <>
                      حزمة قياسية تحتوي ملف <span dir="ltr">imsmanifest.xml</span> وتتبع الدرجات{' '}
                      <span dir="ltr">LMSInitialize / LMSSetValue</span> لمنصات{' '}
                      <span dir="ltr">Moodle</span> أو <span dir="ltr">Blackboard</span>.
                    </>
                  ) : (
                    'Standard SCORM 1.2 archive with imsmanifest.xml and LMS score tracking.'
                  )}
                </p>
                <button
                  type="button"
                  data-testid="export-scorm-btn"
                  onClick={handleExportScorm}
                  disabled={multiBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {multiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GraduationCap className="h-4 w-4" />}
                  <span>{isAr ? 'تنزيل حزمة SCORM (.zip)' : 'Download SCORM 1.2 (.zip)'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'docs' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Microsoft Word (.docx)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'مذكرة نصية قابلة للتعديل بدعم كامل للعربية RTL تشمل السيناريو والمعادلات والأسئلة.'
                    : 'Editable RTL/LTR Word document with script, equations, data tables, and quiz.'}
                </p>
                <button
                  type="button"
                  data-testid="export-docx-btn"
                  onClick={handleExportDocx}
                  disabled={multiBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {multiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
                  <span>{isAr ? 'تنزيل ملف Word (.docx)' : 'Download DOCX'}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? 'صور المشاهد (PNG / JPG ZIP) + SRT' : 'Scene Frames (ZIP) & SRT'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'تصدير جميع شرائح المشاهد كصور عالية الجودة أو تصدير ملف الترجمة الموحد.'
                    : 'Export high-resolution PNG/JPG slide images in a ZIP or unified SRT subtitles.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="export-png-zip-btn"
                    onClick={() => handleExportFramesZip('png')}
                    disabled={multiBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <Images className="h-3.5 w-3.5" />
                    <span>PNG ZIP</span>
                  </button>
                  <button
                    type="button"
                    data-testid="export-jpg-zip-btn"
                    onClick={() => handleExportFramesZip('jpg')}
                    disabled={multiBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <Images className="h-3.5 w-3.5" />
                    <span>JPG ZIP</span>
                  </button>
                  {subtitleCount > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadFullSrt}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      <Subtitles className="h-3.5 w-3.5" />
                      <span>SRT</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {errorMsg}
            </p>
          )}
          {multiSuccessMsg && (
            <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{multiSuccessMsg}</span>
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          {subtitleCount > 0 ? (
            <button
              type="button"
              onClick={handleDownloadFullSrt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Subtitles className="h-3.5 w-3.5" />
              <span>{isAr ? 'تنزيل ترجمة المشروع (SRT)' : 'Download Full SRT'}</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {isAr ? `${audioCount} مشاهد بصوت مسجّل` : `${audioCount} voiced scenes`}
            </span>
          )}

          <div className="flex items-center gap-3">
            {exporting ? (
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400 cursor-pointer"
              >
                {isAr ? 'إلغاء التصدير' : 'Cancel Export'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            )}

            {tab === 'video' && (
              <button
                type="button"
                onClick={handleStartExport}
                disabled={exporting || ffmpegAvailable === false}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {exporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{isAr ? 'جارٍ التصدير...' : 'Exporting...'}</span>
                  </>
                ) : (
                  <>
                    <Film className="h-4 w-4" aria-hidden="true" />
                    <span>{isAr ? 'بدء تصدير MP4' : 'Start MP4 Export'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
