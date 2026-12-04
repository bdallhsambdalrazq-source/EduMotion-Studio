import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const errors = [];
const warnings = [];
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
const builder = read('electron-builder.yml');
const main = read('electron/main.ts');
const serverSource = read('server.ts');
const preload = read('electron/preload.ts');
const runtime = read('src/utils/studioLogic.ts');
const updater = read('electron/updaterLogic.ts');
const exportValidation = read('server/exportValidation.ts');
const importer = read('server/importer.ts');
const pdfStudio = read('src/components/PdfWorkbookStudioModal.tsx');
const workbookTypes = read('src/types/studio.ts');
const assetsLibrary = read('src/components/AssetsLibraryModal.tsx');
const storage = read('server/storage.ts');
const windowsReleaseScript = read('scripts/verify-and-build-windows.ps1');

function requireCheck(condition, message) {
  if (!condition) errors.push(message);
  else console.log(`PASS  ${message}`);
}

const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const runtimeVersion = runtime.match(/STUDIO_VERSION\s*=\s*['"]([^'"]+)['"]/i)?.[1] ?? '';

requireCheck(typeof pkg.version === 'string' && semver.test(pkg.version), 'package.json يحتوي إصدار Semantic Version صالحًا');
requireCheck(runtimeVersion === pkg.version, 'إصدار التطبيق وقت التشغيل مطابق لإصدار الحزمة');
requireCheck(pkg.packageManager === 'npm@10.9.2', 'مدير الحزم وإصداره مثبتان بوضوح على npm');
requireCheck(
  /^\s*publish:\s*\r?\n\s*-\s*provider:\s*generic\s*\r?\n\s*url:\s*https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/releases\/latest\/download\s*\r?\n\s*channel:\s*latest/im.test(builder),
  'قناة تحديثات Electron تشير إلى تنزيلات GitHub Releases عبر HTTPS'
);
requireCheck(
  /\$githubAssetName\s*=\s*\$installerName\s*-replace\s*'\\s\+'\s*,\s*'\.'/m.test(windowsReleaseScript) &&
    /\$updateMetadataText\s*=\s*\$updateMetadataText\.Replace\(\$installerName,\s*\$githubAssetName\)/.test(windowsReleaseScript) &&
    /\$pathPattern/.test(windowsReleaseScript),
  'بيانات التحديث تطابق أسماء ملفات الإصدار بعد تطبيع GitHub'
);
requireCheck(pkg.scripts?.test?.includes('src/utils/*.test.ts') && pkg.scripts?.test?.includes('server/*.test.ts') && pkg.scripts?.test?.includes('electron/*.test.ts'), 'أمر الاختبارات يشمل اختبارات الواجهة والخادم وElectron');
requireCheck(pkg.scripts?.verify?.includes('npm run audit:release') && pkg.scripts?.verify?.includes('npm test') && pkg.scripts?.verify?.includes('npm run build:desktop'), 'أمر verify يشمل التدقيق والاختبارات وبناء سطح المكتب');
requireCheck(pkg.dependencies?.['ffmpeg-static'], 'ffmpeg-static مُعلن ضمن الاعتماديات');
requireCheck(/contextIsolation:\s*true/.test(main), 'Electron contextIsolation مفعّل');
requireCheck(/nodeIntegration:\s*false/.test(main), 'Electron nodeIntegration معطّل');
requireCheck(/sandbox:\s*true/.test(main), 'Electron sandbox مفعّل');
requireCheck(/setWindowOpenHandler/.test(main) && /will-navigate/.test(main), 'التعامل مع النوافذ والتنقل الخارجي موجود');
requireCheck(/contextBridge\.exposeInMainWorld/.test(preload), 'واجهة preload تستخدم contextBridge');
requireCheck(/!data\/\*\*/.test(builder), 'بيانات المشاريع المحلية مستبعدة من حزمة التثبيت');
requireCheck(/!\*\*\/\.env/.test(builder) && /!\*\*\/\.env\.\*/.test(builder), 'ملفات الأسرار و.env مستبعدة من حزمة التثبيت');
requireCheck(/deleteAppDataOnUninstall:\s*false/.test(builder), 'إزالة البرنامج لا تحذف بيانات المستخدم تلقائيًا');
requireCheck(/manifest\.json/.test(updater) && /info\.id !== backupId/.test(updater) && /backup data folder is missing/.test(updater), 'استعادة النسخ الاحتياطية تتحقق من manifest ومجلد البيانات');
requireCheck(/restore-rollback/.test(updater) && /rollback/.test(updater), 'استعادة النسخ الاحتياطية تستخدم staging ومحاولة rollback');
requireCheck(/MAX_DIMENSION\s*=\s*3840/.test(exportValidation) && /MAX_TOTAL_FRAMES\s*=\s*200_000/.test(exportValidation) && /fps < 12/.test(exportValidation), 'تصدير الفيديو يفرض حدود الدقة ومعدل الإطارات والمدة');
requireCheck(pkg.scripts?.test?.includes('server/*.test.ts'), 'اختبارات التحقق والتصدير مضافة إلى مجموعة اختبارات الخادم');
requireCheck(/extractScormPackage/.test(importer) && /imsmanifest\.xml/.test(importer) && /لم يتم تشغيل JavaScript/.test(importer), 'استيراد SCORM يتحقق من manifest ولا ينفذ محتوى الحزمة');
requireCheck(/'openrouter'/.test(read('server/providers/types.ts')) && /openrouterAdapter/.test(read('server/providers/registry.ts')) && /ollamaAdapter/.test(read('server/providers/registry.ts')), 'OpenRouter وOllama مدمجان في مركز مزودي الذكاء الاصطناعي');
requireCheck(/kind === 'image'/.test(pdfStudio) && /kind === 'table'/.test(pdfStudio) && /addBlankWorkbookPage/.test(pdfStudio) && /imageDataUrl/.test(workbookTypes), 'استوديو PDF يدعم الصفحات الجديدة والصور والجداول والتعليقات');
requireCheck(/readReusableLibraryAssets/.test(storage) && /saveReusableLibraryAsset/.test(storage) && /deleteReusableLibraryAsset/.test(storage) && /my-assets/.test(assetsLibrary), 'مكتبة الأصول المخصصة مشتركة بين مشروعات الجهاز وتدعم الرفع والحذف وإعادة الاستخدام');
requireCheck(/\/api\/library\/assets/.test(serverSource) && /\/api\/library\/assets\/:assetId\/file/.test(serverSource), 'واجهات API لمكتبة الأصول متاحة للقائمة والرفع والمعاينة والحذف');

const forbiddenNames = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', 'dist-electron', 'release', 'build-logs'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/^\.env(?:\.|$)/i.test(entry.name) && entry.name !== '.env.example') forbiddenNames.push(path.relative(root, full));
  }
}
walk(root);
requireCheck(forbiddenNames.length === 0, forbiddenNames.length ? `ملفات بيئة محتملة يجب مراجعتها: ${forbiddenNames.join(', ')}` : 'لا توجد ملفات .env فعلية ضمن المصدر');

if (builder.includes('YOUR-REAL-UPDATE-HOST')) {
  warnings.push('راجع إعداد التحديث: يجب نشر عنوان HTTPS حقيقي قبل تفعيل التحديث التلقائي.');
}
if (!pkg.build?.win?.certificateFile && !/certificateFile/.test(builder)) {
  warnings.push('لا يوجد إعداد توقيع رقمي؛ قد يعرض Windows تحذير ناشر غير معروف.');
}

console.log('\n--- Release audit summary ---');
console.log(`Errors: ${errors.length}`);
console.log(`Warnings: ${warnings.length}`);
for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`FAIL  ${error}`);
if (errors.length) process.exit(1);
console.log('Static release audit passed. This is not a runtime or Windows installer test.');
