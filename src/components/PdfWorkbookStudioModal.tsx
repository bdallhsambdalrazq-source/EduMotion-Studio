import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  Highlighter,
  ImagePlus,
  Layers,
  Loader2,
  PenLine,
  RotateCw,
  ScanText,
  Search,
  Sparkles,
  Square,
  Table,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppLanguage,
  Project,
  QuizItem,
  Scene,
  WorkbookAnnotation,
  WorkbookAnnotationKind,
  WorkbookDocument,
  WorkbookPageData,
} from '../types/studio';
import {
  getProjectMediaUrl,
  importDocumentFile,
  extractLocalOcrFromImage,
  ocrExtractImage,
  uploadProjectMedia,
  workbookTutorApi,
} from '../services/api';
import { buildStructuredLessonFromWorkbook, generateQuestionsFromWorkbookPages } from '../utils/documentIntelligence';
import {
  addBlankWorkbookPage,
  addWorkbookAnnotation,
  createImageWorkbookDocument,
  createWorkbookFromTemplate,
  normalizeArabicTashkeel,
  type WorkbookTemplateId,
  createWorkbookFromImport,
  deleteWorkbookAnnotation,
  deleteWorkbookPage,
  duplicateWorkbookPage,
  renderPdfPageToDataUrl,
  renderRedesignedWorkbookPagesToJpegs,
  reorderWorkbookPages,
  rotateWorkbookPage,
  searchWorkbookPages,
  undoLastWorkbookAnnotation,
  updateWorkbookPageText,
  detectLessonUnits,
} from '../utils/workbookStudio';
import {
  createDefaultScene,
  generateId,
  makeSafeExportFilename,
} from '../utils/studioLogic';
import { generatePdfFromJpegPages } from '../utils/multiFormatExporter';
import type { WorkbookTutorResponse } from '../../server/ai';

interface PdfWorkbookStudioModalProps {
  isOpen: boolean;
  language: AppLanguage;
  project: Project | null;
  onClose: () => void;
  onSaveProject?: (updated: Project) => Promise<Project> | void;
  onCreateProjectFromScenes?: (input: {
    title: string;
    description: string;
    scenes: Scene[];
    workbooks?: WorkbookDocument[];
  }) => Promise<void>;
  onInsertScenesToActiveProject?: (scenes: Scene[]) => void;
}

type ToolKind = WorkbookAnnotationKind | 'select';
type ViewTab = 'visual' | 'split' | 'snapshot';

export function PdfWorkbookStudioModal({
  isOpen,
  language,
  project,
  onClose,
  onSaveProject,
  onCreateProjectFromScenes,
  onInsertScenesToActiveProject,
}: PdfWorkbookStudioModalProps) {
  const isAr = language === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const annotationImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const annotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfBytesCacheRef = useRef<Map<string, Uint8Array>>(new Map());
  const imageDataCacheRef = useRef<Map<string, string>>(new Map());

  const [localWorkbooks, setLocalWorkbooks] = useState<WorkbookDocument[]>([]);
  const [activeWbId, setActiveWbId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [selectedPageIds, setSelectedPageIds] = useState<Set<string>>(new Set());

  const [viewMode, setViewMode] = useState<ViewTab>('split');
  const [zoom, setZoom] = useState<number>(1);
  const [tool, setTool] = useState<ToolKind>('pen');
  const [strokeColor, setStrokeColor] = useState<string>('#2563EB');
  const [noteInput, setNoteInput] = useState<string>('');
  const [pendingImage, setPendingImage] = useState<{ file: File; dataUrl: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [renderedPageUrl, setRenderedPageUrl] = useState<string | null>(null);
  const [renderedDims, setRenderedDims] = useState<{ w: number; h: number }>({
    w: 794,
    h: 1123,
  });
  const [pageRendering, setPageRendering] = useState(false);

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [ocrBusy, setOcrBusy] = useState(false);
  const [docIntelOpen, setDocIntelOpen] = useState(false);
  const [tutorBusy, setTutorBusy] = useState(false);
  const [studentAttempt, setStudentAttempt] = useState('');
  const [tutorResponse, setTutorResponse] = useState<WorkbookTutorResponse | null>(null);

  // Drawing transient state
  const drawingRef = useRef<{
    active: boolean;
    points: Array<{ x: number; y: number }>;
    startX: number;
    startY: number;
  }>({ active: false, points: [], startX: 0, startY: 0 });

  const workbooks = useMemo(
    () => (project ? project.workbooks ?? localWorkbooks : localWorkbooks),
    [project, localWorkbooks]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setTutorResponse(null);
    const list = project?.workbooks ?? localWorkbooks;
    if (project?.workbooks) {
      setLocalWorkbooks(project.workbooks);
    }
    if (list.length > 0) {
      const targetWb = list.find((w) => w.id === activeWbId) ?? list[0];
      setActiveWbId(targetWb.id);
      const targetPg = targetWb.pages.find((p) => p.id === activePageId) ?? targetWb.pages[0];
      setActivePageId(targetPg?.id ?? null);
    } else {
      setActiveWbId(null);
      setActivePageId(null);
    }
  }, [isOpen, project?.id]);

  const activeWorkbook = useMemo(
    () => workbooks.find((w) => w.id === activeWbId) ?? workbooks[0] ?? null,
    [workbooks, activeWbId]
  );

  const activePage: WorkbookPageData | null = useMemo(() => {
    if (!activeWorkbook) return null;
    return activeWorkbook.pages.find((p) => p.id === activePageId) ?? activeWorkbook.pages[0] ?? null;
  }, [activeWorkbook, activePageId]);

  const searchHits = useMemo(() => {
    if (!activeWorkbook || !searchQuery.trim()) return [];
    return searchWorkbookPages(activeWorkbook, searchQuery);
  }, [activeWorkbook, searchQuery]);

  const persistWorkbooks = useCallback(
    async (nextWorkbooks: WorkbookDocument[], baseProject: Project | null = project) => {
      setLocalWorkbooks(nextWorkbooks);
      if (baseProject && onSaveProject) {
        await onSaveProject({ ...baseProject, workbooks: nextWorkbooks });
      }
    },
    [project, onSaveProject]
  );

  const updateActiveWorkbook = useCallback(
    async (updater: (wb: WorkbookDocument) => WorkbookDocument) => {
      if (!activeWorkbook) return;
      const updatedWb = updater(activeWorkbook);
      const next = workbooks.map((w) => (w.id === updatedWb.id ? updatedWb : w));
      await persistWorkbooks(next);
    },
    [activeWorkbook, workbooks, persistWorkbooks]
  );

  // Render visual preview for PDF or uploaded scanned image page
  useEffect(() => {
    if (!isOpen || !activeWorkbook || !activePage) {
      setRenderedPageUrl(null);
      return;
    }

    let cancelled = false;
    const loadVisual = async () => {
      if (activeWorkbook.sourceFileType === 'image') {
        const localData = imageDataCacheRef.current.get(activeWorkbook.id);
        if (localData) {
          setRenderedPageUrl(localData);
          return;
        }
        if (project && activePage.mediaFileName) {
          setRenderedPageUrl(getProjectMediaUrl(project.id, activePage.mediaFileName));
          return;
        }
      }

      if (activeWorkbook.sourceFileType === 'pdf') {
        setPageRendering(true);
        try {
          let bytes = pdfBytesCacheRef.current.get(activeWorkbook.id);
          if (!bytes && project && activeWorkbook.mediaFileName) {
            const res = await fetch(getProjectMediaUrl(project.id, activeWorkbook.mediaFileName));
            if (res.ok) {
              bytes = new Uint8Array(await res.arrayBuffer());
              pdfBytesCacheRef.current.set(activeWorkbook.id, bytes);
            }
          }
          if (bytes) {
            const rendered = await renderPdfPageToDataUrl(bytes, activePage.pageNumber, 1.5);
            if (!cancelled && rendered) {
              setRenderedPageUrl(rendered.dataUrl);
              setRenderedDims({ w: rendered.width, h: rendered.height });
              setPageRendering(false);
              return;
            }
          }
        } catch {
          // fallback below
        }
        if (!cancelled) {
          setRenderedPageUrl(null);
          setPageRendering(false);
        }
        return;
      }

      setRenderedPageUrl(null);
    };

    loadVisual();
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeWorkbook?.id, activeWorkbook?.sourceFileType, activeWorkbook?.mediaFileName, activePage?.id, activePage?.pageNumber, project]);

  // Draw annotations overlay canvas whenever activePage.annotations changes
  const redrawOverlayCanvas = useCallback(
    (previewAnn?: Partial<WorkbookAnnotation>) => {
      const canvas = annotCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const list: Array<Partial<WorkbookAnnotation>> = [
        ...(activePage?.annotations ?? []),
        ...(previewAnn ? [previewAnn] : []),
      ];

      for (const ann of list) {
        const color = ann.color || '#2563EB';
        const lw = ann.strokeWidth || 3;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = ann.kind === 'highlight' ? 0.35 : ann.opacity ?? 1;

        if ((ann.kind === 'pen' || ann.kind === 'highlight') && ann.points && ann.points.length > 0) {
          ctx.lineWidth = ann.kind === 'highlight' ? 18 : lw;
          ctx.beginPath();
          ann.points.forEach((pt, idx) => {
            const px = pt.x * canvas.width;
            const py = pt.y * canvas.height;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        } else if (ann.kind === 'rect' || ann.kind === 'redact_mask') {
          const rx = (ann.x ?? 0.1) * canvas.width;
          const ry = (ann.y ?? 0.1) * canvas.height;
          const rw = (ann.width ?? 0.2) * canvas.width;
          const rh = (ann.height ?? 0.1) * canvas.height;
          if (ann.kind === 'redact_mask') {
            ctx.globalAlpha = 0.96;
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(rx, ry, rw, rh);
          } else {
            ctx.strokeRect(rx, ry, rw, rh);
          }
        } else if (ann.kind === 'table' && ann.text) {
          const rows = ann.text.split(/\r?\n/).map((row) => row.split('|').map((cell) => cell.trim())).filter((row) => row.length);
          const cols = Math.max(1, ...rows.map((row) => row.length));
          const tx = (ann.x ?? 0.08) * canvas.width;
          const ty = (ann.y ?? 0.55) * canvas.height;
          const tw = (ann.width ?? 0.84) * canvas.width;
          const th = (ann.height ?? 0.24) * canvas.height;
          const cellW = tw / cols;
          const cellH = th / Math.max(1, rows.length);
          ctx.font = '600 14px Cairo, Segoe UI, sans-serif';
          rows.slice(0, 8).forEach((row, r) => {
            for (let c = 0; c < cols; c += 1) {
              const x = tx + c * cellW;
              const y = ty + r * cellH;
              ctx.fillStyle = r === 0 ? '#DBEAFE' : r % 2 ? '#F8FAFC' : '#FFFFFF';
              ctx.fillRect(x, y, cellW, cellH);
              ctx.strokeStyle = color;
              ctx.lineWidth = 1;
              ctx.strokeRect(x, y, cellW, cellH);
              ctx.fillStyle = '#0F172A';
              ctx.textAlign = 'center';
              ctx.fillText(row[c] ?? '', x + cellW / 2, y + cellH * 0.65, Math.max(10, cellW - 8));
            }
          });
          ctx.textAlign = 'start';
        } else if (ann.kind === 'image') {
          const image = ann.id ? annotationImagesRef.current.get(ann.id) : undefined;
          if (image?.complete && image.naturalWidth > 0) {
            const x = (ann.x ?? 0.1) * canvas.width;
            const y = (ann.y ?? 0.1) * canvas.height;
            const w = (ann.width ?? 0.35) * canvas.width;
            const h = (ann.height ?? 0.25) * canvas.height;
            ctx.drawImage(image, x, y, w, h);
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, w, h);
          }
        } else if (ann.kind === 'circle') {
          const cx = ((ann.x ?? 0.1) + (ann.width ?? 0.15) / 2) * canvas.width;
          const cy = ((ann.y ?? 0.1) + (ann.height ?? 0.15) / 2) * canvas.height;
          const rad = Math.max(8, (Math.abs(ann.width ?? 0.15) / 2) * canvas.width);
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
        } else if (ann.kind === 'arrow' && ann.points && ann.points.length >= 2) {
          const p0 = ann.points[0];
          const p1 = ann.points[ann.points.length - 1];
          const x1 = p0.x * canvas.width;
          const y1 = p0.y * canvas.height;
          const x2 = p1.x * canvas.width;
          const y2 = p1.y * canvas.height;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          const ang = Math.atan2(y2 - y1, x2 - x1);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - 14 * Math.cos(ang - 0.45), y2 - 14 * Math.sin(ang - 0.45));
          ctx.lineTo(x2 - 14 * Math.cos(ang + 0.45), y2 - 14 * Math.sin(ang + 0.45));
          ctx.closePath();
          ctx.fill();
        } else if ((ann.kind === 'text' || ann.kind === 'equation') && ann.text) {
          const tx = (ann.x ?? 0.1) * canvas.width;
          const ty = (ann.y ?? 0.1) * canvas.height;
          ctx.font =
            ann.kind === 'equation'
              ? '700 20px monospace'
              : '700 18px Cairo, Segoe UI, sans-serif';
          const pad = 8;
          const tw = ctx.measureText(ann.text).width + pad * 2;
          ctx.fillStyle = ann.kind === 'equation' ? 'rgba(6,78,59,0.92)' : 'rgba(255,255,255,0.92)';
          ctx.fillRect(tx - pad, ty - 20, tw, 28);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tx - pad, ty - 20, tw, 28);
          ctx.fillStyle = ann.kind === 'equation' ? '#FEF08A' : color;
          ctx.fillText(ann.text, tx, ty);
        }
        ctx.restore();
      }
    },
    [activePage?.annotations]
  );

  useEffect(() => {
    redrawOverlayCanvas();
  }, [redrawOverlayCanvas, renderedDims.w, renderedDims.h, renderedPageUrl, viewMode]);

  useEffect(() => {
    if (!isOpen) {
      setPendingImage(null);
      setTool('select');
    }
  }, [isOpen]);

  useEffect(() => {
    let cancelled = false;
    const imageAnnotations = (activePage?.annotations ?? []).filter((ann) => ann.kind === 'image');
    for (const ann of imageAnnotations) {
      const src = ann.imageDataUrl || (project && ann.mediaFileName ? getProjectMediaUrl(project.id, ann.mediaFileName) : '');
      if (!src || annotationImagesRef.current.has(ann.id)) continue;
      const image = new Image();
      image.onload = () => {
        if (!cancelled) {
          annotationImagesRef.current.set(ann.id, image);
          redrawOverlayCanvas();
        }
      };
      image.src = src;
    }
    return () => { cancelled = true; };
  }, [activePage?.annotations, project?.id, redrawOverlayCanvas]);

  if (!isOpen) return null;

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setStatusMsg(null);
    setBusyMsg(isAr ? `جارٍ استيراد وتجهيز ${file.name}...` : `Importing ${file.name}...`);
    let projectForSave = project;

    try {
      const lower = file.name.toLowerCase();
      if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('تعذّر قراءة الصورة.'));
          reader.readAsDataURL(file);
        });
        let mediaFileName = file.name;
        if (project) {
          const uploaded = await uploadProjectMedia(project.id, file, 'image');
          mediaFileName = uploaded.asset.fileName;
          projectForSave = uploaded.project;
        }
        const doc = createImageWorkbookDocument({
          title: file.name.replace(/\.[^.]+$/, ''),
          sourceFileName: file.name,
          mediaFileName,
        });
        imageDataCacheRef.current.set(doc.id, dataUrl);
        const nextList = [...workbooks, doc];
        await persistWorkbooks(nextList, projectForSave);
        setActiveWbId(doc.id);
        setActivePageId(doc.pages[0]?.id ?? null);
        setStatusMsg(
          isAr
            ? 'تم استيراد صفحة الصورة إلى المذكرة. يمكنك استخدام OCR لاستخراج النص أو الرسم عليها.'
            : 'Image page added to workbook. Use OCR or annotation tools.'
        );
      } else {
        const parsed = await importDocumentFile(file);
        let mediaFileName: string | undefined;
        let rawBytes: Uint8Array | undefined;
        if (parsed.fileType === 'pdf' || parsed.fileType === 'scorm') {
          rawBytes = new Uint8Array(await file.arrayBuffer());
          if (project) {
            const uploaded = await uploadProjectMedia(project.id, file, 'document').catch(() => null);
            mediaFileName = uploaded?.asset.fileName;
            if (uploaded?.project) projectForSave = uploaded.project;
          }
        }
        const doc = createWorkbookFromImport({
          imported: parsed,
          mediaFileName,
        });
        if (rawBytes) {
          pdfBytesCacheRef.current.set(doc.id, rawBytes);
        }
        const nextList = [...workbooks, doc];
        await persistWorkbooks(nextList, projectForSave);
        setActiveWbId(doc.id);
        setActivePageId(doc.pages[0]?.id ?? null);
        setStatusMsg(
          parsed.warning
            ? parsed.warning
            : isAr
            ? `تم استيراد "${doc.title}" (${doc.pages.length} صفحة).`
            : `Imported "${doc.title}" (${doc.pages.length} pages).`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import file');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleAddAnnotationImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg(isAr ? 'اختر ملف صورة صالحًا.' : 'Choose a valid image file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg(isAr ? 'حجم الصورة يجب ألا يتجاوز 15 ميجابايت.' : 'Image size must not exceed 15 MB.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('تعذرت قراءة الصورة.'));
        reader.readAsDataURL(file);
      });
      setPendingImage({ file, dataUrl });
      setTool('image');
      setStatusMsg(isAr ? 'انقر داخل الصفحة لتحديد موضع الصورة.' : 'Click inside the page to place the image.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image read failed');
    }
  };

  const getCanvasNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = annotCanvasRef.current;
    if (!canvas) return { x: 0.1, y: 0.1 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handleCanvasPointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePage) return;
    const pt = getCanvasNormalizedCoords(e);
    if (tool === 'image') {
      if (!pendingImage || !activeWorkbook) return;
      setBusyMsg(isAr ? 'جارٍ إدراج الصورة...' : 'Placing image...');
      setErrorMsg(null);
      let projectForSave = project;
      try {
        let mediaFileName: string | undefined;
        let imageDataUrl: string | undefined = pendingImage.dataUrl;
        if (project) {
          const uploaded = await uploadProjectMedia(project.id, pendingImage.file, 'image');
          mediaFileName = uploaded.asset.fileName;
          projectForSave = uploaded.project;
          imageDataUrl = undefined;
        }
        const next = addWorkbookAnnotation(activeWorkbook, activePage.id, {
          kind: 'image', color: strokeColor, x: Math.min(pt.x, 0.62), y: Math.min(pt.y, 0.72),
          width: 0.38, height: 0.28, mediaFileName, imageDataUrl,
        });
        await persistWorkbooks(workbooks.map((wb) => wb.id === next.id ? next : wb), projectForSave);
        if (imageDataUrl) {
          const annotationId = next.pages.find((page) => page.id === activePage.id)?.annotations.slice(-1)[0]?.id;
          const image = new Image();
          image.onload = () => { if (annotationId) annotationImagesRef.current.set(annotationId, image); redrawOverlayCanvas(); };
          image.src = imageDataUrl;
        }
        setPendingImage(null);
        setTool('select');
        setStatusMsg(isAr ? 'تم إدراج الصورة في موضع النقر.' : 'Image placed at the clicked position.');
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : 'Image placement failed');
      } finally {
        setBusyMsg(null);
      }
      return;
    }
    if (tool === 'select') return;

    if (tool === 'text' || tool === 'equation' || tool === 'table') {
      const label =
        noteInput.trim() ||
        (tool === 'equation' ? 'E = m·c²' : isAr ? 'ملاحظة مهمة' : 'Key Note');
      updateActiveWorkbook((wb) =>
        addWorkbookAnnotation(wb, activePage.id, {
          kind: tool,
          color: tool === 'equation' ? '#047857' : strokeColor,
          x: tool === 'table' ? Math.min(pt.x, 0.18) : pt.x,
          y: tool === 'table' ? Math.min(pt.y, 0.78) : pt.y,
          width: tool === 'table' ? 0.82 : undefined,
          height: tool === 'table' ? 0.22 : undefined,
          text: tool === 'table' ? (noteInput.trim() || (isAr ? 'العنصر | القيمة\nالأول | اكتب هنا' : 'Item | Value\nFirst | Edit here')) : label,
        })
      );
      return;
    }

    drawingRef.current = {
      active: true,
      points: [pt],
      startX: pt.x,
      startY: pt.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active || tool === 'select') return;
    const pt = getCanvasNormalizedCoords(e);
    drawingRef.current.points.push(pt);

    if (tool === 'pen' || tool === 'highlight') {
      redrawOverlayCanvas({
        kind: tool,
        color: strokeColor,
        points: drawingRef.current.points,
      });
    } else if (tool === 'arrow') {
      redrawOverlayCanvas({
        kind: 'arrow',
        color: strokeColor,
        points: [
          { x: drawingRef.current.startX, y: drawingRef.current.startY },
          pt,
        ],
      });
    } else if (tool === 'rect' || tool === 'circle' || tool === 'redact_mask') {
      redrawOverlayCanvas({
        kind: tool,
        color: strokeColor,
        x: Math.min(drawingRef.current.startX, pt.x),
        y: Math.min(drawingRef.current.startY, pt.y),
        width: Math.abs(pt.x - drawingRef.current.startX),
        height: Math.abs(pt.y - drawingRef.current.startY),
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active || !activePage) return;
    const pt = getCanvasNormalizedCoords(e);
    const { startX, startY, points } = drawingRef.current;
    drawingRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (tool === 'pen' || tool === 'highlight') {
      updateActiveWorkbook((wb) =>
        addWorkbookAnnotation(wb, activePage.id, {
          kind: tool,
          color: strokeColor,
          strokeWidth: 3,
          points: points.length > 1 ? points : [pt, { x: pt.x + 0.01, y: pt.y + 0.01 }],
        })
      );
    } else if (tool === 'arrow') {
      updateActiveWorkbook((wb) =>
        addWorkbookAnnotation(wb, activePage.id, {
          kind: 'arrow',
          color: strokeColor,
          strokeWidth: 3,
          points: [{ x: startX, y: startY }, pt],
        })
      );
    } else if (tool === 'rect' || tool === 'circle' || tool === 'redact_mask') {
      updateActiveWorkbook((wb) =>
        addWorkbookAnnotation(wb, activePage.id, {
          kind: tool,
          color: strokeColor,
          strokeWidth: 3,
          x: Math.min(startX, pt.x),
          y: Math.min(startY, pt.y),
          width: Math.max(0.03, Math.abs(pt.x - startX)),
          height: Math.max(0.03, Math.abs(pt.y - startY)),
        })
      );
    }
  };

  const handleRunOcrOnActivePage = async () => {
    if (!activeWorkbook || !activePage) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setOcrBusy(true);
    try {
      let base64Payload = '';
      if (renderedPageUrl && renderedPageUrl.startsWith('data:image')) {
        base64Payload = renderedPageUrl.split(',')[1] || '';
      } else if (renderedPageUrl) {
        const res = await fetch(renderedPageUrl);
        const blob = await res.blob();
        base64Payload = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',')[1] || '');
          r.readAsDataURL(blob);
        });
      }

      if (!base64Payload) {
        throw new Error(
          isAr
            ? 'لا توجد صورة مرئية لهذه الصفحة لتطبيق OCR عليها. ارفع صورة صفحة أو ملف PDF.'
            : 'No visual page bitmap available for OCR. Upload a page image or PDF first.'
        );
      }

      let result;
      let ocrUsedLocal = false;
      try {
        result = await ocrExtractImage({
          imageBase64: base64Payload,
          mimeType: 'image/jpeg',
          language,
        });
      } catch {
        result = await extractLocalOcrFromImage({
          imageBase64: base64Payload,
          language,
        });
        ocrUsedLocal = true;
      }

      await updateActiveWorkbook((wb) => ({
        ...wb,
        updatedAt: new Date().toISOString(),
        pages: wb.pages.map((p) =>
          p.id === activePage.id
            ? {
                ...p,
                ocr: {
                  ...result,
                  source: ocrUsedLocal ? 'local-tesseract' : 'ai',
                  reviewedByUser: false,
                },
                editedText: p.editedText.trim() ? p.editedText : result.extractedText,
                contentOrigin: p.originalText ? 'edited' : 'rebuilt',
              }
            : p
        ),
      }));
      setStatusMsg(
        ocrUsedLocal
          ? isAr
            ? 'تم استخراج النص عبر محرك Tesseract المحلي (بدون إنترنت) — يرجى المراجعة.'
            : 'OCR extracted via local offline Tesseract — please review.'
          : isAr
          ? 'تم استخراج النص والمعادلات عبر OCR الذكي — يرجى مراجعة النص واعتماده.'
          : 'OCR extracted text & equations — please review and verify.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR extraction failed');
    } finally {
      setOcrBusy(false);
    }
  };

  const handleTutorAction = async (
    action: 'explain' | 'summarize' | 'solve_steps' | 'generate_questions' | 'compare_attempt'
  ) => {
    if (!activePage) return;
    const excerpt = (activePage.editedText || activePage.ocr?.extractedText || activePage.originalText).trim();
    if (!excerpt) {
      setErrorMsg(
        isAr
          ? 'لا يوجد نص كافٍ في هذه الصفحة. اكتب نصًا أو شغّل OCR أولًا.'
          : 'Page has no text yet. Edit text or run OCR first.'
      );
      return;
    }
    setErrorMsg(null);
    setTutorBusy(true);
    try {
      const res = await workbookTutorApi({
        action,
        pageNumber: activePage.pageNumber,
        sourceExcerpt: excerpt,
        userAttempt: action === 'compare_attempt' ? studentAttempt : undefined,
        language,
      });
      setTutorResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI Tutor failed');
    } finally {
      setTutorBusy(false);
    }
  };

  const handleAddTutorQuestionsToQuiz = async () => {
    if (!tutorResponse?.generatedQuestions?.length || !project || !onSaveProject) return;
    const added: QuizItem[] = tutorResponse.generatedQuestions.map((gq) => ({
      id: generateId('quiz'),
      type: 'mcq',
      question: gq.question,
      options: gq.options,
      correctAnswer: gq.correctAnswer,
      explanation: gq.explanation,
      sourcePageRef: activePage?.pageNumber,
      points: 1,
    }));
    await onSaveProject({
      ...project,
      quizzes: [...(project.quizzes ?? []), ...added],
      questionBank: [...(project.questionBank ?? []), ...added],
    });
    setStatusMsg(
      isAr
        ? `تمت إضافة ${added.length} أسئلة إلى اختبارات المشروع وبنك الأسئلة.`
        : `Added ${added.length} questions to project quiz & bank.`
    );
  };

  const handleExportRedesignedPdf = async () => {
    if (!activeWorkbook) return;
    setBusyMsg(isAr ? 'جارٍ تصميم صفحات المذكرة للطباعة وتوليد PDF...' : 'Rendering printable PDF...');
    setErrorMsg(null);
    try {
      const pageJpegs = await renderRedesignedWorkbookPagesToJpegs({
        doc: activeWorkbook,
        lang: language,
        channelLogo: project?.channelLogo ?? null,
        resolveImageDataUrl: async (fileName) => {
          if (!project) return null;
          const response = await fetch(getProjectMediaUrl(project.id, fileName));
          if (!response.ok) return null;
          const blob = await response.blob();
          return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Unable to read workbook image'));
            reader.readAsDataURL(blob);
          });
        },
      });
      const pdfBytes = generatePdfFromJpegPages(pageJpegs);
      const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = makeSafeExportFilename(`${activeWorkbook.title}-workbook`, 'pdf');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg(
        isAr ? 'تم تصدير المذكرة التعليمية المنسقة بصيغة PDF بنجاح.' : 'Exported redesigned workbook PDF.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export workbook PDF');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleConvertSelectedPagesToScenes = async () => {
    if (!activeWorkbook) return;
    const chosen =
      selectedPageIds.size > 0
        ? activeWorkbook.pages.filter((p) => selectedPageIds.has(p.id))
        : activePage
        ? [activePage]
        : activeWorkbook.pages.slice(0, 6);

    const newScenes: Scene[] = chosen.map((pg, idx) => {
      const txt = (pg.editedText || pg.ocr?.extractedText || pg.originalText || '').trim();
      return {
        ...createDefaultScene(idx),
        title: pg.title || `${activeWorkbook.title} - ${isAr ? 'صفحة' : 'Page'} ${pg.pageNumber}`,
        narrationText: txt.slice(0, 1400),
        durationSec: Math.max(6, Math.min(20, Math.ceil(txt.split(/\s+/).length / 3))),
      };
    });

    if (project && onInsertScenesToActiveProject) {
      onInsertScenesToActiveProject(newScenes);
      setStatusMsg(
        isAr
          ? `تم تحويل ${newScenes.length} صفحة وإضافتها لمشاهد المشروع الحالي.`
          : `Added ${newScenes.length} pages as scenes in the current project.`
      );
    } else if (onCreateProjectFromScenes) {
      await onCreateProjectFromScenes({
        title: activeWorkbook.title,
        description: isAr
          ? `مشروع محوّل من مذكرة: ${activeWorkbook.sourceFileName}`
          : `Converted from workbook: ${activeWorkbook.sourceFileName}`,
        scenes: newScenes,
        workbooks: workbooks,
      });
      onClose();
    }
  };

  const activeIdx = activeWorkbook && activePage
    ? activeWorkbook.pages.findIndex((p) => p.id === activePage.id)
    : -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-studio-title"
    >
      <div className="flex h-[94vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h2
                id="pdf-studio-title"
                className="text-base font-extrabold text-slate-900 dark:text-slate-100"
              >
                {isAr
                  ? 'استوديو PDF والمذكرات التعليمية والـ OCR'
                  : 'PDF, Workbooks & OCR Studio'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'استيراد المذكرات، التعديل غير الإتلافي، التظليل، استخراج النصوص OCR، والتصدير للطباعة أو المشاهد.'
                  : 'Import PDF/DOCX/XLSX/Images, annotate non-destructively, run OCR, and export redesigned PDF or scenes.'}
              </p>
            </div>
          </div>

          <input ref={imageInputRef} type="file" accept="image/*" onChange={handleAddAnnotationImage} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.pptx,.xlsx,.scorm,.zip,.txt,.srt,.vtt,image/*"
            onChange={handleUploadFile}
            className="hidden"
            data-testid="workbook-upload-input"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isAr ? 'رفع PDF / مستند / SCORM / صورة' : 'Upload PDF / Doc / SCORM / Image'}</span>
            </button>

            {activeWorkbook && (
              <>
                <button
                  type="button"
                  onClick={handleExportRedesignedPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تصدير PDF منسّق للطباعة' : 'Export Printable PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConvertSelectedPagesToScenes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>
                    {isAr
                      ? project
                        ? 'إدراج المحدد كمشاهد'
                        : 'إنشاء مشروع من الصفحات'
                      : project
                      ? 'Add Selected as Scenes'
                      : 'Create Project'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Workbook selector bar + messages */}
        {(workbooks.length > 0 || busyMsg || errorMsg || statusMsg) && (
          <div className="space-y-1.5 border-b border-slate-100 bg-slate-50 px-5 py-2 dark:border-slate-800 dark:bg-slate-950/50">
            {workbooks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {workbooks.map((wb) => (
                    <button
                      key={wb.id}
                      type="button"
                      onClick={() => {
                        setActiveWbId(wb.id);
                        setActivePageId(wb.pages[0]?.id ?? null);
                        setSelectedPageIds(new Set());
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold cursor-pointer ${
                        activeWorkbook?.id === wb.id
                          ? 'bg-slate-900 text-white dark:bg-blue-600'
                          : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span className="max-w-[180px] truncate">{wb.title}</span>
                      <span className="opacity-70">({wb.pages.length})</span>
                    </button>
                  ))}
                </div>

                {activeWorkbook && (
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={isAr ? 'بحث داخل صفحات المذكرة...' : 'Search across pages...'}
                      className="w-56 rounded-lg border border-slate-300 bg-white py-1 ps-8 pe-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                )}
              </div>
            )}

            {busyMsg && (
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{busyMsg}</span>
              </div>
            )}
            {errorMsg && (
              <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">
                {errorMsg}
              </p>
            )}
            {statusMsg && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {statusMsg}
              </p>
            )}
          </div>
        )}

        {/* Main Studio Body */}
        {!activeWorkbook || !activePage ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <BookOpen className="h-12 w-12 text-blue-600/70" />
            <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'ابدأ باستيراد ملف PDF أو مذكرة أو صورة صفحة' : 'Import a PDF, Document, or Page Image'}
            </h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {isAr
                ? 'يمكنك قراءة المذكرات وتدوير الصفحات وترتيبها، التظليل والرسم والتعليق، استخراج النصوص والمعادلات بالـ OCR، ثم إعادة تصديرها كـ PDF قابل للطباعة أو تحويلها إلى مشاهد شرح.'
                : 'Read documents, rotate/reorder pages, highlight & annotate, run OCR on scans, ask the page-anchored study tutor, and export redesigned PDFs or scenes.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>{isAr ? 'اختيار ملف (PDF / DOCX / PPTX / XLSX / صورة)' : 'Select File (PDF / DOCX / PPTX / XLSX / Image)'}</span>
              </button>
            </div>
            <div className="mt-6 w-full max-w-2xl">
              <div className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'أو أنشئ مذكرة من قالب تعليمي جاهز (مع غلاف وفهرس تلقائي):' : 'Or create from an educational template (with Cover & TOC):'}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'lesson_notes', ar: 'مذكرة درس', en: 'Lesson Notes' },
                    { id: 'exam_sheet', ar: 'ورقة اختبار', en: 'Exam Sheet' },
                    { id: 'science_lab', ar: 'تقرير معمل', en: 'Science Lab' },
                    { id: 'stem_workbook', ar: 'كراسة STEM', en: 'STEM Workbook' },
                  ] as Array<{ id: WorkbookTemplateId; ar: string; en: string }>
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={async () => {
                      const wb = createWorkbookFromTemplate(tpl.id, language);
                      await persistWorkbooks([wb, ...workbooks]);
                      setActiveWbId(wb.id);
                      setActivePageId(wb.pages[0]?.id ?? null);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 hover:border-blue-500 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    {isAr ? tpl.ar : tpl.en}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_360px]">
            {/* Left Rail: Page Thumbnails + Search Hits */}
            <aside className="flex flex-col border-e border-slate-200 bg-slate-50 p-3 overflow-y-auto dark:border-slate-800 dark:bg-slate-950/60">
              {searchQuery.trim() && (
                <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] dark:border-amber-900 dark:bg-amber-950/40">
                  <p className="font-bold text-amber-900 dark:text-amber-300">
                    {isAr
                      ? `نتائج البحث (${searchHits.length})`
                      : `Search Hits (${searchHits.length})`}
                  </p>
                  {searchHits.map((hit) => (
                    <button
                      key={hit.pageId}
                      type="button"
                      onClick={() => setActivePageId(hit.pageId)}
                      className="mt-1 block w-full rounded bg-white p-1.5 text-start hover:bg-amber-100 dark:bg-slate-900 cursor-pointer"
                    >
                      <span className="font-bold text-blue-700">#{hit.pageNumber}:</span>{' '}
                      <span className="text-slate-600 dark:text-slate-300">{hit.snippet}</span>
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                const detected = detectLessonUnits(activeWorkbook.pages);
                if (detected.length === 0) return null;
                return (
                  <label className="mb-2 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {isAr ? 'الدروس والوحدات المكتشفة (اختر لتحديد صفحاتها)' : 'Detected units & lessons (pick to select its pages)'}
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const u = detected[Number(e.target.value)];
                        if (u) {
                          setSelectedPageIds(new Set(u.pageIds));
                          setActivePageId(u.pageIds[0]);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-800"
                    >
                      <option value="" disabled>
                        {isAr ? 'اختر…' : 'Choose…'}
                      </option>
                      {detected.map((u, i) => (
                        <option key={`${u.firstPageNumber}-${i}`} value={i}>
                          {u.kind === 'unit' ? '■ ' : '   • '}
                          {u.title} ({u.firstPageNumber}–{u.lastPageNumber})
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })()}

              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400">
                <span>
                  {isAr ? `الصفحات (${activeWorkbook.pages.length})` : `Pages (${activeWorkbook.pages.length})`}
                </span>
                <button type="button" onClick={async () => {
                  const updated = addBlankWorkbookPage(activeWorkbook, isAr ? undefined : 'New page');
                  await persistWorkbooks(workbooks.map((wb) => wb.id === updated.id ? updated : wb));
                  setActivePageId(updated.pages[updated.pages.length - 1]?.id ?? null);
                }} className="rounded bg-blue-700 px-2 py-1 text-[10px] font-bold text-white cursor-pointer">
                  + {isAr ? 'صفحة' : 'Page'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedPageIds.size === activeWorkbook.pages.length) {
                      setSelectedPageIds(new Set());
                    } else {
                      setSelectedPageIds(new Set(activeWorkbook.pages.map((p) => p.id)));
                    }
                  }}
                  className="text-blue-700 underline dark:text-blue-400 cursor-pointer"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
              </div>

              <div className="space-y-1.5">
                {activeWorkbook.pages.map((pg, idx) => {
                  const isCurr = pg.id === activePage.id;
                  const isChecked = selectedPageIds.has(pg.id);
                  return (
                    <div
                      key={pg.id}
                      className={`rounded-lg border p-2 text-xs transition ${
                        isCurr
                          ? 'border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/40'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const next = new Set(selectedPageIds);
                            if (e.target.checked) next.add(pg.id);
                            else next.delete(pg.id);
                            setSelectedPageIds(next);
                          }}
                          aria-label={`Select page ${pg.pageNumber}`}
                          className="h-3.5 w-3.5 accent-blue-700 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setActivePageId(pg.id)}
                          className="flex-1 truncate text-start font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {pg.pageNumber}. {pg.title || `${isAr ? 'صفحة' : 'Page'} ${pg.pageNumber}`}
                        </button>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                        <span>
                          {pg.annotations.length > 0
                            ? `${pg.annotations.length} ${isAr ? 'تعليق' : 'marks'}`
                            : `${(pg.editedText || '').length} ch`}
                        </span>
                        <div className="flex items-center gap-1">
                          <button type="button" title={isAr ? 'نسخ الصفحة' : 'Duplicate page'} onClick={async () => {
                            const updated = duplicateWorkbookPage(activeWorkbook, pg.id, isAr ? 'نسخة' : 'Copy');
                            const added = updated.pages.find((page) => !activeWorkbook.pages.some((old) => old.id === page.id));
                            await persistWorkbooks(workbooks.map((wb) => wb.id === updated.id ? updated : wb));
                            if (added) setActivePageId(added.id);
                          }} className="rounded p-0.5 text-blue-700 hover:bg-blue-50 dark:text-blue-300 cursor-pointer">
                            <Copy className="h-3 w-3" />
                          </button>
                          <button type="button" title={isAr ? 'حذف الصفحة' : 'Delete page'} onClick={async () => {
                            if (!window.confirm(isAr ? 'هل تريد حذف هذه الصفحة من المذكرة؟' : 'Delete this workbook page?')) return;
                            const updated = deleteWorkbookPage(activeWorkbook, pg.id);
                            await persistWorkbooks(workbooks.map((wb) => wb.id === updated.id ? updated : wb));
                            if (activePage.id === pg.id) setActivePageId(updated.pages[Math.min(idx, updated.pages.length - 1)]?.id ?? null);
                            setSelectedPageIds((current) => { const next = new Set(current); next.delete(pg.id); return next; });
                          }} className="rounded p-0.5 text-red-600 hover:bg-red-50 cursor-pointer">
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateActiveWorkbook((wb) => reorderWorkbookPages(wb, idx, idx - 1))
                            }
                            aria-label="Move page up"
                            className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeWorkbook.pages.length - 1}
                            onClick={() =>
                              updateActiveWorkbook((wb) => reorderWorkbookPages(wb, idx, idx + 1))
                            }
                            aria-label="Move page down"
                            className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Center: Visual Viewer & Non-Destructive Annotation Canvas */}
            <section className="flex min-h-0 flex-col bg-slate-100 dark:bg-slate-950">
              {/* Annotation & View Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'pen', icon: PenLine, label: isAr ? 'قلم' : 'Pen' },
                      { id: 'highlight', icon: Highlighter, label: isAr ? 'تظليل' : 'Highlight' },
                      { id: 'rect', icon: Square, label: isAr ? 'مربع' : 'Box' },
                      { id: 'redact_mask', icon: Layers, label: isAr ? 'إخفاء للاختبار' : 'Mask' },
                      { id: 'text', icon: Type, label: isAr ? 'نص' : 'Note' },
                      { id: 'equation', icon: Sparkles, label: isAr ? 'معادلة' : 'Eq' },
                      { id: 'table', icon: Table, label: isAr ? 'جدول' : 'Table' },
                    ] as Array<{ id: ToolKind; icon: typeof PenLine; label: string }>
                  ).map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => { if (btn.id !== 'image') setPendingImage(null); setTool(btn.id); }}
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold cursor-pointer ${
                          tool === btn.id
                            ? 'bg-blue-700 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{btn.label}</span>
                      </button>
                    );
                  })}

                  <button type="button" onClick={() => imageInputRef.current?.click()} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">
                    <ImagePlus className="h-3 w-3" />{isAr ? 'صورة' : 'Image'}
                  </button>
                  <input
                    type="color"
                    value={strokeColor}
                    onChange={(e) => setStrokeColor(e.target.value)}
                    aria-label={isAr ? 'لون الرسم' : 'Annotation Color'}
                    className="h-6 w-7 cursor-pointer rounded border border-slate-300"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      updateActiveWorkbook((wb) => undoLastWorkbookAnnotation(wb, activePage.id))
                    }
                    disabled={activePage.annotations.length === 0}
                    title={isAr ? 'تراجع عن آخر علامة' : 'Undo Mark'}
                    className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveWorkbook((wb) => ({
                        ...wb,
                        pages: wb.pages.map((p) =>
                          p.id === activePage.id ? { ...p, annotations: [] } : p
                        ),
                      }))
                    }
                    disabled={activePage.annotations.length === 0}
                    title={isAr ? 'مسح العلامات' : 'Clear Marks'}
                    className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {(tool === 'text' || tool === 'equation' || tool === 'table') && (
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder={tool === 'table' ? (isAr ? 'صفوف الجدول: عمود | عمود' : 'Rows: column | column') : isAr ? 'نص الملاحظة أو المعادلة ثم انقر...' : 'Note text, then click page...'}
                      className="w-36 rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveWorkbook((wb) => rotateWorkbookPage(wb, activePage.id, 90))
                    }
                    title={isAr ? 'تدوير 90°' : 'Rotate 90°'}
                    className="rounded border border-slate-200 p-1 text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.65, Math.round((z - 0.15) * 100) / 100))}
                    aria-label="Zoom out"
                    className="rounded border border-slate-200 p-1 text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-tabular text-[11px] font-bold">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.8, Math.round((z + 0.15) * 100) / 100))}
                    aria-label="Zoom in"
                    className="rounded border border-slate-200 p-1 text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>

                  <select
                    value={viewMode}
                    onChange={(e) => setViewMode(e.target.value as ViewTab)}
                    aria-label="View Mode"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="split">{isAr ? 'عرض مزدوج (المرئي + النص)' : 'Split View'}</option>
                    <option value="visual">{isAr ? 'مرئي فقط + رسم' : 'Visual & Annotate'}</option>
                    <option value="snapshot">{isAr ? 'النسخة الأصلية الثابتة' : 'Immutable Original'}</option>
                  </select>
                </div>
              </div>

              {/* Page Canvas / Snapshot Area */}
              <div className="flex-1 overflow-auto p-4">
                {viewMode === 'snapshot' ? (
                  <div className="mx-auto max-w-2xl rounded-xl border border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {isAr
                          ? 'النسخة الأصلية المحفوظة للقراءة فقط (لا تتأثر بالتعديلات)'
                          : 'Read-Only Immutable Original Snapshot'}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {isAr ? `صفحة ${activePage.pageNumber}` : `Page ${activePage.pageNumber}`}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {activeWorkbook.originalImmutableSnapshot.find(
                        (s) => s.pageNumber === activePage.pageNumber
                      )?.text ||
                        activePage.originalText ||
                        (isAr ? '(صفحة مصورة بدون طبقة نصية أصلية)' : '(No original text layer)')}
                    </pre>
                  </div>
                ) : (
                  <div
                    className={`grid gap-4 ${
                      viewMode === 'split' ? 'grid-cols-1 2xl:grid-cols-2 lg:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {/* Visual Page Frame + Annotation Canvas */}
                    <div className="flex min-w-0 w-full flex-col items-center overflow-x-auto">
                      <div
                        style={{
                          width:
                            viewMode === 'split'
                              ? zoom === 1
                                ? '100%'
                                : `${Math.round(440 * zoom)}px`
                              : `${Math.round(520 * zoom)}px`,
                          maxWidth: viewMode === 'split' && zoom <= 1 ? '480px' : undefined,
                          transform: `rotate(${activePage.rotationDeg ?? 0}deg)`,
                        }}
                        className="relative shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-md transition-transform dark:border-slate-700"
                      >
                        {pageRendering ? (
                          <div className="flex h-[560px] items-center justify-center text-slate-500">
                            <Loader2 className="h-6 w-6 animate-spin" />
                          </div>
                        ) : renderedPageUrl ? (
                          <img
                            src={renderedPageUrl}
                            alt={activePage.title || `Page ${activePage.pageNumber}`}
                            className="block h-auto w-full select-none"
                          />
                        ) : (
                          <div className="min-h-[540px] bg-white p-6 text-slate-900">
                            <div className="mb-4 border-b border-slate-200 pb-2 text-xs font-bold text-blue-800">
                              {activeWorkbook.title} — {activePage.title || `${isAr ? 'صفحة' : 'Page'} ${activePage.pageNumber}`}
                            </div>
                            <div className="whitespace-pre-wrap text-sm leading-loose text-slate-800">
                              {activePage.editedText ||
                                activePage.originalText ||
                                (isAr ? 'صفحة فارغة — أضف نصًا أو ملاحظات.' : 'Empty page')}
                            </div>
                          </div>
                        )}

                        <canvas
                          ref={annotCanvasRef}
                          width={renderedDims.w}
                          height={renderedDims.h}
                          onPointerDown={handleCanvasPointerDown}
                          onPointerMove={handleCanvasPointerMove}
                          onPointerUp={handleCanvasPointerUp}
                          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
                        />
                      </div>
                    </div>

                    {/* Editable Text Column in Split View */}
                    {viewMode === 'split' && (
                      <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-2 flex items-center justify-between">
                          <label
                            htmlFor="wb-page-editor"
                            className="text-xs font-bold text-slate-800 dark:text-slate-100"
                          >
                            {isAr
                              ? `محرر نص الصفحة ${activePage.pageNumber}`
                              : `Page ${activePage.pageNumber} Text Editor`}
                          </label>
                          {activePage.originalText && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveWorkbook((wb) =>
                                  updateWorkbookPageText(wb, activePage.id, activePage.originalText)
                                )
                              }
                              className="text-[11px] font-semibold text-blue-700 underline dark:text-blue-400 cursor-pointer"
                            >
                              {isAr ? 'استعادة النص الأصلي' : 'Revert to Original'}
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={activePage.title ?? ''}
                          onChange={(e) => updateActiveWorkbook((wb) => ({
                            ...wb,
                            pages: wb.pages.map((page) => page.id === activePage.id ? { ...page, title: e.target.value } : page),
                          }))}
                          placeholder={isAr ? 'عنوان الصفحة' : 'Page title'}
                          className="mb-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <textarea
                          id="wb-page-editor"
                          value={activePage.editedText}
                          onChange={(e) =>
                            updateActiveWorkbook((wb) =>
                              updateWorkbookPageText(wb, activePage.id, e.target.value)
                            )
                          }
                          rows={16}
                          className="flex-1 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        {activePage.annotations.length > 0 && (
                          <div className="mt-3 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                            <span className="text-[11px] font-bold text-slate-500">
                              {isAr ? 'العلامات المضافة:' : 'Annotations:'}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {activePage.annotations.map((ann) => (
                                <span
                                  key={ann.id}
                                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-slate-800"
                                >
                                  <span>{ann.text || ann.kind}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActiveWorkbook((wb) =>
                                        deleteWorkbookAnnotation(wb, activePage.id, ann.id)
                                      )
                                    }
                                    className="text-red-500 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Right Rail: OCR + Document Intelligence + Page-Anchored AI Study Tutor */}
            <aside className="flex min-h-0 flex-col space-y-4 overflow-y-auto border-s border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              {/* Document Intelligence Card */}
              <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="flex items-center justify-between text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                  <span>{isAr ? 'الذكاء المستندي (بطاقات ومصطلحات واختبار)' : 'Document Intelligence (Flashcards & Quiz)'}</span>
                  <button
                    type="button"
                    onClick={() => setDocIntelOpen((v) => !v)}
                    className="rounded bg-indigo-700 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                  >
                    {docIntelOpen ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'تحليل' : 'Analyze')}
                  </button>
                </div>
                {docIntelOpen && (() => {
                  const intel = buildStructuredLessonFromWorkbook(activeWorkbook, language);
                  const generatedQs = generateQuestionsFromWorkbookPages(
                    activeWorkbook,
                    selectedPageIds.size ? [...selectedPageIds] : [activePage.id],
                    language
                  );
                  return (
                    <div className="space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                      <div>
                        <strong>{isAr ? 'المصطلحات المستخرجة:' : 'Extracted Terms:'}</strong> {intel.terms.length} ·{' '}
                        <strong>{isAr ? 'بطاقات المراجعة:' : 'Flashcards:'}</strong> {intel.flashcards.length}
                      </div>
                      {intel.needsHumanReviewPages.length > 0 && (
                        <div className="rounded bg-amber-100 p-1.5 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                          {isAr
                            ? `صفحات تحتاج مراجعة بشرية (OCR): ${intel.needsHumanReviewPages.join(', ')}`
                            : `Pages needing OCR review: ${intel.needsHumanReviewPages.join(', ')}`}
                        </div>
                      )}
                      {intel.flashcards.slice(0, 3).map((fc) => (
                        <div key={fc.id} className="rounded border border-indigo-200 bg-white p-2 dark:border-indigo-800 dark:bg-slate-900">
                          <div className="font-bold">{fc.front}</div>
                          <div className="text-slate-500">{fc.back}</div>
                        </div>
                      ))}
                      {project && generatedQs.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!onSaveProject) {
                              setErrorMsg(isAr
                                ? 'لا يمكن حفظ الأسئلة دون مشروع نشط.'
                                : 'Generated questions cannot be saved without an active project.');
                              return;
                            }
                            try {
                              await onSaveProject({
                                ...project,
                                quizzes: [...(project.quizzes ?? []), ...generatedQs],
                                updatedAt: new Date().toISOString(),
                              });
                              setStatusMsg(
                                isAr
                                  ? `تمت إضافة ${generatedQs.length} سؤالًا من المذكرة إلى اختبارات المشروع.`
                                  : `Added ${generatedQs.length} questions from workbook to project quizzes.`
                              );
                            } catch (error) {
                              setErrorMsg(error instanceof Error
                                ? error.message
                                : isAr ? 'تعذّر حفظ الأسئلة في المشروع.' : 'Could not save questions to the project.');
                            }
                          }}
                          className="w-full rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          {isAr
                            ? `إضافة ${generatedQs.length} أسئلة للاختبار`
                            : `Add ${generatedQs.length} Generated Questions`}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* OCR Card */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-slate-100">
                    <ScanText className="h-4 w-4 text-blue-600" />
                    <span>{isAr ? 'تحويل الصورة لنص (OCR)' : 'Page Photo-to-Text OCR'}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRunOcrOnActivePage}
                  disabled={ocrBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 cursor-pointer"
                >
                  {ocrBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanText className="h-3.5 w-3.5" />}
                  <span>
                    {ocrBusy
                      ? isAr
                        ? 'جارٍ قراءة الصفحة...'
                        : 'Extracting via OCR...'
                      : isAr
                      ? 'استخراج النص والمعادلات من الصفحة'
                      : 'Extract Text & Formulas (OCR)'}
                  </span>
                </button>

                {activePage.ocr && (
                  <div className="space-y-2 border-t border-slate-200 pt-2 text-[11px] dark:border-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        {isAr ? 'مستوى الثقة:' : 'Confidence:'}{' '}
                        <span className="text-blue-700 dark:text-blue-300">
                          {activePage.ocr.confidenceLevel}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveWorkbook((wb) =>
                            updateWorkbookPageText(wb, activePage.id, activePage.ocr!.extractedText)
                          )
                        }
                        className="rounded bg-blue-100 px-2 py-0.5 font-bold text-blue-800 hover:bg-blue-200 dark:bg-blue-900 dark:text-blue-200 cursor-pointer"
                      >
                        {isAr ? 'اعتماد للمحرر' : 'Apply to Editor'}
                      </button>
                    </div>

                    {activePage.ocr.uncertainSpans.length > 0 && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        <div className="flex items-center gap-1 font-bold">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>
                            {isAr
                              ? `أجزاء تحتاج مراجعة يدوية (${activePage.ocr.uncertainSpans.length}):`
                              : `Uncertain Spans (${activePage.ocr.uncertainSpans.length}):`}
                          </span>
                        </div>
                        {activePage.ocr.uncertainSpans.map((sp, i) => (
                          <div key={i} className="mt-1">
                            • <b>{sp.line}</b> — {sp.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                      <input
                        type="checkbox"
                        checked={activePage.ocr.reviewedByUser}
                        onChange={(e) =>
                          updateActiveWorkbook((wb) => ({
                            ...wb,
                            pages: wb.pages.map((p) =>
                              p.id === activePage.id && p.ocr
                                ? { ...p, ocr: { ...p.ocr, reviewedByUser: e.target.checked } }
                                : p
                            ),
                          }))
                        }
                        className="h-3.5 w-3.5 accent-emerald-600"
                      />
                      <span>{isAr ? 'تمت المراجعة والاعتماد يدويًا' : 'Reviewed & verified by user'}</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Page-Anchored AI Study Tutor */}
              <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/30">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                    <span>
                      {isAr
                        ? `المعلم المساعد للصفحة ${activePage.pageNumber}`
                        : `Page ${activePage.pageNumber} AI Study Tutor`}
                    </span>
                  </span>
                  {tutorBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={tutorBusy}
                    onClick={() => handleTutorAction('explain')}
                    className="rounded-md bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-900 shadow-xs hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-200 cursor-pointer"
                  >
                    {isAr ? 'شرح الصفحة' : 'Explain Page'}
                  </button>
                  <button
                    type="button"
                    disabled={tutorBusy}
                    onClick={() => handleTutorAction('summarize')}
                    className="rounded-md bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-900 shadow-xs hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-200 cursor-pointer"
                  >
                    {isAr ? 'تلخيص مركز' : 'Summarize'}
                  </button>
                  <button
                    type="button"
                    disabled={tutorBusy}
                    onClick={() => handleTutorAction('solve_steps')}
                    className="rounded-md bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-900 shadow-xs hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-200 cursor-pointer"
                  >
                    {isAr ? 'حل خطوة بخطوة' : 'Solve Steps'}
                  </button>
                  <button
                    type="button"
                    disabled={tutorBusy}
                    onClick={() => handleTutorAction('generate_questions')}
                    className="rounded-md bg-white px-2 py-1.5 text-[11px] font-bold text-indigo-900 shadow-xs hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-200 cursor-pointer"
                  >
                    {isAr ? 'توليد أسئلة' : 'Make Questions'}
                  </button>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={studentAttempt}
                    onChange={(e) => setStudentAttempt(e.target.value)}
                    placeholder={isAr ? 'اكتب محاولتك للمقارنة...' : 'Student attempt to check...'}
                    className="flex-1 rounded border border-indigo-200 bg-white px-2 py-1 text-[11px] dark:border-indigo-800 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    disabled={tutorBusy || !studentAttempt.trim()}
                    onClick={() => handleTutorAction('compare_attempt')}
                    className="rounded bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-40 cursor-pointer"
                  >
                    {isAr ? 'فحص' : 'Check'}
                  </button>
                </div>

                {tutorResponse && (
                  <div className="space-y-2 rounded-lg border border-indigo-200 bg-white p-2.5 text-[11px] dark:border-indigo-800 dark:bg-slate-900">
                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                      {isAr ? 'رد المساعد الدراسي' : 'Study Tutor Response'} ({isAr ? `صفحة ${tutorResponse.citedPage}` : `p.${tutorResponse.citedPage}`})
                    </div>
                    <p className="leading-relaxed text-slate-800 dark:text-slate-200">
                      {tutorResponse.answer}
                    </p>
                    {tutorResponse.sourceFacts.length > 0 && (
                      <div className="rounded bg-emerald-50 p-1.5 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <strong>{isAr ? 'مقتبس من النص الأصلي:' : 'Source Facts:'}</strong>
                        {tutorResponse.sourceFacts.map((f, idx) => (
                          <div key={idx}>• {f}</div>
                        ))}
                      </div>
                    )}
                    {tutorResponse.additionalNotes.length > 0 && (
                      <div className="rounded bg-slate-50 p-1.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <strong>{isAr ? 'شرح إضافي:' : 'Additional Notes:'}</strong>
                        {tutorResponse.additionalNotes.map((n, idx) => (
                          <div key={idx}>• {n}</div>
                        ))}
                      </div>
                    )}
                    {tutorResponse.generatedQuestions &&
                      tutorResponse.generatedQuestions.length > 0 &&
                      project && (
                        <button
                          type="button"
                          onClick={handleAddTutorQuestionsToQuiz}
                          className="inline-flex w-full items-center justify-center gap-1 rounded bg-emerald-700 py-1.5 font-bold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {isAr
                              ? `اعتماد وإضافة ${tutorResponse.generatedQuestions.length} أسئلة للاختبار`
                              : `Add ${tutorResponse.generatedQuestions.length} Questions to Quiz`}
                          </span>
                        </button>
                      )}
                  </div>
                )}
              </div>

              {/* Navigation Quick Buttons */}
              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  disabled={activeIdx <= 0}
                  onClick={() => {
                    if (activeIdx > 0) setActivePageId(activeWorkbook.pages[activeIdx - 1].id);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                >
                  {isAr ? 'الصفحة السابقة' : 'Prev Page'}
                </button>
                <span className="font-mono-tabular font-bold text-slate-500">
                  {activeIdx + 1} / {activeWorkbook.pages.length}
                </span>
                <button
                  type="button"
                  disabled={activeIdx < 0 || activeIdx >= activeWorkbook.pages.length - 1}
                  onClick={() => {
                    if (activeIdx >= 0 && activeIdx < activeWorkbook.pages.length - 1) {
                      setActivePageId(activeWorkbook.pages[activeIdx + 1].id);
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                >
                  {isAr ? 'الصفحة التالية' : 'Next Page'}
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
