import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  generateDocxHandout,
  generateFramesZip,
  generateInteractiveLessonHtml,
  generatePdfFromJpegPages,
  generatePptxDeck,
  generateScorm12Package,
} from './multiFormatExporter';
import { createDefaultScene, generateId } from './studioLogic';
import type { Project } from '../types/studio';

function makeTestProject(): Project {
  const now = new Date().toISOString();
  return {
    id: generateId('proj'),
    title: 'درس الجبر التفاعلي',
    description: 'ملخص شامل',
    language: 'ar',
    aspectRatio: '16:9',
    createdAt: now,
    updatedAt: now,
    scenes: [createDefaultScene(0)],
  };
}

test('generates a PDF.js-readable multi-page PDF embedding JPEG XObjects', async () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const pdfBytes = generatePdfFromJpegPages(
    [
      { jpegBytes: fakeJpeg, width: 1280, height: 720 },
      { jpegBytes: fakeJpeg, width: 1280, height: 720 },
    ],
    { title: 'Arabic Handout' }
  );
  const text = Buffer.from(pdfBytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('%%EOF'));

  const { getDocumentProxy } = await import('unpdf');
  const parsedPdf = await getDocumentProxy(pdfBytes);
  assert.equal(parsedPdf.numPages, 2);
});

test('generates valid OOXML PPTX, DOCX, SCORM 1.2 ZIP, Frames ZIP, and Interactive HTML5', async () => {
  const project = makeTestProject();
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

  const pptxBytes = await generatePptxDeck({
    project,
    slideJpegs: [fakeJpeg],
    lang: 'ar',
  });
  const pptxZip = await JSZip.loadAsync(pptxBytes);
  assert.ok(pptxZip.file('ppt/presentation.xml'));
  assert.ok(pptxZip.file('ppt/slides/slide1.xml'));
  assert.ok(pptxZip.file('ppt/notesSlides/notesSlide1.xml'));

  const docxBytes = await generateDocxHandout({ project, lang: 'ar' });
  const docxZip = await JSZip.loadAsync(docxBytes);
  const docXml = await docxZip.file('word/document.xml')?.async('string');
  assert.ok(docXml?.includes('درس الجبر التفاعلي'));
  assert.ok(docXml?.includes('<w:bidi/>'));

  const scormBytes = await generateScorm12Package({ project, lang: 'ar' });
  const scormZip = await JSZip.loadAsync(scormBytes);
  const manifest = await scormZip.file('imsmanifest.xml')?.async('string');
  const indexHtml = await scormZip.file('index.html')?.async('string');
  assert.ok(manifest?.includes('ADL SCORM'));
  assert.ok(indexHtml?.includes('LMSInitialize'));

  const framesZipBytes = await generateFramesZip({
    frames: [fakeJpeg, fakeJpeg],
    ext: 'jpg',
    baseName: 'algebra',
  });
  const framesZip = await JSZip.loadAsync(framesZipBytes);
  assert.ok(framesZip.file('algebra/scene_001.jpg'));
  assert.ok(framesZip.file('algebra/scene_002.jpg'));

  const html = generateInteractiveLessonHtml(project, 'ar');
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('درس الجبر التفاعلي'));
});
