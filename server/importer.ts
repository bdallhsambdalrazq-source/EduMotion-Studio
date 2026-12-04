import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { extractText } from 'unpdf';
import type {
  ImportedDocumentResult,
  ScormManifestItem,
  ScormManifestOrganization,
  ScormManifestSummary,
  ScormResourceEntry,
} from '../src/types/studio';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}


function xmlAttribute(attrs: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = attrs.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
  return match ? decodeXmlEntities(match[2].trim()) : '';
}

function safeScormResourcePath(value: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent(value); } catch { return null; }
  const normalized = decoded.replace(/\\/g, '/').split(/[?#]/, 1)[0].trim();
  if (!normalized || normalized.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(normalized)) return null;
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '..')) return null;
  const safeSegments = segments.filter((segment) => segment && segment !== '.');
  return safeSegments.length ? safeSegments.join('/') : null;
}

function htmlToPlainText(html: string): string {
  return decodeXmlEntities(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|td|th)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' '))
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}


function parseScormItemTree(xmlFragment: string, resourceHrefById: Map<string, string>): ScormManifestItem[] {
  const items: ScormManifestItem[] = [];
  // Simple balanced stack parser for nested <item> elements in SCORM manifests
  const tokenRe = /<(\/?)(item|title)\b([^>]*)>/gi;
  const stack: Array<{ item: ScormManifestItem; readingTitle: boolean }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(xmlFragment)) !== null) {
    const isClose = match[1] === '/';
    const tag = match[2].toLowerCase();
    const attrs = match[3] || '';

    if (tag === 'title') {
      if (!isClose && stack.length > 0) {
        stack[stack.length - 1].readingTitle = true;
        lastIndex = tokenRe.lastIndex;
      } else if (isClose && stack.length > 0 && stack[stack.length - 1].readingTitle) {
        const rawTitle = xmlFragment.slice(lastIndex, match.index).replace(/<[^>]+>/g, '');
        if (!stack[stack.length - 1].item.title) {
          stack[stack.length - 1].item.title = decodeXmlEntities(rawTitle).trim();
        }
        stack[stack.length - 1].readingTitle = false;
      }
      continue;
    }

    if (tag === 'item') {
      if (!isClose) {
        const id = xmlAttribute(attrs, 'identifier') || `item_${items.length + 1}`;
        const identifierRef = xmlAttribute(attrs, 'identifierref') || undefined;
        const rawLaunch = identifierRef ? resourceHrefById.get(identifierRef) : undefined;
        const item: ScormManifestItem = {
          id,
          title: '',
          identifierRef,
          launchPath: rawLaunch,
          children: [],
        };
        if (attrs.trim().endsWith('/')) {
          if (stack.length > 0) stack[stack.length - 1].item.children.push(item);
          else items.push(item);
        } else {
          stack.push({ item, readingTitle: false });
        }
      } else if (stack.length > 0) {
        const finished = stack.pop()!.item;
        if (!finished.title) finished.title = finished.id;
        if (stack.length > 0) stack[stack.length - 1].item.children.push(finished);
        else items.push(finished);
      }
    }
  }
  while (stack.length > 0) {
    const leftover = stack.pop()!.item;
    if (!leftover.title) leftover.title = leftover.id;
    if (stack.length > 0) stack[stack.length - 1].item.children.push(leftover);
    else items.push(leftover);
  }
  return items;
}

function buildScormManifestSummary(
  manifest: string,
  title: string,
  resourceBlocks: Array<{ attrs: string; body: string }>,
  launchPaths: string[]
): ScormManifestSummary {
  const versionMatch = manifest.match(/<schemaversion[^>]*>([\s\S]*?)<\/schemaversion>/i);
  const version = versionMatch ? decodeXmlEntities(versionMatch[1].replace(/<[^>]+>/g, '').trim()) : '1.2';

  const resources: ScormResourceEntry[] = [];
  const resourceHrefById = new Map<string, string>();
  for (const rb of resourceBlocks) {
    const id = xmlAttribute(rb.attrs, 'identifier');
    const type = xmlAttribute(rb.attrs, 'type') || 'webcontent';
    const rawScormType = (xmlAttribute(rb.attrs, 'adlcp:scormtype') || xmlAttribute(rb.attrs, 'scormtype')).toLowerCase();
    const scormType: ScormResourceEntry['scormType'] =
      rawScormType === 'sco' ? 'sco' : rawScormType === 'asset' ? 'asset' : 'other';
    const rawHref = xmlAttribute(rb.attrs, 'href');
    const safeHref = rawHref ? safeScormResourcePath(rawHref) || '' : '';
    if (id) {
      if (safeHref) resourceHrefById.set(id, safeHref);
      resources.push({ id, type, scormType, href: safeHref });
    }
  }

  const organizations: ScormManifestOrganization[] = [];
  const orgMatches = [...manifest.matchAll(/<organization\b([^>]*)>([\s\S]*?)<\/organization>/gi)];
  for (let i = 0; i < orgMatches.length; i += 1) {
    const attrs = orgMatches[i][1] || '';
    const body = orgMatches[i][2] || '';
    const orgId = xmlAttribute(attrs, 'identifier') || `org_${i + 1}`;
    const orgTitleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const orgTitle = orgTitleMatch
      ? decodeXmlEntities(orgTitleMatch[1].replace(/<[^>]+>/g, '').trim())
      : title || orgId;
    organizations.push({
      id: orgId,
      title: orgTitle,
      items: parseScormItemTree(body, resourceHrefById),
    });
  }

  return {
    title: title || organizations[0]?.title || 'SCORM Package',
    version,
    organizations,
    resources,
    defaultLaunchPath: launchPaths[0] || resources.find((r) => r.href)?.href,
  };
}

export async function extractScormPackage(originalName: string, buffer: Buffer): Promise<ImportedDocumentResult> {
  if (buffer.length > 25 * 1024 * 1024) throw new Error('حزمة SCORM أكبر من الحد المسموح (25 ميجابايت).');
  // Verify CRCs before trusting archive contents; imported packages are untrusted input.
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true, createFolders: false });
  const allEntries = Object.values(zip.files) as any[];
  const entries = allEntries.filter((entry) => !entry.dir);
  if (entries.length > 2000) throw new Error('حزمة SCORM تحتوي عدد ملفات يتجاوز الحد الآمن.');

  // Reject traversal, absolute paths, drive paths, NULs and duplicate normalized names.
  // JSZip sanitizes some paths on load, so inspect unsafeOriginalName when available.
  const seenPaths = new Set<string>();
  for (const entry of allEntries) {
    const originalPath = String(entry.unsafeOriginalName ?? entry.name ?? '');
    const normalizedPath = originalPath.replace(/\\/g, '/');
    if (!normalizedPath || normalizedPath.includes('\0') || normalizedPath.startsWith('/') || /^[a-z]:/i.test(normalizedPath) || normalizedPath.split('/').some((part: string) => part === '..')) {
      throw new Error('حزمة SCORM تحتوي على مسار ملف غير آمن.');
    }
    const canonicalPath = normalizedPath.replace(/\/{2,}/g, '/').replace(/^\.\//, '').toLowerCase();
    if (seenPaths.has(canonicalPath)) throw new Error('حزمة SCORM تحتوي على أسماء ملفات مكررة أو متعارضة.');
    seenPaths.add(canonicalPath);
    const unixMode = typeof entry.unixPermissions === 'number' ? entry.unixPermissions & 0o170000 : 0;
    if (unixMode === 0o120000) throw new Error('حزمة SCORM تحتوي على رابط رمزي غير مسموح.');
  }
  const totalUncompressed = entries.reduce((sum, entry) => sum + Number((entry as any)._data?.uncompressedSize ?? 0), 0);
  if (entries.some((entry) => Number((entry as any)._data?.uncompressedSize ?? 0) > 50 * 1024 * 1024)) {
    throw new Error('أحد ملفات حزمة SCORM يتجاوز الحد الآمن لحجم الملف الواحد.');
  }
  if (totalUncompressed > 150 * 1024 * 1024) throw new Error('الحجم بعد فك ضغط حزمة SCORM يتجاوز 150 ميجابايت.');

  const manifestEntry = entries.find((entry) => entry.name.toLowerCase() === 'imsmanifest.xml');
  if (!manifestEntry) throw new Error('ملف ZIP ليس حزمة SCORM صالحة: ملف imsmanifest.xml غير موجود في الجذر.');
  if (Number((manifestEntry as any)._data?.uncompressedSize ?? 0) > 2 * 1024 * 1024) {
    throw new Error('ملف imsmanifest.xml أكبر من الحد المسموح.');
  }
  const manifest = await manifestEntry.async('string');
  if (manifest.length > 2 * 1024 * 1024) throw new Error('ملف imsmanifest.xml أكبر من الحد المسموح.');
  if (!/<manifest\b/i.test(manifest) || !/<resources\b/i.test(manifest) || !/<organizations\b/i.test(manifest)) {
    throw new Error('ملف imsmanifest.xml غير مكتمل أو غير متوافق مع بنية SCORM.');
  }

  const manifestTitle = manifest.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = manifestTitle ? decodeXmlEntities(manifestTitle.replace(/<[^>]+>/g, '').trim()) : '';
  const resourceBlocks = [...manifest.matchAll(/<resource\b([^>]*?)(?:\/>|>([\s\S]*?)<\/resource>)/gi)];
  const scoResources = resourceBlocks
    .map((match) => ({ attrs: match[1], body: match[2] ?? '' }))
    .filter((resource) => /(?:^|\s)(?:adlcp:)?scormtype\s*=\s*(["'])sco\1/i.test(resource.attrs));
  const launchPaths = scoResources.map((resource) => {
    const rawHref = xmlAttribute(resource.attrs, 'href');
    const safePath = safeScormResourcePath(rawHref);
    if (!safePath) throw new Error('ملف manifest يحتوي على مسار إطلاق SCO غير آمن أو فارغ.');
    if (!zip.file(safePath)) throw new Error(`المورد المشار إليه غير موجود في حزمة SCORM: ${safePath}`);
    return safePath;
  });

  const candidates = launchPaths.length
    ? launchPaths
    : entries.map((entry) => entry.name).filter((name) => /\.(?:html?|xhtml)$/i.test(name) && safeScormResourcePath(name));
  const uniquePaths = [...new Set(candidates)].slice(0, 30);
  const sections: Array<{ title: string; text: string }> = [];
  let extractedBytes = 0;
  let remainingTextChars = 500_000;
  for (const resourcePath of uniquePaths) {
    const entry = zip.file(resourcePath);
    if (!entry || entry.dir) continue;
    const size = Number((entry as any)._data?.uncompressedSize ?? 0);
    if (size > 5 * 1024 * 1024) continue;
    const content = await entry.async('string');
    extractedBytes += Buffer.byteLength(content, 'utf8');
    if (content.length > 5 * 1024 * 1024 || extractedBytes > 150 * 1024 * 1024) continue;
    const text = /\.(?:html?|xhtml)$/i.test(resourcePath) ? htmlToPlainText(content) : content.trim();
    if (text && remainingTextChars > 0) {
      const limitedText = text.slice(0, Math.min(60_000, remainingTextChars));
      sections.push({ title: resourcePath.split('/').pop() || resourcePath, text: limitedText });
      remainingTextChars -= limitedText.length;
    }
  }
  if (!sections.length) throw new Error('حزمة SCORM صالحة بنيويًا، لكن لم يتم العثور على صفحات HTML تعليمية قابلة للقراءة.');

  const scormManifest = buildScormManifestSummary(
    manifest,
    title,
    resourceBlocks.map((m) => ({ attrs: m[1], body: m[2] ?? '' })),
    launchPaths
  );

  return {
    fileName: originalName,
    title: title || undefined,
    fileType: 'scorm',
    extractedText: sections.map((section) => `## ${section.title}\n${section.text}`).join('\n\n').slice(0, 500_000),
    sections,
    scormManifest,
    warning: 'تم استيراد النصوص القابلة للقراءة وهيكل SCORM. لم يتم تشغيل JavaScript أثناء الاستيراد (يتاح التشغيل فقط داخل المشغل المعزول).',
  };
}

export async function extractScormPackageToDir(
  originalName: string,
  buffer: Buffer,
  targetDir: string
): Promise<{ imported: ImportedDocumentResult; extractedFiles: number }> {
  const imported = await extractScormPackage(originalName, buffer);
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true, createFolders: false });
  const resolvedRoot = path.resolve(targetDir);
  fs.mkdirSync(resolvedRoot, { recursive: true });

  let extractedFiles = 0;
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    const safeRel = safeScormResourcePath(String(entry.unsafeOriginalName ?? entry.name ?? ''));
    if (!safeRel) continue;
    const unixMode = typeof entry.unixPermissions === 'number' ? entry.unixPermissions & 0o170000 : 0;
    if (unixMode === 0o120000) continue;
    const destPath = path.resolve(resolvedRoot, safeRel);
    if (!destPath.startsWith(resolvedRoot + path.sep)) {
      throw new Error('محاولة كتابة خارج مجلد حزمة SCORM.');
    }
    const fileBuf = await entry.async('nodebuffer');
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, fileBuf);
    extractedFiles += 1;
  }

  return { imported, extractedFiles };
}

function extractPptxSlideNumber(filePath: string): number {
  const match = filePath.match(/slide(\d+)\.xml$/i);
  return match ? Number(match[1]) : 0;
}

export async function extractDocumentContent(
  originalName: string,
  buffer: Buffer
): Promise<ImportedDocumentResult> {
  const lower = originalName.toLowerCase();

  if (lower.endsWith('.zip') || lower.endsWith('.scorm')) {
    return extractScormPackage(originalName, buffer);
  }

  if (lower.endsWith('.pdf')) {
    const uint8 = new Uint8Array(buffer);
    const result = await extractText(uint8, { mergePages: false });
    const rawPages = result.text as string | string[];
    const pages: string[] = Array.isArray(rawPages)
      ? rawPages.map((p: string) => String(p).trim())
      : [String(rawPages || '').trim()];

    const sections = pages
      .map((text, idx) => ({
        title: `صفحة ${idx + 1}`,
        text,
      }))
      .filter((s) => s.text.length > 0);

    const joined = sections.map((s) => s.text).join('\n\n').trim();
    return {
      fileName: originalName,
      fileType: 'pdf',
      extractedText: joined,
      sections,
      warning:
        joined.length === 0
          ? 'ملف PDF لا يحتوي على طبقة نصية قابلة للاستخراج (قد يكون مصوّرًا/ممسوحًا ضوئيًا). يمكنك فتحه في «استوديو PDF والمذكرات» واستخدام استخراج النصوص OCR.'
          : undefined,
    };
  }

  if (lower.endsWith('.docx')) {
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || '').trim();
    const paragraphs: string[] = text
      .split(/\n{2,}/)
      .map((p: string) => p.trim())
      .filter(Boolean);

    const sections = paragraphs.map((p: string, idx: number) => ({
      title: `فقرة ${idx + 1}`,
      text: p,
    }));

    return {
      fileName: originalName,
      fileType: 'docx',
      extractedText: text,
      sections,
      warning:
        text.length === 0 ? 'لم يتم العثور على نص داخل مستند Word.' : undefined,
    };
  }

  if (lower.endsWith('.pptx')) {
    const zip = await JSZip.loadAsync(buffer);
    const slidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => extractPptxSlideNumber(a) - extractPptxSlideNumber(b));

    const sections: Array<{ title: string; text: string }> = [];

    for (let i = 0; i < slidePaths.length; i += 1) {
      const xml = await zip.files[slidePaths[i]].async('string');
      const matches = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)];
      const slideText = matches
        .map((m) => decodeXmlEntities(m[1]).trim())
        .filter(Boolean)
        .join(' ')
        .trim();

      if (slideText) {
        sections.push({
          title: `شريحة ${i + 1}`,
          text: slideText,
        });
      }
    }

    const joined = sections.map((s) => `${s.title}: ${s.text}`).join('\n\n');
    return {
      fileName: originalName,
      fileType: 'pptx',
      extractedText: joined,
      sections,
      warning:
        sections.length === 0
          ? 'لم يتم العثور على نصوص داخل شرائح PowerPoint.'
          : undefined,
    };
  }

  if (lower.endsWith('.xlsx')) {
    const zip = await JSZip.loadAsync(buffer);
    const sharedStrings: string[] = [];
    const ssFile = zip.file('xl/sharedStrings.xml');
    if (ssFile) {
      const ssXml = await ssFile.async('string');
      const siMatches = [...ssXml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)];
      for (const si of siMatches) {
        const textParts = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) =>
          decodeXmlEntities(t[1])
        );
        sharedStrings.push(textParts.join(''));
      }
    }

    const sheetNames: string[] = [];
    const wbFile = zip.file('xl/workbook.xml');
    if (wbFile) {
      const wbXml = await wbFile.async('string');
      const sheetTags = [...wbXml.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*\/>/g)];
      for (const sTag of sheetTags) {
        sheetNames.push(decodeXmlEntities(sTag[1]));
      }
    }

    const sheetPaths = Object.keys(zip.files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
        const nb = Number(b.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
        return na - nb;
      });

    const sections: Array<{ title: string; text: string }> = [];
    const tables: Array<{ title: string; headers: string[]; rows: string[][] }> = [];

    const colLettersToIndex = (colRef: string): number => {
      let col = 0;
      for (let i = 0; i < colRef.length; i += 1) {
        col = col * 26 + (colRef.charCodeAt(i) - 64);
      }
      return Math.max(0, col - 1);
    };

    for (let sIdx = 0; sIdx < sheetPaths.length; sIdx += 1) {
      const sheetXml = await zip.files[sheetPaths[sIdx]].async('string');
      const title = sheetNames[sIdx] || `ورقة ${sIdx + 1}`;
      const rowMatches = [...sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)];
      const parsedRows: string[][] = [];

      for (const rMatch of rowMatches) {
        const cells = [...rMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)];
        const rowArr: string[] = [];
        for (const cMatch of cells) {
          const attrs = cMatch[1];
          const body = cMatch[2];
          const refMatch = attrs.match(/r="([A-Z]+)\d+"/i);
          const typeMatch = attrs.match(/t="([^"]+)"/i);
          const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : rowArr.length;
          let value = '';
          if (typeMatch?.[1] === 's') {
            const vMatch = body.match(/<v[^>]*>([\s\S]*?)<\/v>/);
            const idx = Number(vMatch?.[1] ?? -1);
            value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
          } else if (typeMatch?.[1] === 'inlineStr') {
            value = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
              .map((m) => decodeXmlEntities(m[1]))
              .join('');
          } else {
            const vMatch = body.match(/<v[^>]*>([\s\S]*?)<\/v>/);
            value = vMatch ? decodeXmlEntities(vMatch[1]) : '';
          }
          while (rowArr.length <= colIdx) rowArr.push('');
          rowArr[colIdx] = value.trim();
        }
        if (rowArr.some((c) => c.length > 0)) {
          parsedRows.push(rowArr);
        }
      }

      if (parsedRows.length > 0) {
        const maxCols = Math.max(...parsedRows.map((r) => r.length));
        const normalizedRows = parsedRows.map((r) => {
          const padded = [...r];
          while (padded.length < maxCols) padded.push('');
          return padded;
        });
        const headers = normalizedRows[0];
        const dataRows = normalizedRows.slice(1);
        tables.push({ title, headers, rows: dataRows });
        const textBlock = normalizedRows.map((r) => r.join(' | ')).join('\n');
        sections.push({ title, text: textBlock });
      }
    }

    const joined = sections.map((s) => `## ${s.title}\n${s.text}`).join('\n\n').trim();
    return {
      fileName: originalName,
      fileType: 'xlsx',
      extractedText: joined,
      sections,
      tables,
      warning:
        sections.length === 0
          ? 'لم يتم العثور على خلايا بيانات في ملف Excel.'
          : undefined,
    };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.srt') || lower.endsWith('.vtt')) {
    const fileType = lower.endsWith('.srt')
      ? 'srt'
      : lower.endsWith('.vtt')
      ? 'vtt'
      : 'txt';
    const text = buffer.toString('utf8').trim();
    return {
      fileName: originalName,
      fileType,
      extractedText: text,
      sections: text ? [{ title: originalName, text }] : [],
    };
  }

  throw new Error(
    'صيغة الملف غير مدعومة للاستخراج النصي. الصيغ المدعومة: PDF, DOCX, PPTX, XLSX, SRT, VTT, TXT.'
  );
}
