# تقرير الأمان الشامل — EduMotion Studio 1.0.0

## 1. ضوابط Electron وسطح المكتب
- **`contextIsolation: true`**, **`nodeIntegration: false`**, **`sandbox: true`** مفعّلة في `electron/main.ts`.
- **`preload.ts`** يستخدم `contextBridge` لكشف واجهة محدودة فقط.
- **التحقق من مصدر IPC**: رفض أي طلب IPC لا يأتي من نافذة التطبيق الرئيسية أو من `http://127.0.0.1:<port>`.
- **منع التنقل الخارجي**: الروابط الخارجية تُفتح في متصفح النظام بدل تحميلها داخل نافذة Electron.
- **تقييد الاستماع**: الخادم المحلي يربط نفسه بـ `127.0.0.1` في وضع سطح المكتب.

## 2. أمان استيراد الملفات وZIP وSCORM
- **التحقق من CRC32**: `JSZip.loadAsync(buffer, { checkCRC32: true })` في `server/importer.ts` و`server/storage.ts`.
- **منع Path Traversal والروابط الرمزية**: فحص `unsafeOriginalName` ورفض `..` والمسارات المطلقة و`\0` وأحرف محركات الأقراص و`0o120000` (symlinks)، مع فحص `resolveConfinedPath`.
- **حماية ZIP Bomb**: حدود قصوى صارمة (25 MB لحزمة SCORM، 2000 ملف، 50 MB للملف الواحد، 150 MB إجمالي بعد فك الضغط).
- **عزل مشغل SCORM**: تشغيل الحزم داخل `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` مع ترويسات `X-Content-Type-Options: nosniff` و`Content-Security-Policy: ... form-action 'none'; frame-ancestors 'self';`.

## 3. حماية SSRF ومفاتيح API والبيانات المحلية
- **مفاتيح API**: لا توجد أي مفاتيح أو أسرار مضمنة في الكود؛ في Electron تُشفّر عبر `safeStorage` وتُدفع إلى الخادم برمز جلسة داخلي (`x-edumotion-internal-token` مع `crypto.timingSafeEqual`).
- **حماية SSRF**: التحقق من عناوين مزودي الذكاء الاصطناعي (مثل `OPENAI_COMPAT_BASE_URL` وروابط الفيديو) ومنع عناوين metadata السحابية (`169.254.169.254`).
- **الحفظ الذري والنسخ الاحتياطي**: الكتابة الذرية عبر ملفات مؤقتة وإعادة التسمية، مع staging وrollback عند استعادة النسخ الاحتياطية في `electron/updaterLogic.ts`.
