import JSZip from 'jszip';
import type { AppLanguage, Project, Scene } from '../types/studio';
import { formatMixedRtlText } from './arabicTextTools';
import { sanitizeDuration, STUDIO_VERSION } from './studioLogic';
import { wrapCanvasLines } from './stageCompositor';

export interface PdfJpegPageInput {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

function encodeAscii(str: string): Uint8Array {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    arr[i] = str.charCodeAt(i) & 0xff;
  }
  return arr;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function escapePdfAscii(text: string): string {
  return text.replace(/[^\x20-\x7e]/g, ' ').replace(/[()\\]/g, '\\$&');
}

/**
 * Generates a valid binary PDF 1.4 document embedding high-DPI JPEG raster pages
 * via /DCTDecode XObjects so Arabic BiDi shaping, formulas, charts, maps, and
 * simulations render identically across Windows, macOS, and browsers without external fonts.
 */
export function generatePdfFromJpegPages(
  pages: PdfJpegPageInput[],
  metadata?: { title?: string }
): Uint8Array {
  if (pages.length === 0) {
    throw new Error('Cannot generate PDF with zero pages');
  }

  // Object allocation:
  // 1 = Catalog, 2 = Pages, 3 = Info
  // For each page i (0..N-1):
  //   pageObj = 4 + i * 3
  //   contentObj = 5 + i * 3
  //   imgObj = 6 + i * 3
  const objects: Array<{ id: number; chunks: Uint8Array[] }> = [];
  const pageIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const pageId = 4 + i * 3;
    const contentId = 5 + i * 3;
    const imgId = 6 + i * 3;
    pageIds.push(pageId);

    // Fit nicely inside A4 landscape (842 x 595 pt) or portrait (595 x 842 pt)
    const isPortrait = p.height > p.width;
    const ptW = isPortrait ? 595 : 842;
    const ptH = isPortrait ? 842 : 595;
    const scale = Math.min(ptW / p.width, ptH / p.height);
    const drawW = (p.width * scale).toFixed(2);
    const drawH = (p.height * scale).toFixed(2);
    const drawX = ((ptW - p.width * scale) / 2).toFixed(2);
    const drawY = ((ptH - p.height * scale) / 2).toFixed(2);

    const streamCmd = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    const streamBytes = encodeAscii(streamCmd);

    objects.push({
      id: pageId,
      chunks: [
        encodeAscii(
          `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
        ),
      ],
    });

    objects.push({
      id: contentId,
      chunks: [
        encodeAscii(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        encodeAscii(`\nendstream\nendobj\n`),
      ],
    });

    objects.push({
      id: imgId,
      chunks: [
        encodeAscii(
          `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
        ),
        p.jpegBytes,
        encodeAscii(`\nendstream\nendobj\n`),
      ],
    });
  }

  const catalogObj = {
    id: 1,
    chunks: [encodeAscii(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`)],
  };
  const pagesObj = {
    id: 2,
    chunks: [
      encodeAscii(
        `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`
      ),
    ],
  };
  const infoTitle = escapePdfAscii(metadata?.title || 'EduMotion Studio Handout');
  const infoObj = {
    id: 3,
    chunks: [
      encodeAscii(
        `3 0 obj\n<< /Title (${infoTitle}) /Creator (EduMotion Studio ${STUDIO_VERSION}) >>\nendobj\n`
      ),
    ],
  };

  const allObjects = [catalogObj, pagesObj, infoObj, ...objects].sort((a, b) => a.id - b.id);
  const fileChunks: Uint8Array[] = [];
  const header = encodeAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  fileChunks.push(header);
  let cursor = header.length;

  const offsets = new Map<number, number>();
  for (const obj of allObjects) {
    offsets.set(obj.id, cursor);
    for (const ch of obj.chunks) {
      fileChunks.push(ch);
      cursor += ch.length;
    }
  }

  const xrefOffset = cursor;
  const maxId = allObjects[allObjects.length - 1].id;
  let xrefStr = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id += 1) {
    const off = offsets.get(id) ?? 0;
    xrefStr += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${maxId + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  fileChunks.push(encodeAscii(xrefStr + trailer));
  return concatUint8Arrays(fileChunks);
}

/**
 * Renders a crisp PDF handout cover sheet (learning objectives + summary + scene index) onto a Canvas.
 */
export function renderHandoutCoverCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: Project,
  lang: AppLanguage
): void {
  const s = Math.min(width, height) / 720 || width / 1280;
  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, width, 155 * s);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, 155 * s, width, 6 * s);

  ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = lang === 'ar' ? 'right' : 'left';
  const marginX = lang === 'ar' ? width - 56 * s : 56 * s;

  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 ${Math.round(16 * s)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    formatMixedRtlText(
      `EduMotion Studio · ${lang === 'ar' ? 'ملف مذكرة الطالب' : 'Student Study Handout'}`
    ),
    marginX,
    46 * s
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(32 * s)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(formatMixedRtlText(project.title), marginX, 96 * s, width - 112 * s);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 ${Math.round(15 * s)}px Cairo, Segoe UI, sans-serif`;
  const metaLine = [project.subject, project.gradeLevel, `${project.scenes.length} ${lang === 'ar' ? 'أقسام/شرائح' : 'Slides'}`]
    .filter(Boolean)
    .join('  ·  ');
  ctx.fillText(formatMixedRtlText(metaLine), marginX, 132 * s, width - 112 * s);

  // Objectives + Summary Card
  let cursorY = 195 * s;
  if (project.description) {
    ctx.fillStyle = '#334155';
    ctx.font = `500 ${Math.round(18 * s)}px Cairo, Segoe UI, sans-serif`;
    const descLines = wrapCanvasLines(ctx, project.description, width - 120 * s).slice(0, 3);
    descLines.forEach((line) => {
      ctx.fillText(formatMixedRtlText(line), marginX, cursorY);
      cursorY += 28 * s;
    });
    cursorY += 12 * s;
  }

  if (project.learningObjectives && project.learningObjectives.length > 0) {
    ctx.fillStyle = '#EFF6FF';
    const boxH = Math.min(200 * s, (48 + project.learningObjectives.length * 32) * s);
    ctx.beginPath();
    ctx.roundRect(52 * s, cursorY, width - 104 * s, boxH, 12 * s);
    ctx.fill();
    ctx.strokeStyle = '#BFDBFE';
    ctx.lineWidth = 2 * s;
    ctx.stroke();

    ctx.fillStyle = '#1E3A8A';
    ctx.font = `800 ${Math.round(18 * s)}px Cairo, Segoe UI, sans-serif`;
    ctx.fillText(
      lang === 'ar' ? 'الأهداف التعليمية للدرس:' : 'Learning Objectives:',
      lang === 'ar' ? width - 74 * s : 74 * s,
      cursorY + 32 * s
    );

    ctx.fillStyle = '#1E293B';
    ctx.font = `600 ${Math.round(15 * s)}px Cairo, Segoe UI, sans-serif`;
    project.learningObjectives.slice(0, 4).forEach((obj, idx) => {
      ctx.fillText(
        formatMixedRtlText(`• ${obj}`),
        lang === 'ar' ? width - 74 * s : 74 * s,
        cursorY + (64 + idx * 30) * s,
        width - 150 * s
      );
    });
    cursorY += boxH + 22 * s;
  }

  // Scene outline footer
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 ${Math.round(17 * s)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    lang === 'ar' ? 'فهرس المحاور والشرائح:' : 'Lesson Outline:',
    marginX,
    cursorY
  );
  cursorY += 28 * s;

  ctx.fillStyle = '#475569';
  ctx.font = `600 ${Math.round(14 * s)}px Cairo, Segoe UI, sans-serif`;
  project.scenes.slice(0, 7).forEach((sc, idx) => {
    ctx.fillText(
      formatMixedRtlText(`${idx + 1}. ${sc.title} (${sanitizeDuration(sc.durationSec)}s)`),
      marginX,
      cursorY,
      width - 112 * s
    );
    cursorY += 24 * s;
  });

  ctx.restore();
}

export function renderHandoutQuizSummaryCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: Project,
  lang: AppLanguage
): void {
  const s = Math.min(width, height) / 720 || width / 1280;
  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, width, 92 * s);
  ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = lang === 'ar' ? 'right' : 'left';
  const marginX = lang === 'ar' ? width - 52 * s : 52 * s;

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(24 * s)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    lang === 'ar' ? 'ورقة المراجعة والاختبار الذاتي للطلاب' : 'Student Practice & Review Sheet',
    marginX,
    56 * s
  );

  let y = 132 * s;
  const quizzes = (project.quizzes ?? []).slice(0, 4);
  quizzes.forEach((q, idx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(48 * s, y, width - 96 * s, 126 * s, 10 * s);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(16 * s)}px Cairo, Segoe UI, sans-serif`;
    ctx.fillText(
      formatMixedRtlText(`${idx + 1}. ${q.question}`),
      lang === 'ar' ? width - 68 * s : 68 * s,
      y + 28 * s,
      width - 136 * s
    );

    const opts = (q.options ?? []).join('   |   ');
    if (opts) {
      ctx.fillStyle = '#475569';
      ctx.font = `500 ${Math.round(13 * s)}px Cairo, Segoe UI, sans-serif`;
      ctx.fillText(
        formatMixedRtlText(opts),
        lang === 'ar' ? width - 68 * s : 68 * s,
        y + 60 * s,
        width - 136 * s
      );
    }

    ctx.fillStyle = '#047857';
    ctx.font = `700 ${Math.round(13 * s)}px Cairo, Segoe UI, sans-serif`;
    ctx.fillText(
      formatMixedRtlText(
        `${lang === 'ar' ? 'الإجابة:' : 'Answer:'} ${q.correctAnswer}${
          q.explanation ? ` — ${q.explanation}` : ''
        }`
      ),
      lang === 'ar' ? width - 68 * s : 68 * s,
      y + 96 * s,
      width - 136 * s
    );

    y += 140 * s;
  });

  if (project.lessonSummary) {
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.roundRect(48 * s, height - 92 * s, width - 96 * s, 64 * s, 10 * s);
    ctx.fill();
    ctx.fillStyle = '#78350F';
    ctx.font = `700 ${Math.round(14 * s)}px Cairo, Segoe UI, sans-serif`;
    ctx.fillText(
      formatMixedRtlText(`${lang === 'ar' ? 'خلاصة الدرس:' : 'Summary:'} ${project.lessonSummary}`),
      lang === 'ar' ? width - 68 * s : 68 * s,
      height - 56 * s,
      width - 136 * s
    );
  }
  ctx.restore();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds a genuine OOXML PowerPoint (.pptx) archive using JSZip containing
 * high-resolution slide images rendered from the stage + speaker notes per slide.
 */
export async function generatePptxDeck(opts: {
  project: Project;
  slideJpegs: Uint8Array[];
  lang: AppLanguage;
}): Promise<Uint8Array> {
  const { project, slideJpegs } = opts;
  const zip = new JSZip();

  const isVertical = project.aspectRatio === '9:16';
  const isSquare = project.aspectRatio === '1:1';
  // EMU dimensions: 1 inch = 914400 EMU
  const cx = isVertical ? 6858000 : isSquare ? 6858000 : 12192000;
  const cy = isVertical ? 12192000 : isSquare ? 6858000 : 6858000;

  const slideCount = Math.max(1, slideJpegs.length);

  const slideOverrides = Array.from({ length: slideCount }, (_, i) => {
    const n = i + 1;
    return `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`;
  }).join('\n  ');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>
  ${slideOverrides}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const presRels = [
    `<Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    `<Relationship Id="rIdNotesMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>`,
    ...Array.from(
      { length: slideCount },
      (_, i) =>
        `<Relationship Id="rIdSlide${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    ),
  ].join('\n  ');

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presRels}
</Relationships>`
  );

  const sldIds = Array.from(
    { length: slideCount },
    (_, i) => `<p:sldId id="${256 + i}" r:id="rIdSlide${i + 1}"/>`
  ).join('');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster1"/></p:sldMasterIdLst>
  <p:notesMasterIdLst><p:notesMasterId r:id="rIdNotesMaster1"/></p:notesMasterIdLst>
  <p:sldIdLst>${sldIds}</p:sldIdLst>
  <p:sldSz cx="${cx}" cy="${cy}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  );

  zip.file(
    'ppt/notesMasters/notesMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:notesMaster>`
  );

  for (let i = 0; i < slideCount; i += 1) {
    const n = i + 1;
    const scene: Scene | undefined = project.scenes[i];
    const jpeg = slideJpegs[i] ?? slideJpegs[0];
    zip.file(`ppt/media/slide_${n}.jpg`, jpeg);

    zip.file(
      `ppt/slides/_rels/slide${n}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/slide_${n}.jpg"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${n}.xml"/>
</Relationships>`
    );

    zip.file(
      `ppt/slides/slide${n}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="2" name="SlideImage${n}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`
    );

    const noteText = escapeXml(
      [scene?.title, scene?.narrationText, scene?.notes].filter(Boolean).join('\n\n') ||
        project.title
    );

    zip.file(
      `ppt/notesSlides/_rels/notesSlide${n}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${n}.xml"/>
</Relationships>`
    );

    zip.file(
      `ppt/notesSlides/notesSlide${n}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="SpeakerNotes"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${noteText}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`
    );
  }

  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSceneRichVisualSummaryHtml(scene: Scene, lang: AppLanguage): string {
  const blocks: string[] = [];

  for (const brd of scene.chalkboards ?? []) {
    const eqs = brd.equations
      .map((e) => `<div style="font-family:monospace;font-size:18px;color:#fef08a;margin:6px 0">${escapeHtml(e.text)}</div>`)
      .join('');
    blocks.push(
      `<div style="background:#064e3b;border:3px solid #92400e;border-radius:12px;padding:14px;color:#fff"><div style="font-weight:700;margin-bottom:6px">${escapeHtml(brd.title)}</div>${eqs}</div>`
    );
  }

  for (const ch of scene.charts ?? []) {
    const rows = ch.categories
      .map((cat, idx) => {
        const vals = ch.series.map((s) => `<td>${s.values[idx] ?? 0} ${escapeHtml(ch.unit ?? '')}</td>`).join('');
        return `<tr><td><b>${escapeHtml(cat)}</b></td>${vals}</tr>`;
      })
      .join('');
    const hdr = ch.series.map((s) => `<th>${escapeHtml(s.name)}</th>`).join('');
    blocks.push(
      `<div style="background:#0f172a;border:1px solid #38bdf8;border-radius:12px;padding:14px;color:#f8fafc"><div style="font-weight:700;color:#38bdf8;margin-bottom:8px">${escapeHtml(ch.title)}</div><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th>${lang === 'ar' ? 'الفئة' : 'Category'}</th>${hdr}</tr></thead><tbody>${rows}</tbody></table></div>`
    );
  }

  for (const mp of scene.maps ?? []) {
    const pins = mp.markers
      .map((m) => `<span style="display:inline-block;background:#1e293b;border:1px solid #34d399;padding:4px 10px;border-radius:8px;margin:3px;font-size:12px">${m.stepOrder}. ${escapeHtml(m.label)}</span>`)
      .join('');
    blocks.push(
      `<div style="background:#082f49;border:1px solid #34d399;border-radius:12px;padding:14px;color:#ecfdf5"><div style="font-weight:700;margin-bottom:6px">🗺 ${escapeHtml(mp.title)} (${escapeHtml(mp.region)})</div><div>${pins}</div></div>`
    );
  }

  for (const sim of scene.simulations ?? []) {
    blocks.push(
      `<div style="background:#1e1b4b;border:1px solid #a855f7;border-radius:12px;padding:14px;color:#f5f3ff"><div style="font-weight:700;color:#c084fc">${escapeHtml(sim.title)}</div><div style="font-size:13px;margin-top:6px">${escapeHtml(sim.paramALabel)}: <b>${sim.paramAValue}</b> · ${escapeHtml(sim.paramBLabel)}: <b>${sim.paramBValue}</b></div></div>`
    );
  }

  for (const prc of scene.processSteps ?? []) {
    const steps = prc.items
      .map(
        (it, i) =>
          `<div style="padding:6px 0;border-bottom:1px solid #334155"><b>${i + 1}. ${escapeHtml(it.title)}</b>${
            it.codeLine ? ` <code style="background:#020617;padding:2px 6px;border-radius:4px;color:#38bdf8;direction:ltr;display:inline-block">${escapeHtml(it.codeLine)}</code>` : ''
          }<div style="font-size:12px;color:#cbd5e1">${escapeHtml(it.detail)}</div></div>`
      )
      .join('');
    blocks.push(
      `<div style="background:#0f172a;border:1px solid #f59e0b;border-radius:12px;padding:14px;color:#f8fafc"><div style="font-weight:700;color:#fbbf24;margin-bottom:6px">${escapeHtml(prc.title)}</div>${steps}</div>`
    );
  }

  return blocks.join('');
}

/**
 * Generates an animated standalone HTML slide deck presentation with keyboard navigation & speaker notes.
 */
export function generateInteractivePresentationHtml(project: Project, lang: AppLanguage): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const slidesData = project.scenes.map((sc, idx) => ({
    index: idx + 1,
    title: sc.title,
    narration: sc.narrationText,
    notes: sc.notes,
    bg: sc.backgroundColor || '#0F172A',
    durationSec: sanitizeDuration(sc.durationSec),
    richHtml: buildSceneRichVisualSummaryHtml(sc, lang),
  }));

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(project.title)} - ${lang === 'ar' ? 'عرض تقديمي تفاعلي' : 'Interactive Presentation'}</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;font-family:Cairo,Segoe UI,sans-serif;background:#020617;color:#f8fafc;min-height:100vh;display:flex;flex-direction:column}
    header{display:flex;justify-content:space-between;align-items:center;padding:12px 24px;background:#0f172a;border-bottom:1px solid #1e293b}
    main{flex:1;display:flex;align-items:center;justify-content:center;padding:24px}
    .slide{width:min(1040px,100%);min-height:540px;border-radius:20px;padding:32px;border:1px solid rgba(148,163,184,0.25);box-shadow:0 24px 60px rgba(0,0,0,0.45);transition:transform .3s ease,opacity .3s ease}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:18px}
    footer{display:flex;justify-content:center;align-items:center;gap:12px;padding:14px;background:#0f172a;border-top:1px solid #1e293b}
    button{background:#2563eb;color:#fff;border:none;padding:9px 18px;border-radius:10px;cursor:pointer;font-weight:700;font-family:inherit}
    button.sec{background:#1e293b;border:1px solid #334155}
    .notes{margin-top:16px;padding:12px;background:rgba(15,23,42,0.75);border-radius:10px;font-size:13px;color:#cbd5e1}
  </style>
</head>
<body>
  <header>
    <div><b>${escapeHtml(project.title)}</b> <span style="color:#94a3b8;font-size:13px">${escapeHtml(project.subject || '')}</span></div>
    <div id="counter" style="font-size:13px;color:#38bdf8">1 / ${slidesData.length}</div>
  </header>
  <main><div id="stage" class="slide"></div></main>
  <footer>
    <button onclick="prev()">${lang === 'ar' ? 'السابق' : 'Previous'}</button>
    <button class="sec" onclick="toggleNotes()">${lang === 'ar' ? 'ملاحظات المحاضر' : 'Speaker Notes'}</button>
    <button onclick="next()">${lang === 'ar' ? 'التالي' : 'Next'}</button>
  </footer>
  <script>
    const slides = ${JSON.stringify(slidesData).replace(/</g, '\\u003c')};
    let idx = 0; let showNotes = false;
    function render(){
      const s = slides[idx];
      document.getElementById('counter').textContent = (idx+1) + ' / ' + slides.length;
      const el = document.getElementById('stage');
      el.style.background = s.bg;
      el.innerHTML = '<div style="font-size:12px;color:#93c5fd;margin-bottom:6px">${lang === 'ar' ? 'شريحة' : 'Slide'} ' + s.index + '</div>' +
        '<h1 style="margin:0 0 12px;font-size:28px">' + s.title.replace(/</g,'&lt;') + '</h1>' +
        '<p style="font-size:17px;line-height:1.7;color:#e2e8f0">' + (s.narration||'').replace(/</g,'&lt;') + '</p>' +
        (s.richHtml ? '<div class="grid">' + s.richHtml + '</div>' : '') +
        (showNotes && s.notes ? '<div class="notes"><b>Notes:</b> ' + s.notes.replace(/</g,'&lt;') + '</div>' : '');
    }
    function next(){ if(idx < slides.length - 1){ idx++; render(); } }
    function prev(){ if(idx > 0){ idx--; render(); } }
    function toggleNotes(){ showNotes = !showNotes; render(); }
    document.addEventListener('keydown', (e)=>{ if(e.key==='ArrowRight'||e.key===' ') next(); if(e.key==='ArrowLeft') prev(); });
    render();
  </script>
</body>
</html>`;
}

/**
 * Generates a full Interactive Self-Paced Educational Lesson package (HTML) with objectives,
 * visual cards, code/equations, and self-grading quizzes with progressive step-by-step hints.
 */
export function generateInteractiveLessonHtml(project: Project, lang: AppLanguage): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const scenesHtml = project.scenes
    .map(
      (sc, idx) => `
      <section class="card">
        <div class="kicker">${lang === 'ar' ? `المحور ${idx + 1}` : `Section ${idx + 1}`} · ${sanitizeDuration(sc.durationSec)}s</div>
        <h2>${escapeHtml(sc.title)}</h2>
        ${sc.narrationText ? `<p class="lead">${escapeHtml(sc.narrationText)}</p>` : ''}
        <div class="visuals">${buildSceneRichVisualSummaryHtml(sc, lang)}</div>
      </section>`
    )
    .join('\n');

  const quizzes = project.quizzes ?? [];
  const quizJson = JSON.stringify(quizzes).replace(/</g, '\\u003c');
  const objectivesHtml =
    project.learningObjectives && project.learningObjectives.length > 0
      ? `<div class="obj"><h3>${lang === 'ar' ? 'أهداف الدرس' : 'Learning Objectives'}</h3><ul>${project.learningObjectives
          .map((o) => `<li>${escapeHtml(o)}</li>`)
          .join('')}</ul></div>`
      : '';

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(project.title)} - ${lang === 'ar' ? 'درس تفاعلي متكامل' : 'Interactive Lesson'}</title>
  <style>
    body{font-family:Cairo,Segoe UI,sans-serif;background:#f1f5f9;color:#0f172a;margin:0;padding:24px;line-height:1.7}
    .wrap{max-width:920px;margin:0 auto}
    .hero{background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;padding:28px;border-radius:18px;margin-bottom:20px}
    .obj{background:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:16px;margin-bottom:20px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px;margin-bottom:16px;box-shadow:0 2px 8px rgba(15,23,42,0.04)}
    .kicker{font-size:12px;color:#2563eb;font-weight:700}
    .visuals{display:grid;gap:12px;margin-top:12px}
    .q{border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin:12px 0}
    .opt{display:block;width:100%;text-align:start;margin:6px 0;padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer}
    .opt.ok{background:#dcfce7;border-color:#16a34a;font-weight:700}
    .opt.bad{background:#fee2e2;border-color:#dc2626}
    .hintbtn{background:#f59e0b;color:#0f172a;border:none;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;margin-top:6px}
    .hintbox{margin-top:8px;padding:8px 12px;background:#fef3c7;border-radius:8px;font-size:13px;display:none}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div style="font-size:13px;color:#93c5fd">${escapeHtml([project.subject, project.gradeLevel].filter(Boolean).join(' · ') || 'EduMotion Studio')}</div>
      <h1 style="margin:6px 0">${escapeHtml(project.title)}</h1>
      <p style="margin:0;color:#e2e8f0">${escapeHtml(project.description || '')}</p>
    </div>
    ${objectivesHtml}
    ${scenesHtml}
    ${
      project.lessonSummary
        ? `<div class="card" style="background:#f0fdf4;border-color:#86efac"><h3>${lang === 'ar' ? 'الخلاصة' : 'Lesson Summary'}</h3><p>${escapeHtml(project.lessonSummary)}</p></div>`
        : ''
    }
    <section class="card">
      <h2>${lang === 'ar' ? 'التقييم الذاتي التدريجي' : 'Interactive Self-Assessment'}</h2>
      <div id="quiz-box"></div>
      <div id="final-score" style="font-weight:800;color:#1d4ed8;margin-top:12px"></div>
    </section>
  </div>
  <script>
    const quizzes = ${quizJson};
    const root = document.getElementById('quiz-box');
    const scoreEl = document.getElementById('final-score');
    let score = 0;
    if(!quizzes.length){ root.textContent = '${lang === 'ar' ? 'لا توجد أسئلة مضافة في هذا الدرس بعد.' : 'No quiz questions attached yet.'}'; }
    quizzes.forEach((q, i)=>{
      const box = document.createElement('div'); box.className = 'q';
      const title = document.createElement('div'); title.style.fontWeight = '700'; title.textContent = (i+1)+'. '+q.question;
      box.appendChild(title);
      const opts = (q.options && q.options.length) ? q.options : (q.type==='true_false'?['${lang === 'ar' ? 'صح' : 'True'}','${lang === 'ar' ? 'خطأ' : 'False'}']:[]);
      const exp = document.createElement('div'); exp.className = 'hintbox'; exp.textContent = q.explanation || '';
      opts.forEach((opt)=>{
        const b = document.createElement('button'); b.className='opt'; b.textContent = opt;
        b.onclick = ()=>{
          if(box.dataset.done) return; box.dataset.done='1';
          if(opt.trim()===(q.correctAnswer||'').trim()){ b.classList.add('ok'); score++; } else { b.classList.add('bad'); }
          exp.style.display='block';
          scoreEl.textContent = '${lang === 'ar' ? 'الدرجة:' : 'Score:'} ' + score + ' / ' + quizzes.length;
        };
        box.appendChild(b);
      });
      if(q.stepByStepSolution && q.stepByStepSolution.length){
        let stepCursor = 0;
        const hBtn = document.createElement('button'); hBtn.className='hintbtn';
        hBtn.textContent = '${lang === 'ar' ? 'عرض خطوة حل مساعدة' : 'Show Solution Step'}';
        const hBox = document.createElement('div'); hBox.className='hintbox';
        hBtn.onclick = ()=>{
          if(stepCursor < q.stepByStepSolution.length){
            const line = document.createElement('div');
            line.textContent = '• ' + q.stepByStepSolution[stepCursor++];
            hBox.appendChild(line); hBox.style.display='block';
          }
        };
        box.appendChild(hBtn); box.appendChild(hBox);
      }
      box.appendChild(exp); root.appendChild(box);
    });
  </script>
</body>
</html>`;
}

/**
 * Generates a genuine Microsoft Word (.docx) OOXML educational handout document with
 * Arabic RTL / LTR bidi support, learning objectives, scenes script, equations, data tables, and quizzes.
 */
export async function generateDocxHandout(opts: {
  project: Project;
  lang: AppLanguage;
}): Promise<Uint8Array> {
  const { project, lang } = opts;
  const zip = new JSZip();
  const isRtl = lang === 'ar';

  const makeParagraph = (
    text: string,
    optsP?: { bold?: boolean; sizeHalfPt?: number; colorHex?: string; heading?: boolean }
  ): string => {
    const clean = escapeXml(text);
    const bidiTag = isRtl ? '<w:bidi/>' : '';
    const jcVal = isRtl ? 'right' : 'left';
    const sz = optsP?.sizeHalfPt ?? 24;
    const boldTag = optsP?.bold || optsP?.heading ? '<w:b/><w:bCs/>' : '';
    const colorTag = optsP?.colorHex ? `<w:color w:val="${optsP.colorHex}"/>` : '';
    const rtlRun = isRtl ? '<w:rtl/>' : '';
    return `<w:p>
      <w:pPr>${bidiTag}<w:jc w:val="${jcVal}"/><w:spacing w:before="80" w:after="100"/></w:pPr>
      <w:r>
        <w:rPr>${rtlRun}${boldTag}${colorTag}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>
        <w:t xml:space="preserve">${clean}</w:t>
      </w:r>
    </w:p>`;
  };

  const bodyParts: string[] = [];
  bodyParts.push(
    makeParagraph(project.title, { heading: true, sizeHalfPt: 40, colorHex: '1E3A8A' })
  );
  const meta = [project.subject, project.gradeLevel, project.term].filter(Boolean).join(' · ');
  if (meta) {
    bodyParts.push(makeParagraph(meta, { sizeHalfPt: 22, colorHex: '475569' }));
  }
  if (project.description) {
    bodyParts.push(makeParagraph(project.description, { sizeHalfPt: 24 }));
  }

  if (project.learningObjectives && project.learningObjectives.length > 0) {
    bodyParts.push(
      makeParagraph(lang === 'ar' ? 'الأهداف التعليمية' : 'Learning Objectives', {
        heading: true,
        sizeHalfPt: 30,
        colorHex: '0F766E',
      })
    );
    project.learningObjectives.forEach((obj, idx) => {
      bodyParts.push(makeParagraph(`${idx + 1}. ${obj}`, { sizeHalfPt: 22 }));
    });
  }

  project.scenes.forEach((sc, idx) => {
    bodyParts.push(
      makeParagraph(
        `${lang === 'ar' ? 'المحور' : 'Section'} ${idx + 1}: ${sc.title} (${sanitizeDuration(
          sc.durationSec
        )}s)`,
        { heading: true, sizeHalfPt: 30, colorHex: '1D4ED8' }
      )
    );
    if (sc.narrationText) {
      bodyParts.push(makeParagraph(sc.narrationText, { sizeHalfPt: 24 }));
    }
    if (sc.notes) {
      bodyParts.push(
        makeParagraph(
          `${lang === 'ar' ? 'ملاحظات المعلم:' : 'Instructor Notes:'} ${sc.notes}`,
          { sizeHalfPt: 20, colorHex: '64748B' }
        )
      );
    }
    (sc.chalkboards ?? []).forEach((brd) => {
      bodyParts.push(
        makeParagraph(`■ ${brd.title}`, { bold: true, sizeHalfPt: 22, colorHex: '065F46' })
      );
      brd.equations.forEach((eq) => {
        bodyParts.push(makeParagraph(`  ${eq.text}`, { sizeHalfPt: 22 }));
      });
    });
    (sc.charts ?? []).forEach((ch) => {
      bodyParts.push(
        makeParagraph(`📊 ${ch.title}`, { bold: true, sizeHalfPt: 22, colorHex: '0369A1' })
      );
      ch.categories.forEach((cat, cIdx) => {
        const vals = ch.series
          .map((s) => `${s.name}: ${s.values[cIdx] ?? 0}${ch.unit ?? ''}`)
          .join(' | ');
        bodyParts.push(makeParagraph(`  • ${cat} — ${vals}`, { sizeHalfPt: 20 }));
      });
    });
  });

  if (project.lessonSummary) {
    bodyParts.push(
      makeParagraph(lang === 'ar' ? 'خلاصة الدرس' : 'Lesson Summary', {
        heading: true,
        sizeHalfPt: 28,
        colorHex: '7C2D12',
      })
    );
    bodyParts.push(makeParagraph(project.lessonSummary, { sizeHalfPt: 22 }));
  }

  if (project.quizzes && project.quizzes.length > 0) {
    bodyParts.push(
      makeParagraph(lang === 'ar' ? 'الأسئلة والتقويم' : 'Assessment & Review Questions', {
        heading: true,
        sizeHalfPt: 30,
        colorHex: '4338CA',
      })
    );
    project.quizzes.forEach((q, idx) => {
      bodyParts.push(makeParagraph(`${idx + 1}. ${q.question}`, { bold: true, sizeHalfPt: 24 }));
      if (q.options && q.options.length > 0) {
        bodyParts.push(makeParagraph(`   ${q.options.join('  |  ')}`, { sizeHalfPt: 20 }));
      }
      if (q.correctAnswer) {
        bodyParts.push(
          makeParagraph(
            `   ✓ ${lang === 'ar' ? 'الإجابة:' : 'Answer:'} ${q.correctAnswer}`,
            { sizeHalfPt: 20, colorHex: '047857' }
          )
        );
      }
    });
  }

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
      ${isRtl ? '<w:bidi/>' : ''}
    </w:sectPr>
  </w:body>
</w:document>`
  );

  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Generates an LMS-ready SCORM 1.2 (.zip) package containing imsmanifest.xml and a self-contained
 * interactive HTML5 lesson player that reports completion & raw quiz score via LMSInitialize/LMSSetValue.
 */
export async function generateScorm12Package(opts: {
  project: Project;
  lang: AppLanguage;
}): Promise<Uint8Array> {
  const { project, lang } = opts;
  const zip = new JSZip();
  const baseHtml = generateInteractiveLessonHtml(project, lang);

  const scormHookScript = `
  <script>
    (function(){
      function findApi(win){
        var tries = 0;
        while(win && !win.API && tries < 10){
          if(win.parent && win.parent !== win){ win = win.parent; }
          else if(win.opener){ win = win.opener; }
          else break;
          tries++;
        }
        return win && win.API ? win.API : null;
      }
      var api = findApi(window);
      if(api && typeof api.LMSInitialize === 'function'){
        try {
          api.LMSInitialize('');
          api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
          api.LMSCommit('');
        } catch(e){}
      }
      window.addEventListener('click', function(){
        if(!api) return;
        var el = document.getElementById('final-score');
        if(el && el.textContent){
          var nums = el.textContent.match(/\\d+/g);
          if(nums && nums.length >= 2){
            var pct = Math.round((Number(nums[0]) / Math.max(1, Number(nums[1]))) * 100);
            try {
              api.LMSSetValue('cmi.core.score.raw', String(pct));
              api.LMSSetValue('cmi.core.lesson_status', pct >= 50 ? 'passed' : 'completed');
              api.LMSCommit('');
            } catch(e){}
          }
        }
      });
      window.addEventListener('beforeunload', function(){
        if(api && typeof api.LMSFinish === 'function'){
          try {
            api.LMSSetValue('cmi.core.lesson_status', 'completed');
            api.LMSCommit('');
            api.LMSFinish('');
          } catch(e){}
        }
      });
    })();
  </script>`;

  const scormHtml = baseHtml.replace('</body>', `${scormHookScript}\n</body>`);
  const safeId = project.id.replace(/[^a-zA-Z0-9_-]/g, '_');

  zip.file(
    'imsmanifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="MANIFEST_${escapeXml(safeId)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG_${escapeXml(safeId)}">
    <organization identifier="ORG_${escapeXml(safeId)}">
      <title>${escapeXml(project.title)}</title>
      <item identifier="ITEM_1" identifierref="RES_1" isvisible="true">
        <title>${escapeXml(project.title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_1" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>`
  );

  zip.file('index.html', scormHtml);
  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Packages exported scene frames (PNG or JPG buffers) into a downloadable ZIP bundle.
 */
export async function generateFramesZip(opts: {
  frames: Uint8Array[];
  ext: 'png' | 'jpg';
  baseName: string;
}): Promise<Uint8Array> {
  const zip = new JSZip();
  const folderName = opts.baseName.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'edumotion-frames';
  opts.frames.forEach((bytes, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    zip.file(`${folderName}/scene_${num}.${opts.ext}`, bytes);
  });
  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

