# دليل التثبيت وبناء نسخة Windows — EduMotion Studio 1.0.0

## المتطلبات الأساسية (Windows 10 / Windows 11 x64)
1. نظام التشغيل: **Windows 10 (64-bit)** أو **Windows 11 (64-bit)**.
2. بيئة Node.js: **الإصدار 20.19.0 أو أحدث** (`node -v`).
3. مدير الحزم: `npm` (مضمن مع Node.js).
4. مساحة قرص متاحة: 1.5 جيجابايت على الأقل (للاعتمديات وبناء Electron وFFmpeg).

---

## التثبيت من المصدر وبناء مثبّت Windows (`EduMotion Studio Setup.exe`)

1. فك ضغط أرشيف مصدر الإصدار `EduMotion-Studio-1.0.0-Source.zip`.
2. افتح **PowerShell** أو **موجه الأوامر** داخل مجلد المشروع ونفّذ:
   ```powershell
   npm install --no-audit --no-fund
   ```
3. نفّذ الفحوصات والاختبارات وابنِ مثبّت Windows مرة واحدة عبر:
   ```powershell
   npm run release:win
   ```
   أو انقر نقرًا مزدوجًا على الملف `بناء-مثبت-ويندوز-Setup.bat`.

4. ستجد ملف التثبيت النهائي في:
   `release/EduMotion Studio Setup.exe`

---

## تثبيت البرنامج للمستخدم النهائي
1. شغّل `EduMotion Studio Setup.exe`.
2. اختر مجلد التثبيت (يدعم المثبّت تغيير المسار وإنشاء اختصار على سطح المكتب وقائمة ابدأ).
3. لا يحذف إلغاء التثبيت بيانات المشاريع أو مفاتيح API المحفوظة في `%APPDATA%\EduMotion Studio` (`deleteAppDataOnUninstall: false`).
4. **ملاحظة التوقيع الرقمي:** المثبّت غير موقّع رقميًا افتراضيًا؛ قد يعرض Windows SmartScreen تحذير "ناشر غير معروف"، اختر **More info → Run anyway** (أو أضف شهادة توقيع في `electron-builder.yml`).
