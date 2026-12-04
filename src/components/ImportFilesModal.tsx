import { useState } from 'react';
import { AlertTriangle, FileText, FileUp, Loader2, Sparkles, X } from 'lucide-react';
import type {
  AppLanguage,
  ImportedDocumentResult,
  Project,
  Scene,
} from '../types/studio';
import { importDocumentFile, importScormPackageToProject, uploadProjectMedia } from '../services/api';
import { createDefaultElement, createDefaultScene } from '../utils/studioLogic';

interface ImportFilesModalProps {
  isOpen: boolean;
  language: AppLanguage;
  activeProject: Project | null;
  onClose: () => void;
  onDocumentToAi: (doc: ImportedDocumentResult) => void;
  onCreateProjectFromDocument: (doc: ImportedDocumentResult) => Promise<void>;
  onAddMediaAssetToProject: (updatedProject: Project, addedMessage: string) => void;
}

export function ImportFilesModal({
  isOpen,
  language,
  activeProject,
  onClose,
  onDocumentToAi,
  onCreateProjectFromDocument,
  onAddMediaAssetToProject,
}: ImportFilesModalProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<ImportedDocumentResult | null>(null);
  const [mediaMessage, setMediaMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setDocResult(null);
    setMediaMessage(null);
    setBusy(true);

    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.zip') || lower.endsWith('.scorm')) {
        if (activeProject) {
          const res = await importScormPackageToProject(activeProject.id, file);
          onAddMediaAssetToProject(
            res.project,
            language === 'ar'
              ? `تم استيراد حزمة SCORM "${res.scormPackage.title}" والتحقق من سلامتها.`
              : `Imported and verified SCORM package "${res.scormPackage.title}".`
          );
          setDocResult(res.imported);
        } else {
          const parsed = await importDocumentFile(file);
          setDocResult(parsed);
        }
      } else if (
        lower.endsWith('.pdf') ||
        lower.endsWith('.docx') ||
        lower.endsWith('.pptx') ||
        lower.endsWith('.xlsx') ||
        lower.endsWith('.txt') ||
        lower.endsWith('.srt') ||
        lower.endsWith('.vtt')
      ) {
        const parsed = await importDocumentFile(file);
        setDocResult(parsed);
      } else if (
        file.type.startsWith('image/') ||
        /\.(png|jpg|jpeg|webp|gif)$/i.test(lower)
      ) {
        if (!activeProject) {
          throw new Error('يرجى فتح مشروع أولًا لإرفاق الصور داخله.');
        }
        const res = await uploadProjectMedia(activeProject.id, file, 'image');
        // Also add image element to first scene if desired? Just store in project media library & show confirmation
        const targetScene: Scene | undefined = res.project.scenes[0];
        if (targetScene) {
          const newEl = createDefaultElement('image', targetScene.durationSec, {
            assetId: res.asset.id,
            assetFileName: res.asset.fileName,
          });
          newEl.label = res.asset.originalName;
          const updatedScenes = res.project.scenes.map((s, idx) =>
            idx === 0 ? { ...s, elements: [...(s.elements ?? []), newEl] } : s
          );
          onAddMediaAssetToProject(
            { ...res.project, scenes: updatedScenes },
            `تم استيراد الصورة "${res.asset.originalName}" وإضافتها إلى المشهد الأول.`
          );
        } else {
          onAddMediaAssetToProject(
            res.project,
            `تم حفظ الصورة "${res.asset.originalName}" داخل مجلد وسائط المشروع.`
          );
        }
        setMediaMessage(`تم حفظ الصورة "${res.asset.originalName}" في المشروع.`);
      } else if (
        file.type.startsWith('audio/') ||
        /\.(mp3|wav|ogg|webm|m4a)$/i.test(lower)
      ) {
        if (!activeProject) {
          throw new Error('يرجى فتح مشروع أولًا لإرفاق ملفات الصوت.');
        }
        const res = await uploadProjectMedia(activeProject.id, file, 'audio');
        onAddMediaAssetToProject(
          res.project,
          `تم حفظ ملف الصوت "${res.asset.originalName}" في مكتبة المشروع.`
        );
        setMediaMessage(`تم استيراد الملف الصوتي "${res.asset.originalName}".`);
      } else if (
        file.type.startsWith('video/') ||
        /\.(mp4|webm)$/i.test(lower)
      ) {
        if (!activeProject) {
          throw new Error('يرجى فتح مشروع أولًا لإرفاق ملفات الفيديو.');
        }
        const res = await uploadProjectMedia(activeProject.id, file, 'video');
        onAddMediaAssetToProject(
          res.project,
          `تم حفظ ملف الفيديو "${res.asset.originalName}" في مجلد وسائط المشروع.`
        );
        setMediaMessage(`تم استيراد الفيديو "${res.asset.originalName}".`);
      } else {
        throw new Error(
          language === 'ar' ? 'صيغة الملف غير مدعومة. الصيغ المدعومة: PDF, DOCX, PPTX, XLSX, SCORM (.zip/.scorm), SRT, VTT, TXT, والصور والصوت والفيديو.' : 'Unsupported file format. Supported: PDF, DOCX, PPTX, XLSX, SCORM (.zip/.scorm), SRT, VTT, TXT, images, audio, and video.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر استيراد الملف.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleConvertDirect = async () => {
    if (!docResult) return;
    setBusy(true);
    try {
      await onCreateProjectFromDocument(docResult);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إنشاء المشروع من المستند.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileUp className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <h2
              id="import-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {language === 'ar'
                ? 'استيراد المستندات والوسائط'
                : 'Import Documents & Media'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            يدعم الاستيراد الحقيقي استخراج النصوص من ملفات <strong>PDF</strong> و
            <strong>Word (.docx)</strong> و<strong>PowerPoint (.pptx)</strong> وملفات الترجمة{' '}
            <strong>SRT/VTT</strong>، بالإضافة إلى الصور وملفات الصوت والفيديو عند فتح مشروع.
            (ملاحظة: ملفات PDF الممسوحة ضوئيًا كصور دون طبقة نصية تحتاج إلى OCR خارجي لعدم توفره
            محليًا).
          </p>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-blue-500">
            {busy ? (
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" aria-hidden="true" />
            ) : (
              <FileText className="h-8 w-8 text-slate-400" aria-hidden="true" />
            )}
            <span className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
              {busy ? 'جارٍ معالجة الملف...' : 'اختر ملفًا للاستيراد من جهازك'}
            </span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PDF, DOCX, PPTX, SRT, VTT, TXT, PNG/JPG, MP3/WAV, MP4
            </span>
            <input
              type="file"
              onChange={handleFileChange}
              disabled={busy}
              accept=".pdf,.docx,.pptx,.txt,.srt,.vtt,image/*,audio/*,video/*"
              className="sr-only"
            />
          </label>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {errorMsg}
            </p>
          )}

          {mediaMessage && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              {mediaMessage}
            </p>
          )}

          {docResult && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {docResult.fileName}
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {docResult.sections.length} قسم / شريحة
                </span>
              </div>

              {docResult.warning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{docResult.warning}</span>
                </div>
              )}

              {docResult.extractedText && (
                <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  {docResult.extractedText.slice(0, 2000)}
                </pre>
              )}

              {docResult.extractedText && (
                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDocumentToAi(docResult);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>تنظيم النص بالذكاء الاصطناعي</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConvertDirect}
                    disabled={busy}
                    className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    تحويل مباشر إلى مشروع ومشاهد
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function convertImportedDocumentToScenes(doc: ImportedDocumentResult): Scene[] {
  const sections =
    doc.sections.length > 0
      ? doc.sections.slice(0, 12)
      : [{ title: doc.fileName, text: doc.extractedText }];
  return sections.map((sec, idx) => ({
    ...createDefaultScene(idx),
    title: sec.title.slice(0, 120),
    narrationText: sec.text.slice(0, 1500),
    durationSec: Math.max(6, Math.min(20, Math.ceil(sec.text.split(/\s+/).length / 3))),
  }));
}
