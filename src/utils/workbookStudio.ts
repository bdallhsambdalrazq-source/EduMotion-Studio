import type {
  AppLanguage,
  ChannelLogoConfig,
  ImportedDocumentResult,
  WorkbookAnnotation,
  WorkbookDocument,
  WorkbookPageData,
} from '../types/studio';
import { formatMixedRtlText } from './arabicTextTools';
import { wrapCanvasLines } from './stageCompositor';
import { generateId } from './studioLogic';

export function createWorkbookFromImport(opts: {
  imported: ImportedDocumentResult;
  title?: string;
  mediaFileName?: string;
}): WorkbookDocument {
  const now = new Date().toISOString();
  const { imported } = opts;

  let rawPages: Array<{ title: string; text: string }> = [];
  if (imported.sections.length > 0) {
    rawPages = imported.sections.map((sec, idx) => ({
      title: sec.title || `الصفحة ${idx + 1}`,
      text: sec.text,
    }));
  } else {
    const trimmed = imported.extractedText.trim();
    rawPages = [
      {
        title: 'الصفحة 1',
        text: trimmed,
      },
    ];
  }

  const pages: WorkbookPageData[] = rawPages.map((p, idx) => ({
    id: generateId('wbp'),
    pageNumber: idx + 1,
    order: idx,
    rotationDeg: 0,
    title: p.title,
    contentOrigin: 'extracted',
    originalText: p.text,
    editedText: p.text,
    annotations: [],
  }));

  const normalizedType: WorkbookDocument['sourceFileType'] =
    imported.fileType === 'pdf' ||
    imported.fileType === 'docx' ||
    imported.fileType === 'pptx' ||
    imported.fileType === 'xlsx' ||
    imported.fileType === 'scorm'
      ? imported.fileType
      : 'txt';

  return {
    id: generateId('wb'),
    title:
      opts.title?.trim() ||
      imported.title?.trim() ||
      imported.fileName.replace(/\.[^.]+$/, '') ||
      'مذكرة تعليمية',
    sourceFileName: imported.fileName,
    sourceFileType: normalizedType,
    mediaFileName: opts.mediaFileName,
    createdAt: now,
    updatedAt: now,
    originalImmutableSnapshot: pages.map((p) => ({
      pageNumber: p.pageNumber,
      text: p.originalText,
    })),
    pages,
  };
}

export function createImageWorkbookDocument(opts: {
  title: string;
  sourceFileName: string;
  mediaFileName: string;
}): WorkbookDocument {
  const now = new Date().toISOString();
  const page: WorkbookPageData = {
    id: generateId('wbp'),
    pageNumber: 1,
    order: 0,
    rotationDeg: 0,
    title: 'صفحة مصوّرة 1',
    originalText: '',
    editedText: '',
    mediaFileName: opts.mediaFileName,
    annotations: [],
  };
  return {
    id: generateId('wb'),
    title: opts.title.trim() || opts.sourceFileName.replace(/\.[^.]+$/, ''),
    sourceFileName: opts.sourceFileName,
    sourceFileType: 'image',
    mediaFileName: opts.mediaFileName,
    createdAt: now,
    updatedAt: now,
    originalImmutableSnapshot: [{ pageNumber: 1, text: '' }],
    pages: [page],
  };
}

export function addBlankWorkbookPage(doc: WorkbookDocument, title?: string): WorkbookDocument {
  const nextPageNumber = Math.max(0, ...doc.pages.map((page) => page.pageNumber)) + 1;
  const page: WorkbookPageData = {
    id: generateId('wbp'),
    pageNumber: nextPageNumber,
    order: doc.pages.length,
    rotationDeg: 0,
    title: title?.trim() || `صفحة ${nextPageNumber}`,
    contentOrigin: 'blank',
    originalText: '',
    editedText: '',
    annotations: [],
  };
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: [...doc.pages, page],
    originalImmutableSnapshot: [...doc.originalImmutableSnapshot, { pageNumber: nextPageNumber, text: '' }],
  };
}

export function duplicateWorkbookPage(doc: WorkbookDocument, pageId: string, copySuffix = 'نسخة'): WorkbookDocument {
  const sourceIndex = doc.pages.findIndex((page) => page.id === pageId);
  if (sourceIndex < 0) return doc;
  const source = doc.pages[sourceIndex];
  const nextPageNumber = Math.max(0, ...doc.pages.map((page) => page.pageNumber)) + 1;
  const now = new Date().toISOString();
  const duplicate: WorkbookPageData = {
    ...source,
    id: generateId('wbp'),
    pageNumber: nextPageNumber,
    order: sourceIndex + 1,
    title: `${source.title || `صفحة ${source.pageNumber}`} - ${copySuffix}`,
    annotations: source.annotations.map((annotation) => ({
      ...annotation,
      id: generateId('ann'),
      createdAt: now,
    })),
  };
  const pages = [...doc.pages];
  pages.splice(sourceIndex + 1, 0, duplicate);
  return {
    ...doc,
    updatedAt: now,
    pages: pages.map((page, order) => ({ ...page, order })),
    originalImmutableSnapshot: [...doc.originalImmutableSnapshot, { pageNumber: nextPageNumber, text: source.originalText }],
  };
}

export function deleteWorkbookPage(doc: WorkbookDocument, pageId: string): WorkbookDocument {
  const remaining = doc.pages.filter((page) => page.id !== pageId);
  if (remaining.length === doc.pages.length) return doc;
  if (remaining.length === 0) return addBlankWorkbookPage({ ...doc, pages: [] });
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: remaining.map((page, order) => ({ ...page, order })),
  };
}

export function rotateWorkbookPage(
  doc: WorkbookDocument,
  pageId: string,
  deltaDeg: 90 | -90 = 90
): WorkbookDocument {
  const nextPages = doc.pages.map((p) => {
    if (p.id !== pageId) return p;
    const raw = (((p.rotationDeg ?? 0) + deltaDeg) % 360 + 360) % 360;
    const rotationDeg = (raw === 90 || raw === 180 || raw === 270 ? raw : 0) as 0 | 90 | 180 | 270;
    return { ...p, rotationDeg };
  });
  return { ...doc, updatedAt: new Date().toISOString(), pages: nextPages };
}

export function reorderWorkbookPages(
  doc: WorkbookDocument,
  fromIndex: number,
  toIndex: number
): WorkbookDocument {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.pages.length ||
    toIndex >= doc.pages.length ||
    fromIndex === toIndex
  ) {
    return doc;
  }
  const copy = [...doc.pages];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  const renumbered = copy.map((p, idx) => ({ ...p, order: idx }));
  return { ...doc, updatedAt: new Date().toISOString(), pages: renumbered };
}

export function updateWorkbookPageText(
  doc: WorkbookDocument,
  pageId: string,
  editedText: string
): WorkbookDocument {
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) => (p.id === pageId ? { ...p, editedText } : p)),
  };
}

export function addWorkbookAnnotation(
  doc: WorkbookDocument,
  pageId: string,
  ann: Omit<WorkbookAnnotation, 'id' | 'createdAt'>
): WorkbookDocument {
  const fullAnn: WorkbookAnnotation = {
    ...ann,
    id: generateId('ann'),
    createdAt: new Date().toISOString(),
  };
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) =>
      p.id === pageId ? { ...p, annotations: [...p.annotations, fullAnn] } : p
    ),
  };
}

export function undoLastWorkbookAnnotation(
  doc: WorkbookDocument,
  pageId: string
): WorkbookDocument {
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) =>
      p.id === pageId && p.annotations.length > 0
        ? { ...p, annotations: p.annotations.slice(0, -1) }
        : p
    ),
  };
}

export function deleteWorkbookAnnotation(
  doc: WorkbookDocument,
  pageId: string,
  annotationId: string
): WorkbookDocument {
  return {
    ...doc,
    updatedAt: new Date().toISOString(),
    pages: doc.pages.map((p) =>
      p.id === pageId
        ? { ...p, annotations: p.annotations.filter((a) => a.id !== annotationId) }
        : p
    ),
  };
}

export interface WorkbookSearchHit {
  pageId: string;
  pageNumber: number;
  title: string;
  snippet: string;
}

export function searchWorkbookPages(
  doc: WorkbookDocument,
  query: string
): WorkbookSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: WorkbookSearchHit[] = [];

  for (const p of doc.pages) {
    const haystack = [
      p.title || '',
      p.editedText || '',
      p.ocr?.extractedText || '',
      ...(p.ocr?.equations ?? []),
      ...p.annotations.map((a) => a.text || ''),
    ]
      .join('\n')
      .trim();

    const lower = haystack.toLowerCase();
    const matchIdx = lower.indexOf(q);
    if (matchIdx !== -1) {
      const start = Math.max(0, matchIdx - 28);
      const end = Math.min(haystack.length, matchIdx + q.length + 52);
      const snippet = (start > 0 ? '...' : '') + haystack.slice(start, end) + (end < haystack.length ? '...' : '');
      hits.push({
        pageId: p.id,
        pageNumber: p.pageNumber,
        title: p.title || `الصفحة ${p.pageNumber}`,
        snippet,
      });
    }
  }
  return hits;
}

/**
 * Browser-safe PDF page rasterizer using unpdf's bundled PDF.js runtime.
 * Returns a PNG/JPEG dataUrl plus total page count, or null if rendering is unavailable.
 */
export async function renderPdfPageToDataUrl(
  pdfBytes: Uint8Array,
  pageNumber: number,
  scale = 1.6
): Promise<{ dataUrl: string; totalPages: number; width: number; height: number } | null> {
  if (typeof document === 'undefined') return null;
  try {
    const { getDocumentProxy } = await import('unpdf');
    const pdfDoc = await getDocumentProxy(pdfBytes.slice());
    const safePageNum = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const page = await pdfDoc.getPage(safePageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport } as never).promise;
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.92),
      totalPages: pdfDoc.numPages,
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
}

/**
 * Renders structured redesigned workbook pages (cover + cleanly formatted study cards)
 * onto offscreen HTML canvases suitable for multi-page printable PDF generation.
 */
export async function renderRedesignedWorkbookPagesToJpegs(opts: {
  doc: WorkbookDocument;
  lang: AppLanguage;
  channelLogo?: ChannelLogoConfig | null;
  resolveImageDataUrl?: (fileName: string) => Promise<string | null>;
}): Promise<Array<{ jpegBytes: Uint8Array; width: number; height: number }>> {
  const { doc, lang, channelLogo, resolveImageDataUrl } = opts;
  const width = 1240;
  const height = 1754; // A4 portrait ~150 DPI
  const primary = channelLogo?.primaryColor || '#1E3A8A';
  const accent = channelLogo?.secondaryColor || '#0284C7';
  const isRtl = lang === 'ar';

  const makePageCanvas = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    return [canvas, ctx];
  };

  const canvasToJpegBytes = (canvas: HTMLCanvasElement): Uint8Array => {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  };

  const results: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];

  // 1. Cover + Table of Contents page
  const [coverCanvas, coverCtx] = makePageCanvas();
  coverCtx.fillStyle = primary;
  coverCtx.fillRect(0, 0, width, 320);
  coverCtx.fillStyle = accent;
  coverCtx.fillRect(0, 320, width, 10);

  coverCtx.direction = isRtl ? 'rtl' : 'ltr';
  coverCtx.textAlign = isRtl ? 'right' : 'left';
  const mx = isRtl ? width - 88 : 88;

  coverCtx.fillStyle = '#BFDBFE';
  coverCtx.font = '700 24px ${pageFont}, Cairo, Segoe UI, sans-serif';
  coverCtx.fillText(
    formatMixedRtlText(
      (channelLogo?.enabled && channelLogo.channelName) || 'EduMotion Studio · المذكرة الدراسية المنسقة'
    ),
    mx,
    98
  );

  coverCtx.fillStyle = '#FFFFFF';
  coverCtx.font = '800 50px ${pageFont}, Cairo, Segoe UI, sans-serif';
  coverCtx.fillText(formatMixedRtlText(doc.title), mx, 185, width - 176);

  coverCtx.fillStyle = '#E2E8F0';
  coverCtx.font = '600 22px ${pageFont}, Cairo, Segoe UI, sans-serif';
  coverCtx.fillText(
    formatMixedRtlText(
      `${doc.sourceFileName} · ${doc.pages.length} ${lang === 'ar' ? 'صفحة' : 'pages'}`
    ),
    mx,
    255,
    width - 176
  );

  coverCtx.fillStyle = '#0F172A';
  coverCtx.font = '800 30px ${pageFont}, Cairo, Segoe UI, sans-serif';
  coverCtx.fillText(
    lang === 'ar' ? 'فهرس الصفحات والمحاور:' : 'Workbook Contents:',
    mx,
    410
  );

  coverCtx.font = '600 22px ${pageFont}, Cairo, Segoe UI, sans-serif';
  doc.pages.slice(0, 18).forEach((p, idx) => {
    const y = 472 + idx * 54;
    coverCtx.fillStyle = idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
    coverCtx.fillRect(80, y - 34, width - 160, 44);
    coverCtx.fillStyle = '#1E293B';
    coverCtx.fillText(
      formatMixedRtlText(`${idx + 1}. ${p.title || `الصفحة ${p.pageNumber}`}`),
      isRtl ? width - 96 : 96,
      y - 4,
      width - 210
    );
  });

  results.push({ jpegBytes: canvasToJpegBytes(coverCanvas), width, height });

  // 2. Content Pages
  for (const [idx, p] of doc.pages.entries()) {
    const [canvas, ctx] = makePageCanvas();
    const pageRtl = p.dir === 'rtl' ? true : p.dir === 'ltr' ? false : isRtl;
    const pageFont = p.fontFamily || doc.defaultFont || 'Cairo';
    ctx.direction = pageRtl ? 'rtl' : 'ltr';
    ctx.textAlign = pageRtl ? 'right' : 'left';
    const marginX = pageRtl ? width - 84 : 84;

    // Page top bar
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(0, 0, width, 118);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 118, width, 4);

    ctx.fillStyle = primary;
    ctx.font = `800 28px ${pageFont}, Cairo, Segoe UI, sans-serif`;
    ctx.fillText(
      formatMixedRtlText(p.title || `${lang === 'ar' ? 'صفحة' : 'Page'} ${p.pageNumber}`),
      marginX,
      62,
      width - 240
    );
    ctx.fillStyle = '#64748B';
    ctx.font = `600 18px ${pageFont}, Cairo, Segoe UI, sans-serif`;
    ctx.fillText(formatMixedRtlText(doc.title), marginX, 98, width - 240);

    let cursorY = 185;
    const paragraphs = (p.editedText || p.originalText || '').split(/\n+/).filter((l) => l.trim());
    ctx.fillStyle = '#0F172A';
    ctx.font = `500 24px ${pageFont}, Cairo, Segoe UI, sans-serif`;

    for (const para of paragraphs) {
      const isCallout = /^(تعريف|قاعدة|قانون|مثال|ملاحظة|Definition|Rule|Formula|Example|Note)/i.test(
        para.trim()
      );
      const wrapped = wrapCanvasLines(ctx, para.trim(), width - 210);
      const boxH = wrapped.length * 38 + 26;
      if (cursorY + boxH > height - 220) break;

      if (isCallout) {
        ctx.fillStyle = '#EFF6FF';
        ctx.beginPath();
        ctx.roundRect(72, cursorY - 28, width - 144, boxH, 12);
        ctx.fill();
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = isCallout ? '#1E3A8A' : '#1E293B';
      wrapped.forEach((line) => {
        ctx.fillText(formatMixedRtlText(line), isRtl ? width - 96 : 96, cursorY);
        cursorY += 38;
      });
      cursorY += isCallout ? 28 : 16;
    }

    // Equations callout box
    if (p.ocr && p.ocr.equations.length > 0 && cursorY < height - 240) {
      const eqH = Math.min(220, 44 + p.ocr.equations.length * 36);
      ctx.fillStyle = '#064E3B';
      ctx.beginPath();
      ctx.roundRect(72, cursorY, width - 144, eqH, 12);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '700 22px monospace';
      p.ocr.equations.slice(0, 4).forEach((eq, eIdx) => {
        ctx.fillText(eq, isRtl ? width - 96 : 96, cursorY + 46 + eIdx * 36, width - 190);
      });
      cursorY += eqH + 20;
    }

    // User text/equation annotations summary card
    const textNotes = p.annotations.filter((a) => a.text && a.text.trim());
    if (textNotes.length > 0 && cursorY < height - 180) {
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.roundRect(72, cursorY, width - 144, 48 + Math.min(3, textNotes.length) * 34, 10);
      ctx.fill();
      ctx.fillStyle = '#78350F';
      ctx.font = `700 20px ${pageFont}, Cairo, Segoe UI, sans-serif`;
      textNotes.slice(0, 3).forEach((note, nIdx) => {
        ctx.fillText(
          formatMixedRtlText(`✎ ${note.text}`),
          isRtl ? width - 92 : 92,
          cursorY + 34 + nIdx * 32,
          width - 184
        );
      });
    }

    // Editable table annotations are stored as newline-separated rows and pipe-separated cells.
    for (const ann of p.annotations) {
      if (ann.kind === 'table' && ann.text) {
        const rows = ann.text.split(/\r?\n/).map((row) => row.split('|').map((cell) => cell.trim())).filter((row) => row.length);
        if (rows.length) {
          const tableX = (ann.x ?? 0.08) * width;
          const tableY = (ann.y ?? 0.58) * height;
          const tableW = (ann.width ?? 0.84) * width;
          const rowH = Math.min(58, (ann.height ?? 0.22) * height / rows.length);
          const cols = Math.max(1, ...rows.map((row) => row.length));
          const colW = tableW / cols;
          ctx.font = `600 17px ${pageFont}, Cairo, Segoe UI, sans-serif`;
          rows.slice(0, 8).forEach((row, r) => {
            for (let c = 0; c < cols; c += 1) {
              const x = tableX + c * colW;
              const y = tableY + r * rowH;
              ctx.fillStyle = r === 0 ? '#DBEAFE' : r % 2 ? '#F8FAFC' : '#FFFFFF';
              ctx.fillRect(x, y, colW, rowH);
              ctx.strokeStyle = '#94A3B8';
              ctx.lineWidth = 1.5;
              ctx.strokeRect(x, y, colW, rowH);
              ctx.fillStyle = '#0F172A';
              ctx.textAlign = 'center';
              ctx.fillText(formatMixedRtlText(row[c] ?? ''), x + colW / 2, y + rowH * 0.62, colW - 12);
            }
          });
          ctx.direction = isRtl ? 'rtl' : 'ltr';
          ctx.textAlign = isRtl ? 'right' : 'left';
        }
      }
      if (ann.kind === 'equation' && (ann.latex || ann.text)) {
        const ex = (ann.x ?? 0.1) * width;
        const ey = (ann.y ?? 0.45) * height;
        const ew = (ann.width ?? 0.8) * width;
        const eh = (ann.height ?? 0.09) * height;
        ctx.save();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.roundRect(ex, ey, ew, eh, 10);
        ctx.fill();
        ctx.strokeStyle = ann.color || '#38BDF8';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.font = '700 22px monospace';
        ctx.textAlign = 'center';
        ctx.direction = 'ltr';
        ctx.fillText(ann.latex || ann.text || '', ex + ew / 2, ey + eh * 0.62, ew - 24);
        ctx.restore();
      }
      if (ann.kind === 'rect' || ann.kind === 'circle' || ann.kind === 'line' || ann.kind === 'arrow' || ann.kind === 'callout') {
        const sx = (ann.x ?? 0.15) * width;
        const sy = (ann.y ?? 0.35) * height;
        const sw = (ann.width ?? 0.3) * width;
        const sh = (ann.height ?? 0.15) * height;
        ctx.save();
        ctx.strokeStyle = ann.color || '#2563EB';
        ctx.lineWidth = ann.strokeWidth ?? 3;
        if (ann.fillColor) ctx.fillStyle = ann.fillColor;
        if (ann.kind === 'rect' || ann.kind === 'callout') {
          ctx.beginPath();
          ctx.roundRect(sx, sy, sw, sh, ann.kind === 'callout' ? 14 : 6);
          if (ann.fillColor) ctx.fill();
          ctx.stroke();
          if (ann.kind === 'callout' && ann.text) {
            ctx.fillStyle = '#0F172A';
            ctx.font = `600 18px ${pageFont}, Cairo, sans-serif`;
            ctx.fillText(formatMixedRtlText(ann.text), sx + sw - 16, sy + sh * 0.55, sw - 32);
          }
        } else if (ann.kind === 'circle') {
          ctx.beginPath();
          ctx.ellipse(sx + sw / 2, sy + sh / 2, Math.abs(sw / 2), Math.abs(sh / 2), 0, 0, Math.PI * 2);
          if (ann.fillColor) ctx.fill();
          ctx.stroke();
        } else if (ann.kind === 'line' || ann.kind === 'arrow') {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + sw, sy + sh);
          ctx.stroke();
          if (ann.kind === 'arrow') {
            const angle = Math.atan2(sh, sw);
            ctx.beginPath();
            ctx.moveTo(sx + sw, sy + sh);
            ctx.lineTo(sx + sw - 16 * Math.cos(angle - 0.4), sy + sh - 16 * Math.sin(angle - 0.4));
            ctx.lineTo(sx + sw - 16 * Math.cos(angle + 0.4), sy + sh - 16 * Math.sin(angle + 0.4));
            ctx.closePath();
            ctx.fillStyle = ann.color || '#2563EB';
            ctx.fill();
          }
        }
        ctx.restore();
      }
      if (ann.kind === 'image') {
        const source = ann.imageDataUrl || (ann.mediaFileName && resolveImageDataUrl ? await resolveImageDataUrl(ann.mediaFileName) : null);
        if (source) {
          try {
            const image = await new Promise<HTMLImageElement>((resolve, reject) => {
              const element = new Image();
              element.onload = () => resolve(element);
              element.onerror = () => reject(new Error('Unable to load workbook image'));
              element.src = source;
            });
            const x = (ann.x ?? 0.1) * width;
            const y = (ann.y ?? 0.55) * height;
            const w = (ann.width ?? 0.35) * width;
            const h = (ann.height ?? 0.25) * height;
            ctx.drawImage(image, x, y, w, h);
            ctx.strokeStyle = ann.color || '#2563EB';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, w, h);
          } catch {
            // Keep exporting the rest of the workbook if one image is unavailable.
          }
        }
      }
    }

    // Footer
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 18px ${pageFont}, Cairo, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `${lang === 'ar' ? 'صفحة' : 'Page'} ${idx + 1} / ${doc.pages.length}`,
      width / 2,
      height - 46
    );

    results.push({ jpegBytes: canvasToJpegBytes(canvas), width, height });
  }

  return results;
}


export interface DetectedLessonUnit {
  /** unit = وحدة/باب، lesson = درس */
  kind: 'unit' | 'lesson';
  title: string;
  /** معرّفات الصفحات التابعة (بالترتيب) */
  pageIds: string[];
  firstPageNumber: number;
  lastPageNumber: number;
  /** اسم الوحدة الأب للدرس إن وُجدت */
  unitTitle?: string;
}

const UNIT_RE = /^\s*(?:الوحدة|الباب|الفصل|unit|chapter)(?![\p{L}])[^\n]{0,80}/iu;
const LESSON_RE = /^\s*(?:الدرس|درس|lesson)(?![\p{L}])[^\n]{0,80}/iu;

function headingOf(page: WorkbookPageData, re: RegExp): string | null {
  const lines = (page.editedText || page.originalText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6); // العناوين تظهر عادةً في أول الصفحة
  for (const line of lines) {
    const m = re.exec(line);
    if (m) return m[0].trim();
  }
  return null;
}

/**
 * يقسّم المذكرة إلى وحدات ودروس اعتمادًا على عناوين مثل «الدرس الأول» و«الوحدة الثانية»
 * أو Lesson/Unit/Chapter في أول سطور الصفحة. الصفحات قبل أول عنوان تُجمع في «مقدمة».
 * إن لم يُوجد أي عنوان تُعاد قائمة فارغة (لا تُخترع تقسيمات).
 */
export function detectLessonUnits(pages: WorkbookPageData[]): DetectedLessonUnit[] {
  const ordered = [...pages].sort((a, b) => a.order - b.order);
  const out: DetectedLessonUnit[] = [];
  let currentUnit: string | undefined;
  let current: DetectedLessonUnit | null = null;
  let foundAny = false;

  const push = () => {
    if (current && current.pageIds.length > 0) out.push(current);
    current = null;
  };

  for (const page of ordered) {
    const unit = headingOf(page, UNIT_RE);
    const lesson = headingOf(page, LESSON_RE);
    if (unit && !lesson) {
      foundAny = true;
      push();
      currentUnit = unit;
      current = { kind: 'unit', title: unit, pageIds: [], firstPageNumber: page.pageNumber, lastPageNumber: page.pageNumber, unitTitle: unit };
    } else if (lesson) {
      foundAny = true;
      if (unit) currentUnit = unit;
      push();
      current = { kind: 'lesson', title: lesson, pageIds: [], firstPageNumber: page.pageNumber, lastPageNumber: page.pageNumber, unitTitle: currentUnit };
    } else if (!current) {
      current = { kind: 'unit', title: '', pageIds: [], firstPageNumber: page.pageNumber, lastPageNumber: page.pageNumber };
    }
    current!.pageIds.push(page.id);
    current!.lastPageNumber = page.pageNumber;
  }
  push();
  if (!foundAny) return [];
  return out.map((u) => (u.title ? u : { ...u, title: 'مقدمة / Introduction' }));
}


export function normalizeArabicTashkeel(text: string, mode: 'strip' | 'keep' = 'keep'): string {
  if (mode === 'strip') {
    return text.replace(/[\u064B-\u065F\u0670]/g, '');
  }
  return text;
}

export function hasArabicTashkeel(text: string): boolean {
  return /[\u064B-\u065F\u0670]/.test(text);
}

export type WorkbookTemplateId = 'lesson_notes' | 'exam_sheet' | 'science_lab' | 'stem_workbook';

export function createWorkbookFromTemplate(
  templateId: WorkbookTemplateId,
  language: AppLanguage = 'ar'
): WorkbookDocument {
  const now = new Date().toISOString();
  const isAr = language === 'ar';
  const templates: Record<
    WorkbookTemplateId,
    {
      title: string;
      subtitle: string;
      subject: string;
      accentColor: string;
      pages: Array<{ title: string; text: string }>;
    }
  > = {
    lesson_notes: {
      title: isAr ? 'مذكرة شرح الدرس المنظمة' : 'Structured Lesson Notes',
      subtitle: isAr ? 'ملخص مفاهيم وأمثلة محلولة' : 'Core Concepts & Worked Examples',
      subject: isAr ? 'عام' : 'General',
      accentColor: '#2563EB',
      pages: [
        {
          title: isAr ? 'الأهداف التعليمية والمفاهيم' : 'Learning Objectives & Concepts',
          text: isAr
            ? `تعريف: اكتب هنا التعريف الأساسي للدرس.

قاعدة: لخّص القاعدة الرئيسية بلغة واضحة.

مثال: أضف مثالًا تطبيقيًا مع خطوات الحل.`
            : `Definition: Write the core concept definition here.

Rule: Summarize the main rule clearly.

Example: Add a worked example with step-by-step solution.`,
        },
        {
          title: isAr ? 'تدريبات وتطبيقات' : 'Practice Exercises',
          text: isAr
            ? `1. السؤال الأول: ...
2. السؤال الثاني: ...
ملاحظة: راجع الحلول مع المعلم.`
            : `1. Question 1: ...
2. Question 2: ...
Note: Review solutions with your instructor.`,
        },
      ],
    },
    exam_sheet: {
      title: isAr ? 'ورقة اختبار وتقييم' : 'Assessment & Exam Sheet',
      subtitle: isAr ? 'أسئلة موضوعية ومقالية مع نموذج الإجابة' : 'Objective & Essay Questions',
      subject: isAr ? 'التقييم' : 'Assessment',
      accentColor: '#7C3AED',
      pages: [
        {
          title: isAr ? 'القسم الأول: اختيار من متعدد' : 'Section 1: Multiple Choice',
          text: isAr
            ? `اسم الطالب: __________________   الدرجة: ____ / 20

1. اختر الإجابة الصحيحة:
أ) ...   ب) ...   ج) ...   د) ...`
            : `Student Name: __________________   Score: ____ / 20

1. Choose the correct answer:
A) ...   B) ...   C) ...   D) ...`,
        },
        {
          title: isAr ? 'القسم الثاني: مسائل تطبيقية' : 'Section 2: Problem Solving',
          text: isAr
            ? `ملاحظة: وضّح خطوات الحل كاملة.

السؤال المقالي:
...`
            : `Note: Show all calculation steps.

Open-ended Question:
...`,
        },
      ],
    },
    science_lab: {
      title: isAr ? 'تقرير تجربة معملية' : 'Science Lab Report',
      subtitle: isAr ? 'الفرضية، الأدوات، المشاهدات، الاستنتاج' : 'Hypothesis, Apparatus, Observations, Conclusion',
      subject: isAr ? 'العلوم' : 'Science',
      accentColor: '#059669',
      pages: [
        {
          title: isAr ? 'الفرضية والأدوات' : 'Hypothesis & Apparatus',
          text: isAr
            ? `تعريف التجربة: ...

الأدوات المطلوبة:
- أداة 1
- أداة 2

ملاحظة السلامة: التزم بإرشادات المختبر.`
            : `Experiment Goal: ...

Apparatus:
- Item 1
- Item 2

Safety Note: Follow lab safety guidelines.`,
        },
        {
          title: isAr ? 'النتائج والاستنتاج' : 'Results & Conclusion',
          text: isAr
            ? `المشاهدات:
...

الاستنتاج العلمي:
...`
            : `Observations:
...

Conclusion:
...`,
        },
      ],
    },
    stem_workbook: {
      title: isAr ? 'كراسة الرياضيات والفيزياء (STEM)' : 'STEM Formula & Problem Workbook',
      subtitle: isAr ? 'معادلات وجداول بيانات ورسوم توضيحية' : 'Equations, Data Tables & Diagrams',
      subject: isAr ? 'الرياضيات والعلوم' : 'STEM',
      accentColor: '#D97706',
      pages: [
        {
          title: isAr ? 'القوانين والمعادلات الأساسية' : 'Core Formulas & Equations',
          text: isAr
            ? `قانون: E = m·c²  |  F = m·a

مثال محلول:
احسب القوة المؤثرة عندما تكون الكتلة 5 kg والتسارع 2 m/s².`
            : `Formula: E = m·c²  |  F = m·a

Worked Example:
Calculate force when mass is 5 kg and acceleration is 2 m/s².`,
        },
      ],
    },
  };

  const tpl = templates[templateId];
  const pages: WorkbookPageData[] = tpl.pages.map((p, idx) => ({
    id: generateId('wbp'),
    pageNumber: idx + 1,
    order: idx,
    rotationDeg: 0,
    title: p.title,
    dir: isAr ? 'rtl' : 'ltr',
    fontFamily: isAr ? 'Cairo' : 'Inter',
    contentOrigin: 'rebuilt',
    originalText: '',
    editedText: p.text,
    annotations: [],
  }));

  return {
    id: generateId('wb'),
    title: tpl.title,
    sourceFileName: `${templateId}.workbook.json`,
    sourceFileType: 'txt',
    createdAt: now,
    updatedAt: now,
    defaultDir: isAr ? 'rtl' : 'ltr',
    defaultFont: isAr ? 'Cairo' : 'Inter',
    includeToc: true,
    coverConfig: {
      enabled: true,
      title: tpl.title,
      subtitle: tpl.subtitle,
      author: 'EduMotion Studio',
      subject: tpl.subject,
      grade: isAr ? 'المرحلة التعليمية' : 'Grade Level',
      accentColor: tpl.accentColor,
      templateId,
    },
    originalImmutableSnapshot: pages.map((p) => ({ pageNumber: p.pageNumber, text: '' })),
    pages,
  };
}
