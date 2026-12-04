import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { extractDocumentContent, extractScormPackage } from './importer';

test('extracts slides from real PPTX archive cleanly', async () => {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>مقدمة في الفيزياء</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );
  zip.file(
    'ppt/slides/slide2.xml',
    '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>قانون نيوتن الأول</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  );
  const buf = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await extractDocumentContent('lesson.pptx', buf);
  assert.equal(result.fileType, 'pptx');
  assert.equal(result.sections.length, 2);
  assert.ok(result.extractedText.includes('مقدمة في الفيزياء'));
  assert.ok(result.extractedText.includes('قانون نيوتن الأول'));
});

test('extracts rows from real XLSX archive cleanly', async () => {
  const zip = new JSZip();
  zip.file(
    'xl/sharedStrings.xml',
    '<sst><si><t>الحساب</t></si><si><t>مدين</t></si><si><t>النقدية</t></si></sst>'
  );
  zip.file(
    'xl/worksheets/sheet1.xml',
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>5000</v></c></row></sheetData></worksheet>'
  );
  const buf = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await extractDocumentContent('accounting.xlsx', buf);
  assert.equal(result.fileType, 'xlsx');
  assert.ok(result.sections.length >= 1);
  assert.ok(result.extractedText.includes('الحساب'));
  assert.ok(result.extractedText.includes('النقدية'));
  assert.ok(result.extractedText.includes('5000'));
});

test('rejects unsupported document formats cleanly', async () => {
  await assert.rejects(
    () => extractDocumentContent('archive.exe', Buffer.from('MZ')),
    /غير مدعومة/
  );
});


test('imports SCORM package manifest and extracts SCO text without executing active content', async () => {
  const zip = new JSZip();
  zip.file('imsmanifest.xml', `<?xml version="1.0"?>
    <manifest identifier="course-1" version="1.2">
      <organizations default="ORG1"><organization identifier="ORG1"><title>مقدمة المحاسبة</title><item identifier="ITEM1" identifierref="RES1" /></organization></organizations>
      <resources><resource identifier="RES1" type="webcontent" adlcp:scormtype="sco" href="content/index.html" /></resources>
    </manifest>`);
  zip.file('content/index.html', '<html><head><title>درس القيود</title><script>stealSecrets()</script></head><body><h1>الدرس الأول</h1><p>المدين والدائن</p></body></html>');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await extractDocumentContent('accounting-course.zip', buffer);
  assert.equal(result.fileType, 'scorm');
  assert.equal(result.title, 'مقدمة المحاسبة');
  assert.equal(result.sections.length, 1);
  assert.ok(result.extractedText.includes('المدين والدائن'));
  assert.ok(!result.extractedText.includes('stealSecrets'));
  assert.ok(result.warning?.includes('لم يتم تشغيل JavaScript'));
});

test('rejects ZIP files that are not valid SCORM packages', async () => {
  const zip = new JSZip();
  zip.file('readme.txt', 'not scorm');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => extractDocumentContent('ordinary.zip', buffer), /imsmanifest\.xml/);
});

test('rejects SCORM SCO launch paths that attempt directory traversal', async () => {
  const zip = new JSZip();
  zip.file('imsmanifest.xml', `<?xml version="1.0"?>
    <manifest identifier="unsafe"><organizations><organization><title>درس</title></organization></organizations>
    <resources><resource identifier="R1" type="webcontent" adlcp:scormtype="sco" href="../outside.html" /></resources></manifest>`);
  zip.file('outside.html', '<p>يجب ألا يتم استيراد هذا الملف</p>');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => extractDocumentContent('unsafe-course.zip', buffer), /مسار إطلاق SCO غير آمن/);
});

test('rejects SCORM manifests that reference missing SCO resources', async () => {
  const zip = new JSZip();
  zip.file('imsmanifest.xml', `<?xml version="1.0"?>
    <manifest identifier="missing"><organizations><organization><title>درس</title></organization></organizations>
    <resources><resource identifier="R1" type="webcontent" adlcp:scormtype="sco" href="content/missing.html" /></resources></manifest>`);
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => extractDocumentContent('missing-course.zip', buffer), /المورد.*غير موجود/);
});

test('extractScormPackage parses structured organizations and items tree', async () => {
  const zip = new JSZip();
  zip.file(
    'imsmanifest.xml',
    `<?xml version="1.0"?>
    <manifest identifier="pkg1">
      <metadata><schemaversion>1.2</schemaversion></metadata>
      <organizations default="org1">
        <organization identifier="org1">
          <title>Physics Course</title>
          <item identifier="mod1" identifierref="res1">
            <title>Lesson 1: Motion</title>
          </item>
        </organization>
      </organizations>
      <resources>
        <resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="lesson1/index.html" />
      </resources>
    </manifest>`
  );
  zip.file('lesson1/index.html', '<html><body><h1>Motion</h1><p>Velocity and acceleration.</p></body></html>');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const res = await extractScormPackage('physics.zip', buf);
  assert.equal(res.fileType, 'scorm');
  assert.ok(res.scormManifest);
  assert.equal(res.scormManifest.organizations.length, 1);
  assert.equal(res.scormManifest.organizations[0].items[0].title, 'Lesson 1: Motion');
  assert.equal(res.scormManifest.organizations[0].items[0].launchPath, 'lesson1/index.html');
});
