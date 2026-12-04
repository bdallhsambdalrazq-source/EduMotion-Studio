# EduMotion Studio v0.8.0 — سجل المراجعة الهندسية والوظيفية والمعمارية
*(Manual-First Global Educational & Training Authoring Studio)*

---

## 1. ملخص تنفيذي وتقييم الجاهزية

هذا المستند سجل مراجعة تراكمي للمشروع؛ يجب إعادة تشغيل الاختبارات بعد كل تعديل، ولا يُعد وجود ميزة في قائمة الميزات إثباتًا لاختبارها في كل بيئة. تمت مراجعة بنية مشروع **EduMotion Studio** وملفاته (الواجهة، المحركات، الخادم المحلي، وطبقة Electron لسطح المكتب)، واستكمال البنية لتصبح **استوديو تأليف وتصميم تعليمي يدوي بالأساس (Manual-First & Offline-First)** مع ذكاء اصطناعي اختياري تمامًا وتصدير متعدد الصيغ، مع الحفاظ الكامل على المشاريع والملفات السابقة دون أي حذف أو تخريب.

### القيود البيئية الصريحة (بيئة Linux مقابل Windows `.exe`)
* **حالة إعادة التحقق الحالية:** لا توجد `node_modules` داخل حزمة المصدر. محاولة `npm install` انتهت بمهلة زمنية، لذلك لم يُنفذ بناء Vite/Electron القياسي.
* **نتائج تحقق فعلية:** 24 فحصًا ثابتًا ناجحًا دون أخطاء (تحذير توقيع Windows واحد)، و90 اختبارًا عبر محمّل TypeScript معزول دون فشل أو تخطٍ، وفحص صياغة 100 ملف TS/TSX دون أخطاء. راجع `TEST-REPORT-0.8.0-AR.md` لتفاصيل بدائل الاعتماديات وحدود هذه النتائج.
* **فحص الأنواع:** اجتازت وحدات المزودين والتحقق من التصدير والاستيراد ومنطق التحديث والمذكرات فحصًا انتقائيًا؛ أما `npm run typecheck` الكامل و`npm run electron:typecheck` فلم يكتملَا بسبب الاعتماديات المفقودة.
* **مثبّت Windows:** لم يُبنَ أو يُشغّل `EduMotion Studio Setup.exe` في بيئة المراجعة الحالية. توجد بوابة بناء آلية في `scripts/verify-and-build-windows.ps1` لتشغيل الفحوصات والاختبارات والبناء على Windows 10/11.

---

## 2. جدول المراجعة الوظيفية الشاملة (Feature Audit Matrix)

> التصنيف الصادق للحالة الهندسية لكل وحدة:
> - **Working (يعمل فعليًا):** منفّذ بالكامل وله واجهة مربوطة ومنطق واختبارات أو تحقق عملي.
> - **Partial (جزئي / مشروط ببيئة خارجية):** المنطق والواجهة يعملان، لكن التنفيذ الكامل يعتمد على بيئة خارجية مثل نظام Windows أو مفتاح Gemini API.
> - **Missing (غير موجود محليًا):** غير متوفر في بيئة الحاوية الحالية (يُوضح البديل أو شرط التشغيل).

| القسم / الميزة | الحالة | الملفات المسؤولة | الملاحظات والتفاصيل الهندسية |
| :--- | :--- | :--- | :--- |
| **1. إنشاء مشروع فارغ والعمل اليدوي بدون AI** | **Working** | `ProjectsDashboard.tsx`, `SceneEditorWorkspace.tsx`, `server/storage.ts` | زر مستقل «مشروع فارغ من الصفر»؛ محرر كامل للشرائح، النصوص، الأشكال، التوقيت، والحركات دون الحاجة إلى إنترنت أو AI. |
| **2. محرر المسرح والـ Snap Grid وتغيير الحجم** | **Working** | `StagePreview.tsx`, `SceneEditorWorkspace.tsx`, `animationEngine.ts` | سحب مباشر لجميع العناصر والرسوم والخرائط والمحاكاة والمخططات والسبورات، مقابض تحجيم زاوية، شبكة محاذاة قابلة للتفعيل، واختصار `Delete` وتكرار المشاهد. |
| **3. الخط الزمني متعدد المسارات (Multi-Track Timeline)** | **Working** | `TimelineEditor.tsx`, `studioLogic.ts` | مسارات متزامنة للمشاهد، الكاميرا، الشخصيات، العناصر و3D، المؤثرات، والصوت والموسيقى، والرسوم والخرائط والمحاكاة مع تحرير فوري للـ keyframes والمدة. |
| **4. استوديو PDF والمذكرات التعليمية والـ OCR** | **Partial / Working** | `PdfWorkbookStudioModal.tsx`, `src/utils/workbookStudio.ts`, `server/importer.ts`, `server/ai.ts` | استيراد PDF / DOCX / PPTX / XLSX / SCORM ZIP / TXT / صور؛ إنشاء/نسخ/حذف/ترتيب الصفحات؛ تحرير النصوص والعناوين؛ قلم وتظليل وتعليقات ومعادلات وجداول وصور؛ تصدير PDF معاد التصميم. التعديل هو على النص المستخرج والطبقات المضافة وإعادة بناء PDF، وليس تعديلًا حرفيًا مضمونًا لحروف كل PDF أصلي. OCR والمعلم الذكي يعتمدان على مزود رؤية/AI عند استدعائهما. |
| **5. مختبر الرياضيات والعلوم والمحاسبة (Offline)** | **Working** | `MathAccountingModal.tsx`, `src/utils/stemAccountingEngine.ts`, `src/utils/eduVisualRenderer.ts` | آلة حاسبة علمية محلية، راسم دوال `f(x)` تفاعلي يُدرج كرسم متحرك داخل المشهد، حل المعادلات التربيعية والخطية خطوة بخطوة، محول الوحدات العلمية، وقيود اليومية وميزان المراجعة والنسب المالية للمحاسبة. |
| **6. الرسوم البيانية والخرائط والمحاكاة والمخططات** | **Working** | `VisualToolsModal.tsx`, `src/utils/eduVisualRenderer.ts`, `ChalkboardModal.tsx`, `Stage3DLayer.tsx` | أعمدة/خطوط/دائري متحركة، خرائط مسارات ومناطق جغرافية، محاكاة قانون أوم والذرة والدوائر والحركة، مخططات العمليات والخط الزمني وتتبع الأكواد، وسبورة معادلات تفاعلية ومجسمات 3D (Three.js). |
| **7. نظام التقييم والاختبارات وبنك الأسئلة (11 نوعًا)** | **Working** | `QuizBuilderModal.tsx`, `src/utils/quizEngine.ts` | يدعم 11 نوع سؤال: `mcq`, `multi_select`, `true_false`, `short_answer`, `essay`, `fill_blank`, `matching`, `ordering`, `drag_words`, `hotspot`, `math` + بنك أسئلة قابل لإعادة الاستخدام والتصفية والاستيراد والتصدير. |
| **8. مكتبة الأصول المشتركة بين المشروعات** | **Working** *(local)* | `AssetsLibraryModal.tsx`, `server/storage.ts`, `/api/library/assets` | مكتبة محلية عامة لرفع الصور والصوت والفيديو (حتى 25MB للملف)، البحث/المعاينة، وإدراج الأصل بنسخة مستقلة داخل المشروع الحالي. حذف الأصل من المكتبة لا يحذف النسخ الموجودة بالمشروعات. |
| **9. زر «لوجو القناة» المستقل والتحكم الصريح** | **Working** | `TopHeader.tsx`, `ProjectsDashboard.tsx`, `SceneEditorWorkspace.tsx`, `ChannelLogoModal.tsx`, `App.tsx`, `stageCompositor.ts` | رفع/تغيير/إزالة/معاينة اللوجو، مكتبة الشعارات المحفوظة للاستخدام المستقبلي، مفتاح تشغيل/إيقاف مستقل (`enabled: false` افتراضيًا — **لا يُضاف تلقائيًا على أي مشروع جديد أو قالب**)، تحكم في الموضع والحجم والشفافية والهامش، وإدراج مشهد مقدمة/خاتمة بعلامة القناة اختياريًا. |
| **10. مسجل الصوت والشاشة والكاميرا** | **Working** | `AudioRecorderPanel.tsx`, `MediaRecorderModal.tsx`, `server/storage.ts` | تسجيل صوت ميكروفون وحفظه ذريًا في مجلد المشروع، بالإضافة إلى تسجيل الشاشة وكاميرا الويب (`getDisplayMedia` + `getUserMedia` + `MediaRecorder`) وإرفاق الفيديو/الصوت بالمشروع أو تنزيله مباشرة (`webm`). *(اختبار الكاميرا والشاشة الفعلي يعتمد على أجهزة الإدخال لدى المستخدم).* |
| **11. مركز التصدير والنشر متعدد الصيغ** | **Working** | `VideoExportModal.tsx`, `src/utils/multiFormatExporter.ts`, `src/utils/videoExportEngine.ts`, `server/ffmpegExport.ts` | تصدير فيديو **MP4**، PDF، PowerPoint، HTML5 Slides، درس تفاعلي HTML5، SCORM 1.2، Word، صور المشاهد، وSRT. أضيف تحقق حدود التصدير واختبار تكاملي H.264 + AAC. |
| **12. استيراد حزم SCORM** | **Partial** | `server/importer.ts`, `PdfWorkbookStudioModal.tsx` | يتحقق من `imsmanifest.xml` ويستخرج نصوص SCO ويحفظ الأرشيف داخل المشروع. لا ينفذ JavaScript ولا يوفر بعد مشغل SCORM واردًا كاملًا أو تتبع LMS. |
| **13. مركز مزودي الذكاء الاصطناعي الاختياري** | **Partial / Working** *(Conditional)* | `ProvidersPanel.tsx`, `server/providers/`, `electron/providerKeys.ts`, `electron/secrets.ts` | Gemini وOpenAI وAnthropic وElevenLabs وRunway وLuma وKling وOpenRouter، إضافة إلى Ollama المحلي للنص والرؤية. توجد مفاتيح مشفرة وتوجيه مهام واكتشاف نماذج وبدائل. يلزم اختبار حي بمفاتيح وحسابات حقيقية؛ المجاني متغير حسب الخدمة. |
| **14. الحفظ الذري والنسخ الاحتياطي والترحيل والأمان** | **Working** | `server/storage.ts`, `server/migrations.ts`, `StorageBackupModal.tsx`, `SettingsModal.tsx`, `CorruptionRecoveryView.tsx` | كتابة ذرية (`.tmp -> rename`)، نسخة احتياطية تلقائية (`.bak`)، كشف صريح لتلف ملف البيانات مع واجهة استعادة، لقطات إصدارية داخل `data/backups/` مع Rollback، سجل ترحيل مخططات البيانات (`v1 -> v4`)، وحفظ مشفر للمفاتيح في Windows عبر Electron `safeStorage` (DPAPI). |
| **15. التحديثات التلقائية ومثبّت Windows (`Setup.exe`)** | **Partial** *(Packaging Ready, Requires Windows)* | `electron/main.ts`, `electron/preload.ts`, `electron/updaterLogic.ts`, `electron-builder.yml`, `SettingsModal.tsx` | واجهة ومنطق التحديثات والنسخ الاحتياطي قبل التحديث منجزان ومختبران منطقيًا؛ بينما بناء وتوقيع وتشغيل `EduMotion Studio Setup.exe` وتجربة المثبّت الفعلي يتطلبان تنفيذهما على نظام Windows 10/11. |

---

## 3. المعمارية التقنية وتدفق البيانات

### أ. الطبقات الأساسية
1. **واجهة React + TypeScript + Tailwind CSS (`src/`):**
   - `App.tsx`: يدير الحالة العامة، التبديل بين لوحة المشاريع ومحرر المشاهد، والحفظ اليدوي/التلقائي الذري، ونوافذ «لوجو القناة» و«استوديو PDF».
   - `SceneEditorWorkspace.tsx`: ينسّق المسرح (`StagePreview.tsx`)، الخط الزمني (`TimelineEditor.tsx`)، المفتش (`SceneInspector.tsx`)، وشريط الأدوات التعليمي (السبورة، الرسوم والخرائط والمحاكاة، الرياضيات والمحاسبة، الاختبارات، المسجل، وجودة الدرس).
   - `src/utils/*`: محركات نقية مفصولة وقابلة للاختبار (`studioLogic.ts`, `animationEngine.ts`, `stemAccountingEngine.ts`, `quizEngine.ts`, `workbookStudio.ts`, `multiFormatExporter.ts`, `stageCompositor.ts`).
2. **خادم Node/Express المحلي (`server.ts` + `server/`):**
   - مسارات `/api/projects`, `/api/storage/status`, `/api/storage/restore`, `/api/backups`, `/api/export/mp4`, `/api/channel-logos`, `/api/workbooks/*`, `/api/import/document`, `/api/ocr/extract`, `/api/ai/*`.
   - دمج `ffmpeg-static` لترميز الفيديو والصوت إلى MP4 قياسي (`H.264 + AAC`).
3. **غلاف Electron لسطح المكتب (`electron/`):**
   - `main.ts`: يشغّل خادم Express الداخلي على منفذ محلي آمن، يفتح نافذة Chromium المعزولة، يربط `safeStorage` لحماية المفاتيح، ويدير قنوات IPC للتحديث التلقائي.
   - `preload.ts`: يعرض واجهة `contextBridge` محدودة وآمنة دون كشف Node.js للواجهة.

---

## 4. نتائج الاختبارات والتحقق المنفّذة

راجع `TEST-REPORT-0.8.0-AR.md` للتفاصيل. في إعادة التحقق الحالية:
- تدقيق ثابت: 24 PASS، 0 أخطاء، وتحذير واحد متعلق بتوقيع Windows.
- 90 اختبارًا ناجحًا عبر محمّل TypeScript معزول: 0 فشل، 0 تخطٍ.
- اختبار SCORM حقيقي باستخدام JSZip: قراءة manifest وموارد SCO ورفض ZIP غير المتوافق.
- اختبار FFmpeg فعلي على Linux: إخراج H.264 + AAC والتحقق من المسارات.
- فحص صياغة 100 ملف TS/TSX: صفر أخطاء.
- فحص TypeScript انتقائي لوحدات محددة اجتاز؛ فحص الأنواع الكامل وبناء الواجهة/Electron لم يكتملَا بسبب الاعتماديات المفقودة.
- لم يُبنَ EXE ولم يُختبر على Windows، ولم تُجرَ اتصالات حية بمزودي AI أو Ollama.

لا تعتبر هذه النتائج شهادة اعتماد إنتاجي. يجب تنفيذ بوابة Windows واختبارات التشغيل اليدوية الواردة في تقرير الاختبارات.

## 5. ملاحظات التوافق من 0.7.1 والتحقق المطلوب

- أضيفت إعدادات `videoVolume` و`videoSourceStartSec` إلى عناصر الفيديو في `CanvasElement`، وهما اختياريان للحفاظ على توافق المشاريع القديمة.
- أضيف فحص مسار الصوت في `server/ffmpegExport.ts`، ويستخدمه مسار بدء تصدير MP4 لاكتشاف الصوت المضمن في ملفات الفيديو.
- تُضاف المسارات الصوتية المكتشفة إلى مزيج FFmpeg مع التوقيت النسبي للمشهد، ومستوى الصوت، وإزاحة المصدر، ومدة المقطع.
- أضيفت عناصر تحكم لهذه الإعدادات في `SceneInspector.tsx`.
- لم يُنفذ بعد اختبار تكاملي من داخل تطبيق Electron على Windows. يلزم اختبار ملفات فيديو بصوت وبدون صوت، ومقاطع ذات إزاحة مصدر، وتزامنها مع التعليق الصوتي والموسيقى، ثم الاستماع إلى الناتج النهائي.
