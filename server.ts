import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  BuiltInAudioId,
  CharacterTemplate,
  MediaAssetKind,
  Project,
  ProjectTemplate,
  ReusableLibraryAssetKind,
  Scene,
} from './src/types/studio';
import {
  buildProjectExportPayload,
  createDefaultCamera,
  createDefaultEnvironment,
  createDefaultScene,
  createDefaultScene3D,
  generateId,
  makeSafeExportFilename,
  normalizeChannelLogo,
  sanitizeDuration,
  sanitizeHexColor,
  SCHEMA_VERSION,
  STUDIO_VERSION,
} from './src/utils/studioLogic';
import { synthesizeBuiltInWav } from './src/utils/proceduralAudio';
import { readMigrationHistory } from './server/migrations';
import {
  assertSafeIdentifier,
  collectDiagnostics,
  createProjectSnapshot,
  createStoragePaths,
  deleteChannelLogoFile,
  deleteCustomCharacter,
  deleteCustomTemplate,
  deleteSceneAudioFile,
  deleteReusableLibraryAsset,
  duplicateProjectInStore,
  ensureInitializedAndReadStrict,
  exportProjectShareBundle,
  exportReusableLibraryBundle,
  getStorageStatus,
  importProjectShareBundle,
  importReusableLibraryBundle,
  listProjectSnapshots,
  readCustomCharacters,
  readCustomTemplates,
  readReusableLibraryAssets,
  resolveConfinedPath,
  resolveReusableLibraryAssetPath,
  saveReusableLibraryAsset,
  updateReusableLibraryAssetMetadata,
  readProjectsStrict,
  readStudioSettings,
  removeProjectDataFolder,
  resetCleanStorage,
  resolveChannelLogoPath,
  resolveMediaPath,
  resolveRecordingPath,
  restoreFromBackup,
  restoreProjectSnapshot,
  saveChannelLogoFile,
  saveCustomCharacter,
  saveCustomTemplate,
  saveProjectMediaFile,
  saveSceneAudioFile,
  StorageCorruptionError,
  writeProjectsAtomic,
  writeStudioSettings,
} from './server/storage';
import {
  AiServiceError,
  convertScriptToAnimation,
  enhanceSceneContent,
  extractOcrFromImage,
  generateCharacterBlueprint,
  generateDirectorProductionPlan,
  generateEducationalQuiz,
  generateEducationalStoryboard,
  generateSpeechVoiceover,
  isAiConfigured,
  regenerateSingleScene,
  reviewLessonQualityAi,
  runWorkbookStudyTutor,
} from './server/ai';
import { extractDocumentContent, extractScormPackageToDir } from './server/importer';
import { registerProviderRoutes } from './server/providers/routes';
import { audioDurationSec } from './server/providers/duration';
import {
  cleanupExportJob,
  createExportJob,
  getExportJob,
  resolveFfmpegExecutable,
  probeAudioStream,
  runFfmpegEncode,
  writeJobFrame,
  type ExportAudioTrackInput,
} from './server/ffmpegExport';
import { createLoopbackRequestGuard } from './server/localRequestGuard';
import { validateExportSettings } from './server/exportValidation';
import { buildSourceArchiveZipBuffer } from './server/sourceArchive';

const PORT = Number(process.env.PORT) || 3000;
// Bind to loopback for the packaged desktop app; cloud hosts can override HOST.
// Default to loopback for safer local development; explicitly override HOST for hosted deployments.
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.EDUMOTION_DATA_DIR
  ? path.resolve(process.env.EDUMOTION_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const storagePaths = createStoragePaths(DATA_DIR);

function handleStorageError(res: express.Response, error: unknown) {
  if (error instanceof StorageCorruptionError) {
    return res.status(422).json(error.details);
  }
  if (error instanceof AiServiceError) {
    return res.status(error.statusCode).json({ error: error.message, errorCode: error.code });
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error';
  if (message === 'Project not found' || message === 'Scene not found' || message === 'Snapshot not found') {
    return res.status(404).json({ error: message });
  }
  if (message.startsWith('Invalid ') || message === 'Path traversal rejected') {
    return res.status(400).json({ error: message });
  }
  return res.status(500).json({ error: message });
}

function sanitizeIncomingScene(raw: Partial<Scene>, index: number): Scene {
  const base = createDefaultScene(index);
  return {
    id: typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.id) ? raw.id : base.id,
    title: typeof raw.title === 'string' ? raw.title.slice(0, 160) : base.title,
    narrationText: typeof raw.narrationText === 'string' ? raw.narrationText.slice(0, 6000) : '',
    durationSec: sanitizeDuration(Number(raw.durationSec ?? base.durationSec)),
    backgroundColor: sanitizeHexColor(
      typeof raw.backgroundColor === 'string' ? raw.backgroundColor : base.backgroundColor
    ),
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 4000) : '',
    audio: raw.audio ?? null,
    audioVolume:
      typeof raw.audioVolume === 'number' && Number.isFinite(raw.audioVolume)
        ? Math.max(0, Math.min(1, raw.audioVolume))
        : 1,
    audioStartOffsetSec:
      typeof raw.audioStartOffsetSec === 'number' && Number.isFinite(raw.audioStartOffsetSec)
        ? Math.max(0, raw.audioStartOffsetSec)
        : 0,
    audioFadeInSec:
      typeof raw.audioFadeInSec === 'number' && Number.isFinite(raw.audioFadeInSec)
        ? Math.max(0, Math.min(5, raw.audioFadeInSec))
        : 0,
    audioFadeOutSec:
      typeof raw.audioFadeOutSec === 'number' && Number.isFinite(raw.audioFadeOutSec)
        ? Math.max(0, Math.min(5, raw.audioFadeOutSec))
        : 0,
    sfxClips: Array.isArray(raw.sfxClips) ? raw.sfxClips : [],
    transition: raw.transition ?? 'fade',
    transitionDurationSec:
      typeof raw.transitionDurationSec === 'number' && Number.isFinite(raw.transitionDurationSec)
        ? Math.max(0.1, Math.min(2, raw.transitionDurationSec))
        : 0.5,
    elements: Array.isArray(raw.elements) ? raw.elements : [],
    scene3d: raw.scene3d ?? createDefaultScene3D('atom'),
    subtitles: Array.isArray(raw.subtitles) ? raw.subtitles : [],
    visualSuggestion:
      typeof raw.visualSuggestion === 'string' ? raw.visualSuggestion.slice(0, 500) : undefined,
    environment: raw.environment ?? createDefaultEnvironment(),
    camera: raw.camera ?? createDefaultCamera(),
    particles: raw.particles ?? { type: 'none', intensity: 0.5 },
    characters: Array.isArray(raw.characters) ? raw.characters : [],
    chalkboards: Array.isArray(raw.chalkboards) ? raw.chalkboards : [],
    charts: Array.isArray(raw.charts) ? raw.charts : [],
    maps: Array.isArray(raw.maps) ? raw.maps : [],
    simulations: Array.isArray(raw.simulations) ? raw.simulations : [],
    processSteps: Array.isArray(raw.processSteps) ? raw.processSteps : [],
    quizCardId: typeof raw.quizCardId === 'string' ? raw.quizCardId : undefined,
  };
}

async function startServer() {
  const app = express();
  app.use(createLoopbackRequestGuard(HOST));

  // Raw binary upload routes BEFORE express.json()
  app.post(
    '/api/projects/:projectId/scenes/:sceneId/audio',
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '25mb' }),
    (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
        const sceneId = assertSafeIdentifier(req.params.sceneId, 'sceneId');
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'ملف التسجيل الصوتي فارغ.' });
        }
        const mimeType =
          typeof req.headers['content-type'] === 'string'
            ? req.headers['content-type']
            : 'audio/webm';
        const durationHeader = Number(req.headers['x-audio-duration']);
        const durationSec = Number.isFinite(durationHeader) && durationHeader > 0 ? durationHeader : 1;
        const sourceHeader = req.headers['x-audio-source'];
        const source =
          sourceHeader === 'imported' || sourceHeader === 'tts' || sourceHeader === 'procedural'
            ? sourceHeader
            : 'microphone';

        const result = saveSceneAudioFile(
          storagePaths,
          projectId,
          sceneId,
          mimeType,
          durationSec,
          body,
          source
        );
        return res.json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.post(
    '/api/projects/:projectId/media',
    express.raw({
      type: ['image/*', 'audio/*', 'video/*', 'application/pdf', 'application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: '50mb',
    }),
    (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'الملف المرفوع فارغ.' });
        }
        const mimeType =
          typeof req.headers['content-type'] === 'string'
            ? req.headers['content-type']
            : 'application/octet-stream';
        const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'asset.png'));
        const kindHeader = String(req.headers['x-media-kind'] || 'image');
        const kind: MediaAssetKind =
          kindHeader === 'audio' || kindHeader === 'video' || kindHeader === 'document'
            ? kindHeader
            : 'image';

        const result = saveProjectMediaFile(
          storagePaths,
          projectId,
          kind,
          rawName,
          mimeType,
          body
        );
        return res.json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.post(
    '/api/import/document',
    express.raw({ type: '*/*', limit: '25mb' }),
    async (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'الملف المرفوع فارغ.' });
        }
        const fileName = decodeURIComponent(String(req.headers['x-file-name'] || 'document.txt'));
        const parsed = await extractDocumentContent(fileName, body);
        return res.json(parsed);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'تعذّر استخراج النص من المستند.';
        return res.status(400).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/channel-logo',
    express.raw({
      type: ['image/*', 'application/octet-stream'],
      limit: '10mb',
    }),
    (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'ملف اللوجو المرفوع فارغ.' });
        }
        const mimeType =
          typeof req.headers['content-type'] === 'string'
            ? req.headers['content-type']
            : 'image/png';
        const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'channel-logo.png'));
        const saved = saveChannelLogoFile(storagePaths, rawName, mimeType, body);
        return res.status(201).json(saved);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.post(
    '/api/export/mp4/:jobId/frame/:frameIndex',
    express.raw({ type: ['image/jpeg', 'image/png', 'application/octet-stream'], limit: '15mb' }),
    (req, res) => {
      try {
        const jobId = assertSafeIdentifier(req.params.jobId, 'jobId');
        const frameIndex = Number(req.params.frameIndex);
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'Empty frame buffer' });
        }
        const job = writeJobFrame(jobId, frameIndex, req.body);
        return res.json({ receivedFrames: job.receivedFrames });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.use(express.json({ limit: '12mb' }));

  registerProviderRoutes(app, {
    dataDir: DATA_DIR,
    assertId: assertSafeIdentifier,
    saveMedia: (projectId, kind, name, mime, buf) =>
      saveProjectMediaFile(storagePaths, projectId, kind, name, mime, buf),
  });

  try {
    ensureInitializedAndReadStrict(storagePaths);
  } catch (err) {
    if (err instanceof StorageCorruptionError) {
      console.error('[EduMotion Storage] Corrupted projects.json detected on boot:', err.details.reason);
    } else {
      console.error('[EduMotion Storage] Boot initialization error:', err);
    }
  }

  // Projects CRUD + Duplication + Export
  app.get('/api/projects', (_req, res) => {
    try {
      const store = readProjectsStrict(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: store.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/projects', (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const language = req.body?.language === 'en' ? 'en' : 'ar';

      if (!title) {
        return res.status(400).json({ error: 'عنوان المشروع مطلوب.' });
      }

      const store = readProjectsStrict(storagePaths);
      const now = new Date().toISOString();
      const incomingScenes = Array.isArray(req.body?.scenes)
        ? req.body.scenes.map((s: Partial<Scene>, i: number) => sanitizeIncomingScene(s, i))
        : [
            {
              ...createDefaultScene(0),
              title: language === 'en' ? 'Opening Scene' : 'المشهد الافتتاحي',
            },
          ];

      const aspectRatio =
        req.body?.aspectRatio === '9:16' || req.body?.aspectRatio === '1:1'
          ? req.body.aspectRatio
          : '16:9';

      const newProject: Project = {
        id: generateId('proj'),
        title: title.slice(0, 140),
        description: description.slice(0, 600),
        language,
        aspectRatio,
        gradeLevel: typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel.slice(0, 100) : undefined,
        subject: typeof req.body?.subject === 'string' ? req.body.subject.slice(0, 100) : undefined,
        term: typeof req.body?.term === 'string' ? req.body.term.slice(0, 100) : undefined,
        learningObjectives: Array.isArray(req.body?.learningObjectives)
          ? req.body.learningObjectives
          : [],
        lessonSummary:
          typeof req.body?.lessonSummary === 'string' ? req.body.lessonSummary : undefined,
        quizzes: Array.isArray(req.body?.quizzes) ? req.body.quizzes : [],
        questionBank: Array.isArray(req.body?.questionBank) ? req.body.questionBank : [],
        workbooks: Array.isArray(req.body?.workbooks) ? req.body.workbooks : [],
        backgroundMusic: req.body?.backgroundMusic ?? null,
        channelLogo:
          req.body?.channelLogo !== undefined ? normalizeChannelLogo(req.body.channelLogo) : null,
        editorMode: req.body?.editorMode === 'beginner' ? 'beginner' : 'pro',
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: incomingScenes,
      };

      const updatedStore = writeProjectsAtomic(storagePaths, {
        ...store,
        projects: [newProject, ...store.projects],
      });

      const status = getStorageStatus(storagePaths);
      return res.status(201).json({ project: newProject, projects: updatedStore.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/projects/:projectId/duplicate', (req, res) => {
    try {
      const result = duplicateProjectInStore(storagePaths, req.params.projectId);
      return res.status(201).json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.put('/api/projects/:projectId', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const store = readProjectsStrict(storagePaths);
      const idx = store.projects.findIndex((p) => p.id === projectId);
      if (idx === -1) {
        return res.status(404).json({ error: 'المشروع غير موجود.' });
      }

      const existing = store.projects[idx];
      const incomingTitle =
        typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
      if (!incomingTitle) {
        return res.status(400).json({ error: 'عنوان المشروع لا يمكن أن يكون فارغًا.' });
      }

      const incomingDescription =
        typeof req.body?.description === 'string'
          ? req.body.description.trim()
          : existing.description;

      const incomingScenes = Array.isArray(req.body?.scenes)
        ? req.body.scenes.map((s: Partial<Scene>, i: number) => sanitizeIncomingScene(s, i))
        : existing.scenes;

      const updatedProject: Project = {
        ...existing,
        title: incomingTitle.slice(0, 140),
        description: incomingDescription.slice(0, 600),
        language:
          req.body?.language === 'en'
            ? 'en'
            : req.body?.language === 'ar'
            ? 'ar'
            : existing.language,
        aspectRatio:
          req.body?.aspectRatio === '16:9' ||
          req.body?.aspectRatio === '9:16' ||
          req.body?.aspectRatio === '1:1'
            ? req.body.aspectRatio
            : existing.aspectRatio,
        gradeLevel:
          typeof req.body?.gradeLevel === 'string'
            ? req.body.gradeLevel.slice(0, 100)
            : existing.gradeLevel,
        subject:
          typeof req.body?.subject === 'string'
            ? req.body.subject.slice(0, 100)
            : existing.subject,
        term: typeof req.body?.term === 'string' ? req.body.term.slice(0, 100) : existing.term,
        learningObjectives: Array.isArray(req.body?.learningObjectives)
          ? req.body.learningObjectives
          : existing.learningObjectives,
        lessonSummary:
          typeof req.body?.lessonSummary === 'string'
            ? req.body.lessonSummary
            : existing.lessonSummary,
        quizzes: Array.isArray(req.body?.quizzes) ? req.body.quizzes : existing.quizzes,
        questionBank: Array.isArray(req.body?.questionBank)
          ? req.body.questionBank
          : existing.questionBank ?? [],
        workbooks: Array.isArray(req.body?.workbooks)
          ? req.body.workbooks
          : existing.workbooks ?? [],
        backgroundMusic:
          req.body?.backgroundMusic !== undefined
            ? req.body.backgroundMusic
            : existing.backgroundMusic,
        channelLogo:
          req.body?.channelLogo !== undefined
            ? req.body.channelLogo === null
              ? null
              : normalizeChannelLogo(req.body.channelLogo)
            : existing.channelLogo ?? null,
        editorMode:
          req.body?.editorMode === 'beginner' || req.body?.editorMode === 'pro'
            ? req.body.editorMode
            : existing.editorMode,
        updatedAt: new Date().toISOString(),
        scenes: incomingScenes,
      };

      const nextProjects = [...store.projects];
      nextProjects[idx] = updatedProject;
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });

      const status = getStorageStatus(storagePaths);
      return res.json({ project: updatedProject, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/projects/:projectId', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const store = readProjectsStrict(storagePaths);
      const exists = store.projects.some((p) => p.id === projectId);
      if (!exists) {
        return res.status(404).json({ error: 'المشروع غير موجود.' });
      }

      const nextProjects = store.projects.filter((p) => p.id !== projectId);
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
      removeProjectDataFolder(storagePaths, projectId);

      const status = getStorageStatus(storagePaths);
      return res.json({ deletedId: projectId, projects: nextProjects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/projects/:projectId/export', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const store = readProjectsStrict(storagePaths);
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        return res.status(404).json({ error: 'المشروع غير موجود.' });
      }
      const payload = buildProjectExportPayload(project);
      const filename = encodeURIComponent(makeSafeExportFilename(project.title, 'json'));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
      return res.send(JSON.stringify(payload, null, 2));
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/projects/:projectId/scenes/:sceneId/audio', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const sceneId = assertSafeIdentifier(req.params.sceneId, 'sceneId');
      const updatedProject = deleteSceneAudioFile(storagePaths, projectId, sceneId);
      return res.json({ project: updatedProject });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/projects/:projectId/recordings/:fileName', (req, res) => {
    try {
      const targetPath = resolveRecordingPath(
        storagePaths,
        req.params.projectId,
        req.params.fileName
      );
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ error: 'ملف التسجيل الصوتي غير موجود.' });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/projects/:projectId/media/:fileName', (req, res) => {
    try {
      const targetPath = resolveMediaPath(
        storagePaths,
        req.params.projectId,
        req.params.fileName
      );
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ error: 'ملف الوسائط غير موجود.' });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/channel-logo/file/:fileName', (req, res) => {
    try {
      const targetPath = resolveChannelLogoPath(storagePaths, req.params.fileName);
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ error: 'ملف لوجو القناة غير موجود.' });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/channel-logo/:fileName', (req, res) => {
    try {
      const deleted = deleteChannelLogoFile(storagePaths, req.params.fileName);
      const settings = readStudioSettings(storagePaths);
      if (settings.savedChannelLogo?.fileName === req.params.fileName) {
        writeStudioSettings(storagePaths, { savedChannelLogo: null });
      }
      return res.json({ deleted });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // Synthesize Built-in CC0 Procedural Audio (Music Loops & SFX) directly into project media folder
  app.post('/api/projects/:projectId/procedural-audio', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const audioId = String(req.body?.audioId || 'pad_calm') as BuiltInAudioId;
      const { wavBytes, durationSec } = synthesizeBuiltInWav(audioId);
      const saved = saveProjectMediaFile(
        storagePaths,
        projectId,
        'audio',
        `${audioId}.wav`,
        'audio/wav',
        Buffer.from(wavBytes)
      );
      return res.json({ ...saved, durationSec });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // Project Revision Snapshots
  app.get('/api/projects/:projectId/snapshots', (req, res) => {
    try {
      const snapshots = listProjectSnapshots(storagePaths, req.params.projectId);
      return res.json({ snapshots });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/projects/:projectId/snapshots', (req, res) => {
    try {
      const label = typeof req.body?.label === 'string' ? req.body.label : 'Manual Snapshot';
      const snapshots = createProjectSnapshot(storagePaths, req.params.projectId, label);
      return res.status(201).json({ snapshots });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/projects/:projectId/snapshots/:snapshotId/restore', (req, res) => {
    try {
      const project = restoreProjectSnapshot(
        storagePaths,
        req.params.projectId,
        req.params.snapshotId
      );
      return res.json({ project });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // Reusable media asset library shared by every local project.
  app.get('/api/library/assets', (_req, res) => {
    try {
      return res.json({ assets: readReusableLibraryAssets(storagePaths) });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post(
    '/api/library/assets',
    express.raw({ type: ['image/*', 'audio/*', 'video/*', 'application/octet-stream'], limit: '25mb' }),
    (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'ملف الأصل فارغ.' });
        }
        const kind = String(req.headers['x-asset-kind'] || '') as ReusableLibraryAssetKind;
        const originalName = decodeURIComponent(String(req.headers['x-file-name'] || 'asset'));
        const mimeType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : 'application/octet-stream';
        const result = saveReusableLibraryAsset(storagePaths, kind, originalName, mimeType, req.body);
        return res.status(201).json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.get('/api/library/assets/:assetId/file', (req, res) => {
    try {
      const assetId = assertSafeIdentifier(req.params.assetId, 'assetId');
      const asset = readReusableLibraryAssets(storagePaths).find((item) => item.id === assetId);
      if (!asset) return res.status(404).json({ error: 'Reusable asset not found' });
      const filePath = resolveReusableLibraryAssetPath(storagePaths, assetId);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Reusable asset file not found' });
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', String(asset.sizeBytes));
      res.setHeader('Content-Disposition', `inline; filename="${asset.fileName}"`);
      return res.send(fs.readFileSync(filePath));
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/library/assets/:assetId', (req, res) => {
    try {
      return res.json({ assets: deleteReusableLibraryAsset(storagePaths, req.params.assetId) });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.patch('/api/library/assets/:assetId', (req, res) => {
    try {
      const assets = updateReusableLibraryAssetMetadata(storagePaths, req.params.assetId, req.body ?? {});
      return res.json({ assets });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/library/export', async (_req, res) => {
    try {
      const zipBuf = await exportReusableLibraryBundle(storagePaths);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="edumotion-assets-library.zip"');
      return res.send(zipBuf);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post(
    '/api/library/import',
    express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '100mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'ملف حزمة المكتبة فارغ.' });
        }
        const result = await importReusableLibraryBundle(storagePaths, req.body);
        return res.status(201).json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.get('/api/projects/:projectId/share-bundle', async (req, res) => {
    try {
      const zipBuf = await exportProjectShareBundle(storagePaths, req.params.projectId);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="edumotion-project-${req.params.projectId}.zip"`);
      return res.send(zipBuf);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post(
    '/api/projects/import-bundle',
    express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '150mb' }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'حزمة المشروع فارغة.' });
        }
        const project = await importProjectShareBundle(storagePaths, req.body);
        return res.status(201).json({ project });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  // SCORM Import & Sandboxed Internal Player routes
  app.post(
    '/api/projects/:projectId/scorm/import',
    express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '26mb' }),
    async (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'ملف SCORM فارغ.' });
        }
        const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'course.zip'));
        const packageId = `scorm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const targetDir = resolveConfinedPath(storagePaths.projectsDataDir, projectId, 'scorm', packageId);
        const { imported } = await extractScormPackageToDir(rawName, req.body, targetDir);
        const store = readProjectsStrict(storagePaths);
        const idx = store.projects.findIndex((p) => p.id === projectId);
        if (idx === -1) return res.status(404).json({ error: 'المشروع غير موجود.' });

        const pkgRecord = {
          id: packageId,
          fileName: imported.fileName,
          title: imported.title || imported.scormManifest?.title || rawName,
          importedAt: new Date().toISOString(),
          manifest: imported.scormManifest!,
          progress: {},
        };
        const project = store.projects[idx];
        const updatedProject = {
          ...project,
          scormPackages: [pkgRecord, ...(project.scormPackages ?? [])],
          updatedAt: new Date().toISOString(),
        };
        const nextProjects = [...store.projects];
        nextProjects[idx] = updatedProject;
        writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
        return res.status(201).json({ project: updatedProject, scormPackage: pkgRecord, imported });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );

  app.get('/api/projects/:projectId/scorm/:packageId/content/*relPath', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const packageId = assertSafeIdentifier(req.params.packageId, 'packageId');
      const rawRel = Array.isArray((req.params as any).relPath)
        ? (req.params as any).relPath.join('/')
        : String((req.params as any).relPath || '');
      const cleanRel = rawRel.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) {
        return res.status(400).send('Invalid SCORM resource path');
      }
      const pkgRoot = resolveConfinedPath(storagePaths.projectsDataDir, projectId, 'scorm', packageId);
      const targetFile = resolveConfinedPath(pkgRoot, ...cleanRel.split('/').filter(Boolean));
      if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
        return res.status(404).send('SCORM resource not found');
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; form-action 'none'; frame-ancestors 'self';"
      );
      if (/\.(?:html?|xhtml)$/i.test(targetFile)) {
        const html = fs.readFileSync(targetFile, 'utf8');
        const bridgeScript = `<script>(function(){
  var cmi = {'cmi.core.lesson_status':'incomplete','cmi.core.score.raw':'','cmi.core.score.min':'0','cmi.core.score.max':'100','cmi.core.lesson_location':'','cmi.suspend_data':'','cmi.core.session_time':'00:00:00','cmi.completion_status':'incomplete','cmi.success_status':'unknown','cmi.score.raw':''};
  function post(method, key, value){ try{ window.parent.postMessage({source:'edumotion-scorm-bridge',method:method,key:key,value:value,cmi:cmi},'*'); }catch(e){} }
  window.API = {
    LMSInitialize: function(){ post('LMSInitialize'); return 'true'; },
    LMSGetValue: function(k){ return cmi[k] !== undefined ? String(cmi[k]) : ''; },
    LMSSetValue: function(k,v){ cmi[k]=String(v); post('LMSSetValue',k,v); return 'true'; },
    LMSCommit: function(){ post('LMSCommit'); return 'true'; },
    LMSFinish: function(){ post('LMSFinish'); return 'true'; },
    LMSGetLastError: function(){ return '0'; },
    LMSGetErrorString: function(){ return 'No error'; },
    LMSGetDiagnostic: function(){ return ''; }
  };
  window.API_1484_11 = {
    Initialize: function(){ post('Initialize'); return 'true'; },
    GetValue: function(k){ return cmi[k] !== undefined ? String(cmi[k]) : ''; },
    SetValue: function(k,v){ cmi[k]=String(v); if(k==='cmi.completion_status')cmi['cmi.core.lesson_status']=String(v); if(k==='cmi.score.raw')cmi['cmi.core.score.raw']=String(v); post('SetValue',k,v); return 'true'; },
    Commit: function(){ post('Commit'); return 'true'; },
    Terminate: function(){ post('Terminate'); return 'true'; },
    GetLastError: function(){ return '0'; },
    GetErrorString: function(){ return 'No error'; },
    GetDiagnostic: function(){ return ''; }
  };
})();</script>`;
        const injected = /<head[^>]*>/i.test(html)
          ? html.replace(/<head[^>]*>/i, (m) => m + bridgeScript)
          : bridgeScript + html;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(injected);
      }
      return res.sendFile(targetFile);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/projects/:projectId/scorm/:packageId/progress', (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, 'projectId');
      const packageId = assertSafeIdentifier(req.params.packageId, 'packageId');
      const itemKey = String(req.body?.itemKey || 'default').slice(0, 120);
      const store = readProjectsStrict(storagePaths);
      const idx = store.projects.findIndex((p) => p.id === projectId);
      if (idx === -1) return res.status(404).json({ error: 'المشروع غير موجود.' });
      const project = store.projects[idx];
      const nextPackages = (project.scormPackages ?? []).map((pkg) => {
        if (pkg.id !== packageId) return pkg;
        return {
          ...pkg,
          progress: {
            ...pkg.progress,
            [itemKey]: {
              lessonStatus: req.body?.lessonStatus || 'incomplete',
              scoreRaw: typeof req.body?.scoreRaw === 'string' ? req.body.scoreRaw : undefined,
              scoreMin: typeof req.body?.scoreMin === 'string' ? req.body.scoreMin : undefined,
              scoreMax: typeof req.body?.scoreMax === 'string' ? req.body.scoreMax : undefined,
              lessonLocation: typeof req.body?.lessonLocation === 'string' ? req.body.lessonLocation : undefined,
              suspendData: typeof req.body?.suspendData === 'string' ? req.body.suspendData.slice(0, 4096) : undefined,
              sessionTime: typeof req.body?.sessionTime === 'string' ? req.body.sessionTime : undefined,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
      const updatedProject = { ...project, scormPackages: nextPackages, updatedAt: new Date().toISOString() };
      const nextProjects = [...store.projects];
      nextProjects[idx] = updatedProject;
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
      return res.json({ project: updatedProject });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // Reusable Custom Characters Library
  app.get('/api/characters', (_req, res) => {
    return res.json({ characters: readCustomCharacters(storagePaths) });
  });

  app.post('/api/characters', (req, res) => {
    try {
      const tpl = req.body as CharacterTemplate;
      if (!tpl || !tpl.appearance) {
        return res.status(400).json({ error: 'بيانات الشخصية غير مكتملة.' });
      }
      const normalized: CharacterTemplate = {
        ...tpl,
        id:
          typeof tpl.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(tpl.id)
            ? tpl.id
            : generateId('char'),
      };
      const characters = saveCustomCharacter(storagePaths, normalized);
      return res.status(201).json({ character: normalized, characters });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/characters/:charId', (req, res) => {
    const characters = deleteCustomCharacter(storagePaths, req.params.charId);
    return res.json({ characters });
  });

  // Reusable Custom Templates Library
  app.get('/api/templates', (_req, res) => {
    return res.json({ templates: readCustomTemplates(storagePaths) });
  });

  app.post('/api/templates', (req, res) => {
    try {
      const tpl = req.body as ProjectTemplate;
      if (!tpl || !tpl.project) {
        return res.status(400).json({ error: 'بيانات القالب غير مكتملة.' });
      }
      const normalized: ProjectTemplate = {
        ...tpl,
        id:
          typeof tpl.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(tpl.id)
            ? tpl.id
            : generateId('tpl'),
      };
      const templates = saveCustomTemplate(storagePaths, normalized);
      return res.status(201).json({ template: normalized, templates });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/templates/:templateId', (req, res) => {
    const templates = deleteCustomTemplate(storagePaths, req.params.templateId);
    return res.json({ templates });
  });

  // Studio Settings & Diagnostics
  app.get('/api/settings', (_req, res) => {
    return res.json({ settings: readStudioSettings(storagePaths) });
  });

  app.put('/api/settings', (req, res) => {
    const settings = writeStudioSettings(storagePaths, req.body ?? {});
    return res.json({ settings });
  });

  app.get('/api/diagnostics', (_req, res) => {
    const ffmpegAvailable = Boolean(resolveFfmpegExecutable());
    return res.json(collectDiagnostics(storagePaths, ffmpegAvailable));
  });

  app.get('/api/diagnostics/report', (req, res) => {
    const ffmpegAvailable = Boolean(resolveFfmpegExecutable());
    const diag = collectDiagnostics(storagePaths, ffmpegAvailable);
    const format = req.query.format === 'md' ? 'md' : 'json';
    if (format === 'md') {
      const lines = [
        `# EduMotion Studio Diagnostics Report`,
        `- Version: ${diag.studioVersion} (Schema v${diag.schemaVersion})`,
        `- Platform: ${diag.platform} (${diag.arch}), Node ${diag.nodeVersion}`,
        `- Memory: Heap ${diag.heapUsedMb} MB / RSS ${diag.memoryRssMb} MB`,
        `- FFmpeg: ${diag.ffmpegAvailable ? 'Available' : 'Missing'}`,
        `- Reusable Assets: ${diag.reusableAssetCount} (${Math.round(diag.reusableAssetBytes / 1024)} KB)`,
        `- Missing Media: ${diag.missingMediaCount}`,
        ``,
        `## Detected Issues (${diag.issues.length})`,
        ...(diag.issues.length === 0
          ? ['- No issues detected.']
          : diag.issues.map(
              (issue) =>
                `### [${issue.severity.toUpperCase()}] ${issue.titleEn} / ${issue.titleAr}\n- Cause: ${issue.causeEn}\n- Fix: ${issue.suggestedFixEn}${issue.details ? `\n- Details: ${issue.details}` : ''}`
            )),
      ];
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="edumotion-diagnostics.md"');
      return res.send(lines.join('\n'));
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="edumotion-diagnostics.json"');
    return res.send(JSON.stringify(diag, null, 2));
  });

  app.get('/api/storage/migrations', (_req, res) => {
    return res.json({
      schemaVersion: SCHEMA_VERSION,
      appVersion: STUDIO_VERSION,
      dataDir: storagePaths.baseDir,
      history: readMigrationHistory(storagePaths.baseDir),
    });
  });

  app.get('/api/updates/status', (_req, res) => {
    return res.json({
      supported: false,
      status: 'idle',
      currentVersion: STUDIO_VERSION,
      schemaVersion: SCHEMA_VERSION,
      availableVersion: null,
      releaseDate: null,
      releaseNotes: null,
      downloadPercent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      feedUrl: '',
      lastCheckedAt: null,
      errorMessage: null,
      lastBackupId: null,
    });
  });

  // Gemini AI endpoints (server-side only)
  app.get('/api/ai/status', (_req, res) => {
    return res.json({ configured: isAiConfigured() });
  });

  app.post('/api/ai/generate-lesson', async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      if (!topic) {
        return res.status(400).json({ error: 'يرجى إدخال موضوع الدرس.' });
      }
      const draft = await generateEducationalStoryboard({
        topic,
        language: req.body?.language === 'en' ? 'en' : 'ar',
        sceneCount: Number(req.body?.sceneCount || 4),
        gradeLevel: typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel.trim() : undefined,
        sourceText: typeof req.body?.sourceText === 'string' ? req.body.sourceText : undefined,
      });
      return res.json(draft);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/director-plan', async (req, res) => {
    try {
      const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
      if (!idea) {
        return res.status(400).json({ error: 'يرجى إدخال فكرة الدرس أو الفيديو.' });
      }
      const plan = await generateDirectorProductionPlan({
        idea,
        language: req.body?.language === 'en' ? 'en' : 'ar',
        gradeLevel: typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel : undefined,
        subject: typeof req.body?.subject === 'string' ? req.body.subject : undefined,
        aspectRatio: req.body?.aspectRatio,
        sceneCount: Number(req.body?.sceneCount || 4),
      });
      return res.json(plan);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/script-to-animation', async (req, res) => {
    try {
      const script = typeof req.body?.script === 'string' ? req.body.script.trim() : '';
      if (!script) {
        return res.status(400).json({ error: 'يرجى إدخال السيناريو أو وصف المشاهد.' });
      }
      const plan = await convertScriptToAnimation({
        script,
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(plan);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/generate-character', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        return res.status(400).json({ error: 'يرجى إدخال وصف الشخصية المطلوبة.' });
      }
      const blueprint = await generateCharacterBlueprint({
        prompt,
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(blueprint);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/generate-quiz', async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const lessonText = typeof req.body?.lessonText === 'string' ? req.body.lessonText : '';
      if (!topic && !lessonText.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال موضوع أو نص الدرس لتوليد الأسئلة.' });
      }
      const items = await generateEducationalQuiz({
        topic: topic || 'الدرس التعليمي',
        lessonText,
        questionCount: Number(req.body?.questionCount || 4),
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json({ items });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/regenerate-scene', async (req, res) => {
    try {
      const result = await regenerateSingleScene({
        projectTitle: String(req.body?.projectTitle || ''),
        sceneTitle: String(req.body?.sceneTitle || ''),
        narrationText: String(req.body?.narrationText || ''),
        instruction: String(req.body?.instruction || ''),
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/review-quality', async (req, res) => {
    try {
      const projectTitle = String(req.body?.projectTitle || '');
      const scenesSummary = Array.isArray(req.body?.scenesSummary) ? req.body.scenesSummary : [];
      const review = await reviewLessonQualityAi({
        projectTitle,
        scenesSummary,
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(review);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/enhance-scene', async (req, res) => {
    try {
      const sceneTitle = typeof req.body?.sceneTitle === 'string' ? req.body.sceneTitle : '';
      const narrationText = typeof req.body?.narrationText === 'string' ? req.body.narrationText : '';
      const result = await enhanceSceneContent({
        sceneTitle,
        narrationText,
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.body?.projectId, 'projectId');
      const sceneId = assertSafeIdentifier(req.body?.sceneId, 'sceneId');
      const text = typeof req.body?.text === 'string' ? req.body.text : '';
      const language = req.body?.language === 'en' ? 'en' : 'ar';
      const voiceName = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Kore';

      const speech = await generateSpeechVoiceover({ text, language, voiceName });
      const durationSec = await audioDurationSec(speech.buffer, speech.mimeType, resolveFfmpegExecutable());

      const saved = saveSceneAudioFile(
        storagePaths,
        projectId,
        sceneId,
        speech.mimeType,
        durationSec,
        speech.buffer,
        'tts'
      );
      return res.json(saved);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ocr/local', async (req, res) => {
    try {
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (!cleanBase64) return res.status(400).json({ error: 'بيانات الصورة مطلوبة للـ OCR المحلي.' });
      const lang = req.body?.language === 'en' ? 'eng' : 'ara+eng';
      const { execFileSync } = await import('node:child_process');
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-ocr-'));
      const imgPath = path.join(tmpDir, 'page.png');
      try {
        fs.writeFileSync(imgPath, Buffer.from(cleanBase64, 'base64'));
        const text = execFileSync('tesseract', [imgPath, 'stdout', '-l', lang], {
          encoding: 'utf8',
          timeout: 30_000,
          maxBuffer: 4 * 1024 * 1024,
        }).trim();
        return res.json({
          extractedText: text,
          equations: [],
          tables: [],
          confidenceLevel: text.length > 20 ? 'medium' : 'low',
          uncertainSpans: [],
          reviewedByUser: false,
          source: 'local-tesseract',
        });
      } catch (err) {
        return res.status(503).json({
          error: 'محرك Tesseract OCR المحلي غير متوفر على هذا الجهاز أو تعذر تشغيله. يمكنك استخدام مزود الرؤية السحابي أو التحرير اليدوي.',
          detail: err instanceof Error ? err.message : String(err),
        });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ocr/extract', async (req, res) => {
    try {
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/png';
      const language = req.body?.language === 'en' ? 'en' : 'ar';
      const result = await extractOcrFromImage({ imageBase64, mimeType, language });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/ai/workbook-tutor', async (req, res) => {
    try {
      const rawAction = String(req.body?.action || 'explain');
      const action =
        rawAction === 'summarize' ||
        rawAction === 'solve_steps' ||
        rawAction === 'generate_questions' ||
        rawAction === 'compare_attempt'
          ? rawAction
          : 'explain';
      const result = await runWorkbookStudyTutor({
        action,
        pageNumber: Math.max(1, Math.round(Number(req.body?.pageNumber || 1))),
        sourceExcerpt: typeof req.body?.sourceExcerpt === 'string' ? req.body.sourceExcerpt : '',
        userAttempt: typeof req.body?.userAttempt === 'string' ? req.body.userAttempt : undefined,
        language: req.body?.language === 'en' ? 'en' : 'ar',
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // FFmpeg MP4 Export endpoints
  app.get('/api/export/capabilities', (_req, res) => {
    const ffmpegBin = resolveFfmpegExecutable();
    return res.json({ ffmpegAvailable: Boolean(ffmpegBin), ffmpegPath: ffmpegBin });
  });

  app.post('/api/export/mp4/start', async (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.body?.projectId, 'projectId');
      const { width, height, fps, totalFrames } = validateExportSettings(req.body);

      const store = readProjectsStrict(storagePaths);
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        return res.status(404).json({ error: 'المشروع غير موجود.' });
      }

      const audioTracks: ExportAudioTrackInput[] = [];
      let cursorSec = 0;
      let hasVoiceover = false;

      for (const scene of project.scenes) {
        const scDur = sanitizeDuration(scene.durationSec);
        if (scene.audio) {
          hasVoiceover = true;
          const audioPath = resolveRecordingPath(storagePaths, project.id, scene.audio.fileName);
          audioTracks.push({
            filePath: audioPath,
            startSec: cursorSec + Math.max(0, scene.audioStartOffsetSec ?? 0),
            volume: scene.audioVolume ?? 1,
            fadeInSec: scene.audioFadeInSec ?? 0,
            fadeOutSec: scene.audioFadeOutSec ?? 0,
            durationSec: scene.audio.durationSec,
          });
        }
        // Embedded audio from placed video clips is mixed with narration, SFX and music.
        for (const element of scene.elements ?? []) {
          if (element.type !== 'video' || !element.assetFileName || (element.videoVolume ?? 1) <= 0) continue;
          try {
            const videoPath = resolveMediaPath(storagePaths, project.id, element.assetFileName);
            if (await probeAudioStream(videoPath)) {
              audioTracks.push({
                filePath: videoPath,
                startSec: cursorSec + Math.max(0, element.startTimeSec ?? 0),
                sourceStartSec: Math.max(0, element.videoSourceStartSec ?? 0),
                playbackRate: Math.max(0.25, Math.min(3, element.videoPlaybackRate ?? 1)),
                durationSec: Math.max(0.05, Math.min(element.durationSec ?? scDur, Math.max(0.05, scDur - Math.max(0, element.startTimeSec ?? 0)))),
                volume: Math.max(0, Math.min(2, element.videoVolume ?? 1)),
              });
            }
          } catch {
            // A missing or silent video must not prevent the visual export.
          }
        }
        for (const sfx of scene.sfxClips ?? []) {
          try {
            const sfxPath = resolveMediaPath(storagePaths, project.id, sfx.fileName);
            audioTracks.push({
              filePath: sfxPath,
              startSec: cursorSec + Math.max(0, sfx.startSec),
              volume: sfx.volume ?? 0.7,
            });
          } catch {
            // ignore missing sfx
          }
        }
        cursorSec += scDur;
      }

      if (project.backgroundMusic?.fileName) {
        try {
          const musicPath = resolveMediaPath(
            storagePaths,
            project.id,
            project.backgroundMusic.fileName
          );
          const baseVol = project.backgroundMusic.volume ?? 0.35;
          const effectiveVol =
            hasVoiceover && project.backgroundMusic.duckingDuringVoice
              ? baseVol * 0.45
              : baseVol;
          audioTracks.push({
            filePath: musicPath,
            startSec: 0,
            volume: effectiveVol,
            fadeInSec: project.backgroundMusic.fadeInSec ?? 0.8,
            fadeOutSec: project.backgroundMusic.fadeOutSec ?? 1.2,
            loop: true,
            totalDurationSec: Math.max(1, cursorSec),
          });
        } catch {
          // ignore invalid music file
        }
      }

      const job = createExportJob({ width, height, fps, totalFrames, audioTracks });
      return res.json({ jobId: job.jobId });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/export/mp4/:jobId/finish', async (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, 'jobId');
      const job = await runFfmpegEncode(jobId);
      return res.json({
        status: job.status,
        encodeProgressPct: job.encodeProgressPct,
        downloadUrl: `/api/export/mp4/${encodeURIComponent(jobId)}/download`,
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/export/mp4/:jobId/status', (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, 'jobId');
      const job = getExportJob(jobId);
      if (!job) return res.status(404).json({ error: 'Job not found' });
      return res.json({
        status: job.status,
        encodeProgressPct: job.encodeProgressPct,
        receivedFrames: job.receivedFrames,
        error: job.error,
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/export/mp4/:jobId/download', (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, 'jobId');
      const job = getExportJob(jobId);
      if (!job || !fs.existsSync(job.outputFile)) {
        return res.status(404).json({ error: 'ملف الفيديو غير متاح.' });
      }
      const titleParam = typeof req.query.title === 'string' ? req.query.title : 'edumotion-video';
      const filename = encodeURIComponent(makeSafeExportFilename(titleParam, 'mp4'));
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
      return res.sendFile(job.outputFile, () => {
        setTimeout(() => cleanupExportJob(jobId), 30000);
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.delete('/api/export/mp4/:jobId', (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, 'jobId');
      cleanupExportJob(jobId);
      return res.json({ cleaned: true });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  // Storage status & recovery
  app.get('/api/storage/status', (_req, res) => {
    try {
      const status = getStorageStatus(storagePaths);
      return res.json(status);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/storage/restore-backup', (_req, res) => {
    try {
      const restored = restoreFromBackup(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: restored.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.post('/api/storage/reset-clean', (_req, res) => {
    try {
      const clean = resetCleanStorage(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: clean.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/storage/corrupted-download', (_req, res) => {
    try {
      if (!fs.existsSync(storagePaths.projectsFile)) {
        return res.status(404).json({ error: 'لا يوجد ملف بيانات حالي.' });
      }
      const raw = fs.readFileSync(storagePaths.projectsFile, 'utf8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="projects-corrupted.json"');
      return res.send(raw);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  app.get('/api/studio/download-source-zip', async (_req, res) => {
    try {
      const rootDir = process.env.EDUMOTION_PROJECT_ROOT
        ? path.resolve(process.env.EDUMOTION_PROJECT_ROOT)
        : process.cwd();
      const { buffer } = await buildSourceArchiveZipBuffer(rootDir);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="EduMotion-Studio-${STUDIO_VERSION}-Complete.zip"`
      );
      res.setHeader('Content-Length', String(buffer.length));
      return res.send(buffer);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = process.env.EDUMOTION_DIST_DIR
      ? path.resolve(process.env.EDUMOTION_DIST_DIR)
      : path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`EduMotion Studio server running on http://localhost:${PORT}`);
  });
}

startServer();
