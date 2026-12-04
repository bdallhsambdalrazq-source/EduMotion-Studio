# EduMotion Studio 0.8.0 — English User Guide

## 1. Overview
EduMotion Studio is a desktop and web educational authoring studio for creating structured lessons, 2D/3D animated scenes, interactive quizzes, PDF workbooks, and multi-format exports (MP4 H.264/AAC, PowerPoint PPTX, Word, HTML5, Interactive HTML5, SCORM 1.2, SRT, and scene images).

## 2. Core Workflows
- **Projects Dashboard**: Create, search, duplicate, share (`.zip` bundle), or delete projects. Session recovery automatically remembers your last active project.
- **Scene Editor & Timeline**: Author multi-track scenes with characters, chalkboard, equations, shapes, procedural audio, voiceover recording, and subtitles.
- **PDF Workbook Studio**:
  - Import PDF, DOCX, PPTX, XLSX, TXT, or page images.
  - Create workbooks from blank pages or built-in educational templates (Lesson Notes, Exam Sheet, Science Lab, STEM Workbook) with automatic Cover & Table of Contents.
  - Distinguish clearly between original extracted text, edited text, and rebuilt print-ready pages.
  - Run OCR via cloud AI Vision or offline local Tesseract fallback (`/api/ocr/local`).
- **SCORM 1.2 Import & Isolated Player**:
  - Imports `.zip`/`.scorm` packages with strict CRC32, path-traversal, symlink, and missing-resource validation.
  - Launches SCO modules inside an isolated `<iframe sandbox="allow-scripts">` player with progress & score tracking.
- **Shared Asset Library**:
  - Reuse images, audio, and video across all projects with automatic **SHA-256 deduplication**.
  - Export and import library bundles (`.zip`) or share complete project bundles locally.
- **AI Center**:
  - Supports Gemini, OpenRouter, Ollama (local), OpenAI / OpenAI-compatible endpoints (`OPENAI_COMPAT_BASE_URL`), Anthropic, ElevenLabs, Runway, Luma, and Kling.
  - Includes model discovery, connection testing, fallback routing, and full manual/offline authoring without any API key.
- **Diagnostics & Backups**:
  - Open **Storage & Settings -> Diagnostics** to inspect system health, root causes, and suggested fixes, and export reports in Markdown or JSON.
  - Use **Storage & Backup** to create/restore `.bak` snapshots and pre-update backups.
