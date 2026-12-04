import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import type {
  CharacterTemplate,
  DataCorruptionDetails,
  DiagnosticIssue,
  MediaAsset,
  MediaAssetKind,
  Project,
  ProjectSnapshot,
  ProjectsStoreData,
  ProjectTemplate,
  ReusableLibraryAsset,
  ReusableLibraryAssetKind,
  Scene,
  SceneAudioMeta,
  StorageStatusInfo,
  StudioSettings,
} from '../src/types/studio';
import {
  createDefaultCamera,
  createDefaultEnvironment,
  createDefaultScene3D,
  generateId,
  SCHEMA_VERSION,
  STUDIO_VERSION,
} from '../src/utils/studioLogic';
import {
  migrateProjectsStore,
  readMigrationHistory,
  recordMigrationEvent,
} from './migrations';

export interface StoragePaths {
  baseDir: string;
  projectsFile: string;
  backupFile: string;
  projectsDataDir: string;
  channelLogosDir: string;
  charactersFile: string;
  templatesFile: string;
  settingsFile: string;
  reusableAssetsDir: string;
  reusableAssetsFile: string;
}

export class StorageCorruptionError extends Error {
  public readonly details: DataCorruptionDetails;

  constructor(details: DataCorruptionDetails) {
    super(details.message);
    this.name = 'StorageCorruptionError';
    this.details = details;
  }
}

export function createStoragePaths(baseDir: string): StoragePaths {
  const resolvedBase = path.resolve(baseDir);
  return {
    baseDir: resolvedBase,
    projectsFile: path.join(resolvedBase, 'projects.json'),
    backupFile: path.join(resolvedBase, 'projects.json.bak'),
    projectsDataDir: path.join(resolvedBase, 'projects'),
    channelLogosDir: path.join(resolvedBase, 'channel-logos'),
    charactersFile: path.join(resolvedBase, 'characters.json'),
    templatesFile: path.join(resolvedBase, 'templates.json'),
    settingsFile: path.join(resolvedBase, 'settings.json'),
    reusableAssetsDir: path.join(resolvedBase, 'reusable-assets'),
    reusableAssetsFile: path.join(resolvedBase, 'reusable-assets.json'),
  };
}

export function assertSafeIdentifier(value: string, label: string): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

export function assertSafeAudioFilename(fileName: string): string {
  if (
    typeof fileName !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,80}\.(webm|ogg|mp4|wav|m4a|mp3)$/.test(fileName)
  ) {
    throw new Error('Invalid audio filename');
  }
  return fileName;
}

export function assertSafeMediaFilename(fileName: string): string {
  if (
    typeof fileName !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|mp3|wav|ogg|webm|m4a|mp4|svg|pdf|zip)$/.test(
      fileName
    )
  ) {
    throw new Error('Invalid media filename');
  }
  return fileName;
}

export function assertSafeChannelLogoFilename(fileName: string): string {
  if (
    typeof fileName !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|svg)$/.test(fileName)
  ) {
    throw new Error('Invalid logo filename');
  }
  return fileName;
}

export function resolveConfinedPath(baseDir: string, ...segments: string[]): string {
  const normalizedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(normalizedBase, ...segments);
  if (!resolvedTarget.startsWith(normalizedBase + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  return resolvedTarget;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateAudioMeta(audio: unknown): audio is SceneAudioMeta {
  if (!isRecord(audio)) return false;
  return (
    typeof audio.fileName === 'string' &&
    typeof audio.mimeType === 'string' &&
    typeof audio.durationSec === 'number' &&
    Number.isFinite(audio.durationSec) &&
    typeof audio.sizeBytes === 'number' &&
    Number.isFinite(audio.sizeBytes) &&
    typeof audio.recordedAt === 'string'
  );
}

function validateScene(scene: unknown): scene is Scene {
  if (!isRecord(scene)) return false;
  return (
    typeof scene.id === 'string' &&
    scene.id.length > 0 &&
    typeof scene.title === 'string' &&
    typeof scene.narrationText === 'string' &&
    typeof scene.durationSec === 'number' &&
    Number.isFinite(scene.durationSec) &&
    typeof scene.backgroundColor === 'string' &&
    typeof scene.notes === 'string' &&
    (scene.audio === null || scene.audio === undefined || validateAudioMeta(scene.audio)) &&
    (scene.elements === undefined || Array.isArray(scene.elements)) &&
    (scene.subtitles === undefined || Array.isArray(scene.subtitles)) &&
    (scene.scene3d === undefined || isRecord(scene.scene3d)) &&
    (scene.characters === undefined || Array.isArray(scene.characters)) &&
    (scene.chalkboards === undefined || Array.isArray(scene.chalkboards)) &&
    (scene.charts === undefined || Array.isArray(scene.charts)) &&
    (scene.maps === undefined || Array.isArray(scene.maps)) &&
    (scene.simulations === undefined || Array.isArray(scene.simulations)) &&
    (scene.processSteps === undefined || Array.isArray(scene.processSteps))
  );
}

function validateProject(project: unknown): project is Project {
  if (!isRecord(project)) return false;
  if (
    typeof project.id !== 'string' ||
    project.id.length === 0 ||
    typeof project.title !== 'string' ||
    typeof project.description !== 'string' ||
    typeof project.createdAt !== 'string' ||
    typeof project.updatedAt !== 'string' ||
    !Array.isArray(project.scenes)
  ) {
    return false;
  }
  if (project.mediaAssets !== undefined && !Array.isArray(project.mediaAssets)) {
    return false;
  }
  return project.scenes.every(validateScene);
}

export function validateProjectsStoreData(data: unknown): data is ProjectsStoreData {
  if (!isRecord(data)) return false;
  if (
    typeof data.schemaVersion !== 'number' ||
    typeof data.updatedAt !== 'string' ||
    !Array.isArray(data.projects)
  ) {
    return false;
  }
  return data.projects.every(validateProject);
}

export function createStarterStoreData(): ProjectsStoreData {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: now,
    projects: [
      {
        id: 'proj_water_cycle',
        title: 'دورة الماء في الطبيعة',
        description: 'وحدة تعليمية مبسطة لطلاب الصف الرابع الابتدائي تشرح التبخر والتكاثف والهطول.',
        language: 'ar',
        aspectRatio: '16:9',
        subject: 'العلوم',
        gradeLevel: 'الرابع الابتدائي',
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: [
          {
            id: 'scn_water_1',
            title: 'التبخر من المسطحات المائية',
            narrationText:
              'تسخن أشعة الشمس مياه البحار والمحيطات، فيتحول الماء السائل إلى بخار خفيف يصعد إلى طبقات الجو العليا.',
            durationSec: 8,
            backgroundColor: '#1E3A8A',
            notes: 'إبراز حركة تصاعد البخار مع نبرة صوت هادئة وواضحة.',
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: 'fade',
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: 'ocean' },
            camera: createDefaultCamera(),
            particles: { type: 'bubbles', intensity: 0.35 },
            characters: [],
            chalkboards: [],
            scene3d: {
              ...createDefaultScene3D('water_molecule'),
              enabled: true,
              primaryColor: '#38BDF8',
              secondaryColor: '#F8FAFC',
              orbitSpeed: 0.8,
            },
            subtitles: [
              {
                id: 'sub_w1_1',
                startSec: 0.4,
                endSec: 4.2,
                text: 'تسخن أشعة الشمس مياه البحار والمحيطات',
              },
              {
                id: 'sub_w1_2',
                startSec: 4.3,
                endSec: 7.7,
                text: 'فيتحول الماء السائل إلى بخار يصعد إلى السماء',
              },
            ],
          },
          {
            id: 'scn_water_2',
            title: 'التكاثف وتكوّن السحب',
            narrationText:
              'عندما يبرد بخار الماء في الأعلى، يتكاثف على شكل قطيرات دقيقة تتجمع معًا لتشكيل السحب.',
            durationSec: 10,
            backgroundColor: '#0F172A',
            notes: 'التوقف ثانية واحدة بعد كلمة السحب لإتاحة التأمل البصري.',
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: 'slide-left',
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: 'solid' },
            camera: createDefaultCamera(),
            particles: { type: 'smoke', intensity: 0.45 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D('atom'),
            subtitles: [],
          },
          {
            id: 'scn_water_3',
            title: 'الهطول وعودة المياه',
            narrationText:
              'تزداد كتلة قطرات السحب فتسقط على هيئة أمطار تغذي الأنهار والتربة وتبدأ الدورة من جديد.',
            durationSec: 9,
            backgroundColor: '#065F46',
            notes: 'ربط نهاية المشهد بسؤال تفاعلي للطلاب في الصف.',
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: 'fade',
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: 'park' },
            camera: createDefaultCamera(),
            particles: { type: 'rain', intensity: 0.55 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D('terrain_grid'),
            subtitles: [],
          },
        ],
      },
      {
        id: 'proj_fractions_intro',
        title: 'مقدمة في الكسور الرياضية',
        description: 'شرح مرئي لمفهوم البسط والمقام وتقسيم الأشكال إلى أجزاء متساوية.',
        language: 'ar',
        aspectRatio: '16:9',
        subject: 'الرياضيات',
        gradeLevel: 'الثالث الابتدائي',
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: [
          {
            id: 'scn_frac_1',
            title: 'ما هو الكسر؟',
            narrationText:
              'الكسر يعبّر عن جزء واحد أو أكثر من كلٍّ مقسّم إلى أجزاء متساوية تمامًا.',
            durationSec: 7,
            backgroundColor: '#312E81',
            notes: 'مراجعة شرط تساوي الأجزاء قبل تعريف البسط.',
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: 'fade',
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: 'classroom' },
            camera: createDefaultCamera(),
            particles: { type: 'none', intensity: 0.3 },
            characters: [],
            chalkboards: [],
            scene3d: {
              ...createDefaultScene3D('geometric_prism'),
              enabled: true,
              primaryColor: '#A78BFA',
              secondaryColor: '#FBBF24',
            },
            subtitles: [],
          },
          {
            id: 'scn_frac_2',
            title: 'البسط والمقام',
            narrationText:
              'الرقم العلوي يُسمى البسط ويدل على الأجزاء المختارة، أما الرقم السفلي فهو المقام ويمثل إجمالي الأجزاء المتساوية.',
            durationSec: 12,
            backgroundColor: '#FEF3C7',
            notes: 'خلفية فاتحة للتباين مع القاعدة الرياضية.',
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: 'zoom',
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: 'solid' },
            camera: createDefaultCamera(),
            particles: { type: 'none', intensity: 0.3 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D('geometric_prism'),
            subtitles: [],
          },
        ],
      },
    ],
  };
}

function writeFileAtomicSync(targetPath: string, content: string | Buffer | Uint8Array): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `${path.basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const tmpPath = path.join(dir, tmpName);

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w');
    if (typeof content === 'string') {
      fs.writeSync(fd, content, 0, 'utf8');
    } else {
      const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
      fs.writeSync(fd, buf, 0, buf.length);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
  } catch (error) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close failure
      }
    }
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup failure
      }
    }
    throw error;
  }
}

function inspectBackup(backupFile: string): {
  exists: boolean;
  valid: boolean;
  data: ProjectsStoreData | null;
} {
  if (!fs.existsSync(backupFile)) {
    return { exists: false, valid: false, data: null };
  }
  try {
    const raw = fs.readFileSync(backupFile, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!validateProjectsStoreData(parsed)) {
      return { exists: true, valid: false, data: null };
    }
    return { exists: true, valid: true, data: parsed };
  } catch {
    return { exists: true, valid: false, data: null };
  }
}

function parseStoreFileStrict(
  filePath: string,
  backupFile: string
): ProjectsStoreData {
  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const backup = inspectBackup(backupFile);
    throw new StorageCorruptionError({
      errorCode: 'DATA_CORRUPTED',
      message: 'تعذّر قراءة ملف بيانات المشروعات لأن صيغة JSON تالفة.',
      reason: err instanceof Error ? err.message : 'JSON parse error',
      hasValidBackup: backup.valid,
      backupProjectCount: backup.data ? backup.data.projects.length : null,
      backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
      rawPreview: raw.slice(0, 320),
    });
  }

  if (!validateProjectsStoreData(parsed)) {
    const backup = inspectBackup(backupFile);
    throw new StorageCorruptionError({
      errorCode: 'DATA_CORRUPTED',
      message: 'بنية ملف بيانات المشروعات غير صالحة أو ناقصة.',
      reason: 'Schema validation failed for projects store',
      hasValidBackup: backup.valid,
      backupProjectCount: backup.data ? backup.data.projects.length : null,
      backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
      rawPreview: raw.slice(0, 320),
    });
  }

  if (parsed.schemaVersion < SCHEMA_VERSION) {
    const preMigBackupName = `projects.json.pre-v${parsed.schemaVersion}.bak`;
    const preMigBackupPath = path.join(path.dirname(filePath), preMigBackupName);
    try {
      writeFileAtomicSync(preMigBackupPath, raw);
    } catch {
      // non-fatal if pre-migration archive fails
    }
    const migratedResult = migrateProjectsStore(parsed, SCHEMA_VERSION);
    if (migratedResult.migrated) {
      writeFileAtomicSync(filePath, JSON.stringify(migratedResult.store, null, 2));
      writeFileAtomicSync(backupFile, JSON.stringify(migratedResult.store, null, 2));
      recordMigrationEvent(path.dirname(filePath), {
        fromSchemaVersion: migratedResult.fromVersion,
        toSchemaVersion: migratedResult.toVersion,
        projectCount: migratedResult.store.projects.length,
        backupFileName: preMigBackupName,
        notes: migratedResult.notes.join(' | '),
      });
      return migratedResult.store;
    }
  }

  return parsed;
}

export function ensureInitializedAndReadStrict(paths: StoragePaths): ProjectsStoreData {
  fs.mkdirSync(paths.baseDir, { recursive: true });
  fs.mkdirSync(paths.projectsDataDir, { recursive: true });

  if (!fs.existsSync(paths.projectsFile)) {
    const starter = createStarterStoreData();
    writeFileAtomicSync(paths.projectsFile, JSON.stringify(starter, null, 2));
    writeFileAtomicSync(paths.backupFile, JSON.stringify(starter, null, 2));
    return starter;
  }

  return parseStoreFileStrict(paths.projectsFile, paths.backupFile);
}

export function readProjectsStrict(paths: StoragePaths): ProjectsStoreData {
  if (!fs.existsSync(paths.projectsFile)) {
    return ensureInitializedAndReadStrict(paths);
  }
  return parseStoreFileStrict(paths.projectsFile, paths.backupFile);
}

export function writeProjectsAtomic(
  paths: StoragePaths,
  nextStore: ProjectsStoreData
): ProjectsStoreData {
  if (!validateProjectsStoreData(nextStore)) {
    throw new Error('Refusing to persist invalid projects store payload');
  }

  fs.mkdirSync(paths.baseDir, { recursive: true });
  fs.mkdirSync(paths.projectsDataDir, { recursive: true });

  if (fs.existsSync(paths.projectsFile)) {
    const existingValid = parseStoreFileStrict(paths.projectsFile, paths.backupFile);
    writeFileAtomicSync(paths.backupFile, JSON.stringify(existingValid, null, 2));
  }

  const stamped: ProjectsStoreData = {
    ...nextStore,
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: new Date().toISOString(),
  };

  writeFileAtomicSync(paths.projectsFile, JSON.stringify(stamped, null, 2));
  return stamped;
}

function archiveCorruptedFileIfExists(paths: StoragePaths): string | null {
  if (!fs.existsSync(paths.projectsFile)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(paths.baseDir, `projects.json.corrupt.${stamp}`);
  fs.renameSync(paths.projectsFile, archivePath);
  return archivePath;
}

export function restoreFromBackup(paths: StoragePaths): ProjectsStoreData {
  const backup = inspectBackup(paths.backupFile);
  if (!backup.exists || !backup.valid || !backup.data) {
    throw new Error('لا توجد نسخة احتياطية صالحة للاستعادة.');
  }

  archiveCorruptedFileIfExists(paths);
  writeFileAtomicSync(paths.projectsFile, JSON.stringify(backup.data, null, 2));
  return backup.data;
}

export function resetCleanStorage(paths: StoragePaths): ProjectsStoreData {
  archiveCorruptedFileIfExists(paths);
  const cleanStore: ProjectsStoreData = {
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: new Date().toISOString(),
    projects: [],
  };
  writeFileAtomicSync(paths.projectsFile, JSON.stringify(cleanStore, null, 2));
  writeFileAtomicSync(paths.backupFile, JSON.stringify(cleanStore, null, 2));
  return cleanStore;
}

export function getStorageStatus(paths: StoragePaths): StorageStatusInfo {
  const dataExists = fs.existsSync(paths.projectsFile);
  const dataSize = dataExists ? fs.statSync(paths.projectsFile).size : 0;
  const backup = inspectBackup(paths.backupFile);

  let projectCount = 0;
  if (dataExists) {
    const store = parseStoreFileStrict(paths.projectsFile, paths.backupFile);
    projectCount = store.projects.length;
  }

  return {
    dataFilePath: path.relative(process.cwd(), paths.projectsFile) || 'data/projects.json',
    backupFilePath: path.relative(process.cwd(), paths.backupFile) || 'data/projects.json.bak',
    dataFileExists: dataExists,
    dataFileSizeBytes: dataSize,
    backupExists: backup.exists,
    backupValid: backup.valid,
    backupProjectCount: backup.data ? backup.data.projects.length : null,
    backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
    projectCount,
  };
}

export function mimeTypeToExtension(
  mimeType: string
): 'webm' | 'ogg' | 'mp4' | 'wav' | 'mp3' {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'mp4';
  if (lower.includes('wav')) return 'wav';
  return 'webm';
}

export function saveSceneAudioFile(
  paths: StoragePaths,
  projectId: string,
  sceneId: string,
  mimeType: string,
  durationSec: number,
  audioBuffer: Buffer,
  source: 'microphone' | 'tts' | 'imported' | 'procedural' = 'microphone'
): { project: Project; audio: SceneAudioMeta } {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const safeSceneId = assertSafeIdentifier(sceneId, 'sceneId');

  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error('Project not found');
  }

  const project = store.projects[projectIndex];
  const sceneIndex = project.scenes.findIndex((s) => s.id === safeSceneId);
  if (sceneIndex === -1) {
    throw new Error('Scene not found');
  }

  const ext = mimeTypeToExtension(mimeType);
  const fileName = assertSafeAudioFilename(`${safeSceneId}.${ext}`);
  const recordingsDir = resolveConfinedPath(
    paths.projectsDataDir,
    safeProjectId,
    'recordings'
  );
  fs.mkdirSync(recordingsDir, { recursive: true });

  const prevAudio = project.scenes[sceneIndex].audio;
  if (prevAudio && prevAudio.fileName !== fileName) {
    try {
      const prevSafeName = assertSafeAudioFilename(prevAudio.fileName);
      const prevPath = resolveConfinedPath(recordingsDir, prevSafeName);
      if (fs.existsSync(prevPath)) fs.unlinkSync(prevPath);
    } catch {
      // ignore invalid previous file
    }
  }

  const targetAudioPath = resolveConfinedPath(recordingsDir, fileName);
  writeFileAtomicSync(targetAudioPath, audioBuffer);

  const audioMeta: SceneAudioMeta = {
    fileName,
    mimeType: mimeType.split(';')[0].trim() || 'audio/webm',
    durationSec:
      Number.isFinite(durationSec) && durationSec > 0
        ? Math.round(durationSec * 10) / 10
        : 1,
    sizeBytes: audioBuffer.length,
    recordedAt: new Date().toISOString(),
    source,
  };

  const now = new Date().toISOString();
  const updatedScenes = [...project.scenes];
  updatedScenes[sceneIndex] = {
    ...updatedScenes[sceneIndex],
    audio: audioMeta,
  };

  const updatedProject: Project = {
    ...project,
    updatedAt: now,
    scenes: updatedScenes,
  };

  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });

  return { project: updatedProject, audio: audioMeta };
}

export function deleteSceneAudioFile(
  paths: StoragePaths,
  projectId: string,
  sceneId: string
): Project {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const safeSceneId = assertSafeIdentifier(sceneId, 'sceneId');

  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error('Project not found');
  }

  const project = store.projects[projectIndex];
  const sceneIndex = project.scenes.findIndex((s) => s.id === safeSceneId);
  if (sceneIndex === -1) {
    throw new Error('Scene not found');
  }

  const existingAudio = project.scenes[sceneIndex].audio;
  if (existingAudio) {
    const safeName = assertSafeAudioFilename(existingAudio.fileName);
    const audioPath = resolveConfinedPath(
      paths.projectsDataDir,
      safeProjectId,
      'recordings',
      safeName
    );
    if (fs.existsSync(audioPath)) {
      fs.unlinkSync(audioPath);
    }
  }

  const now = new Date().toISOString();
  const updatedScenes = [...project.scenes];
  updatedScenes[sceneIndex] = {
    ...updatedScenes[sceneIndex],
    audio: null,
  };

  const updatedProject: Project = {
    ...project,
    updatedAt: now,
    scenes: updatedScenes,
  };

  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return updatedProject;
}

function extensionFromMimeOrName(mimeType: string, originalName: string): string {
  const extFromName = path.extname(originalName).toLowerCase().replace('.', '');
  const allowed = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp3', 'wav', 'ogg', 'webm', 'm4a', 'mp4', 'svg', 'pdf', 'zip'];
  if (allowed.includes(extFromName)) return extFromName;
  if (mimeType.includes('pdf')) return 'pdf';
  if (mimeType.includes('svg')) return 'svg';
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('gif')) return 'gif';
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('mpeg')) return 'mp3';
  return 'png';
}

export function saveProjectMediaFile(
  paths: StoragePaths,
  projectId: string,
  kind: MediaAssetKind,
  originalName: string,
  mimeType: string,
  buffer: Buffer
): { project: Project; asset: MediaAsset } {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error('Project not found');
  }

  const assetId = generateId('med');
  const ext = extensionFromMimeOrName(mimeType, originalName);
  const fileName = assertSafeMediaFilename(`${assetId}.${ext}`);
  const mediaDir = resolveConfinedPath(paths.projectsDataDir, safeProjectId, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  const targetPath = resolveConfinedPath(mediaDir, fileName);
  writeFileAtomicSync(targetPath, buffer);

  const asset: MediaAsset = {
    id: assetId,
    kind,
    originalName: originalName.slice(0, 140),
    fileName,
    mimeType,
    sizeBytes: buffer.length,
    createdAt: new Date().toISOString(),
  };

  const project = store.projects[projectIndex];
  const updatedProject: Project = {
    ...project,
    updatedAt: new Date().toISOString(),
    mediaAssets: [asset, ...(project.mediaAssets ?? [])],
  };

  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });

  return { project: updatedProject, asset };
}

export function duplicateProjectInStore(
  paths: StoragePaths,
  sourceProjectId: string
): { project: Project; projects: Project[]; status: StorageStatusInfo } {
  const safeSourceId = assertSafeIdentifier(sourceProjectId, 'projectId');
  const store = readProjectsStrict(paths);
  const source = store.projects.find((p) => p.id === safeSourceId);
  if (!source) {
    throw new Error('Project not found');
  }

  const newId = generateId('proj');
  const now = new Date().toISOString();

  const sourceDir = resolveConfinedPath(paths.projectsDataDir, safeSourceId);
  const targetDir = resolveConfinedPath(paths.projectsDataDir, newId);
  if (fs.existsSync(sourceDir)) {
    fs.cpSync(sourceDir, targetDir, { recursive: true, force: true });
  }

  const copySuffix = source.language === 'en' ? ' (Copy)' : ' (نسخة)';
  const clonedProject: Project = {
    ...JSON.parse(JSON.stringify(source)),
    id: newId,
    title: `${source.title}${copySuffix}`.slice(0, 140),
    createdAt: now,
    updatedAt: now,
  };

  const updatedStore = writeProjectsAtomic(paths, {
    ...store,
    projects: [clonedProject, ...store.projects],
  });
  const status = getStorageStatus(paths);
  return { project: clonedProject, projects: updatedStore.projects, status };
}

export function removeProjectDataFolder(paths: StoragePaths, projectId: string): void {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const projectDir = resolveConfinedPath(paths.projectsDataDir, safeProjectId);
  if (fs.existsSync(projectDir)) {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
}

export function resolveRecordingPath(
  paths: StoragePaths,
  projectId: string,
  fileName: string
): string {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const safeName = assertSafeAudioFilename(fileName);
  return resolveConfinedPath(paths.projectsDataDir, safeProjectId, 'recordings', safeName);
}

export function resolveMediaPath(
  paths: StoragePaths,
  projectId: string,
  fileName: string
): string {
  const safeProjectId = assertSafeIdentifier(projectId, 'projectId');
  const safeName = assertSafeMediaFilename(fileName);
  return resolveConfinedPath(paths.projectsDataDir, safeProjectId, 'media', safeName);
}

export function saveChannelLogoFile(
  paths: StoragePaths,
  originalName: string,
  mimeType: string,
  buffer: Buffer
): {
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
} {
  const rawExt = path.extname(originalName).toLowerCase().replace('.', '');
  const allowedImageExts = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];
  let ext = allowedImageExts.includes(rawExt) ? rawExt : '';
  if (!ext) {
    const lowerMime = mimeType.toLowerCase();
    if (lowerMime.includes('svg')) ext = 'svg';
    else if (lowerMime.includes('webp')) ext = 'webp';
    else if (lowerMime.includes('gif')) ext = 'gif';
    else if (lowerMime.includes('jpeg') || lowerMime.includes('jpg')) ext = 'jpg';
    else ext = 'png';
  }
  const logoId = generateId('logo');
  const fileName = assertSafeChannelLogoFilename(`${logoId}.${ext}`);
  fs.mkdirSync(paths.channelLogosDir, { recursive: true });
  const targetPath = resolveConfinedPath(paths.channelLogosDir, fileName);
  writeFileAtomicSync(targetPath, buffer);
  return {
    fileName,
    originalName: (originalName || fileName).slice(0, 140),
    mimeType: mimeType || 'image/png',
    sizeBytes: buffer.length,
  };
}

export function resolveChannelLogoPath(paths: StoragePaths, fileName: string): string {
  const safeName = assertSafeChannelLogoFilename(fileName);
  return resolveConfinedPath(paths.channelLogosDir, safeName);
}

export function deleteChannelLogoFile(paths: StoragePaths, fileName: string): boolean {
  const target = resolveChannelLogoPath(paths, fileName);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
    return true;
  }
  return false;
}

// ---------- Custom Reusable Characters, Templates, Settings & Snapshots ----------

export function readCustomCharacters(paths: StoragePaths): CharacterTemplate[] {
  if (!fs.existsSync(paths.charactersFile)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.charactersFile, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomCharacter(
  paths: StoragePaths,
  tpl: CharacterTemplate
): CharacterTemplate[] {
  const existing = readCustomCharacters(paths).filter((c) => c.id !== tpl.id);
  const next = [{ ...tpl, isBuiltIn: false, createdAt: tpl.createdAt || new Date().toISOString() }, ...existing];
  writeFileAtomicSync(paths.charactersFile, JSON.stringify(next, null, 2));
  return next;
}

export function deleteCustomCharacter(
  paths: StoragePaths,
  charId: string
): CharacterTemplate[] {
  const next = readCustomCharacters(paths).filter((c) => c.id !== charId);
  writeFileAtomicSync(paths.charactersFile, JSON.stringify(next, null, 2));
  return next;
}

export function readCustomTemplates(paths: StoragePaths): ProjectTemplate[] {
  if (!fs.existsSync(paths.templatesFile)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.templatesFile, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplate(
  paths: StoragePaths,
  tpl: ProjectTemplate
): ProjectTemplate[] {
  const existing = readCustomTemplates(paths).filter((t) => t.id !== tpl.id);
  const next = [{ ...tpl, isBuiltIn: false, createdAt: tpl.createdAt || new Date().toISOString() }, ...existing];
  writeFileAtomicSync(paths.templatesFile, JSON.stringify(next, null, 2));
  return next;
}

export function deleteCustomTemplate(
  paths: StoragePaths,
  templateId: string
): ProjectTemplate[] {
  const next = readCustomTemplates(paths).filter((t) => t.id !== templateId);
  writeFileAtomicSync(paths.templatesFile, JSON.stringify(next, null, 2));
  return next;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  editorMode: 'pro',
  previewQuality: 'high',
  defaultAspectRatio: '16:9',
  autoSaveIntervalMs: 450,
  defaultFps: 24,
  aiModel: 'gemini-4-hydrogen',
  enableAutoLipSync: true,
  enableAutoBlink: true,
  licensePlan: 'free_desktop',
  savedChannelLogo: null,
};

const MAX_REUSABLE_ASSET_BYTES = 25 * 1024 * 1024;

export function readReusableLibraryAssets(paths: StoragePaths): ReusableLibraryAsset[] {
  if (!fs.existsSync(paths.reusableAssetsFile)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.reusableAssetsFile, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('Reusable assets library is not an array');
    return parsed.filter((asset): asset is ReusableLibraryAsset => {
      if (!asset || typeof asset.id !== 'string' || typeof asset.fileName !== 'string'
        || typeof asset.originalName !== 'string' || typeof asset.mimeType !== 'string'
        || typeof asset.createdAt !== 'string' || !Number.isSafeInteger(asset.sizeBytes)
        || asset.sizeBytes < 0 || !['image', 'audio', 'video'].includes(asset.kind)) return false;
      const mime = asset.mimeType.toLowerCase();
      if (asset.kind === 'image') return /^image\/(?:png|jpeg|webp|gif)$/.test(mime);
      if (asset.kind === 'audio') return /^audio\/(?:mpeg|mp3|wav|ogg|mp4|m4a|x-m4a|aac)$/.test(mime);
      return /^video\/(?:mp4|webm)$/.test(mime);
    });
  } catch {
    throw new Error('Reusable assets library is corrupted; the library file was not changed.');
  }
}

function reusableAssetExtension(kind: ReusableLibraryAssetKind, mimeType: string): string {
  const allowedByKind: Record<ReusableLibraryAssetKind, RegExp> = {
    image: /^image\/(?:png|jpeg|webp|gif)$/i,
    audio: /^audio\/(?:mpeg|mp3|wav|ogg|mp4|m4a|x-m4a|aac)$/i,
    video: /^video\/(?:mp4|webm)$/i,
  };
  if (!allowedByKind[kind].test(mimeType)) throw new Error('Invalid reusable asset MIME type for the selected category');
  const mimeExtensions: Record<string, string> = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
    'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg',
    'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'm4a',
    'video/mp4': 'mp4', 'video/webm': 'webm',
  };
  const extension = mimeExtensions[mimeType.toLowerCase()];
  if (!extension) throw new Error('Unsupported reusable asset MIME type');
  return extension;
}

export function saveReusableLibraryAsset(
  paths: StoragePaths,
  kind: ReusableLibraryAssetKind,
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  meta?: { tags?: string[]; description?: string; category?: string }
): { asset: ReusableLibraryAsset; assets: ReusableLibraryAsset[]; deduplicated?: boolean } {
  if (!buffer.length || buffer.length > MAX_REUSABLE_ASSET_BYTES) {
    throw new Error('Invalid reusable asset size: maximum is 25 MB');
  }
  if (!['image', 'audio', 'video'].includes(kind)) throw new Error('Invalid reusable asset kind');
  const cleanName = path.basename(String(originalName || 'asset')).replace(/[\r\n\0]/g, '').slice(0, 140) || 'asset';
  const normalizedMimeType = String(mimeType).split(';', 1)[0].trim().toLowerCase();
  const extension = reusableAssetExtension(kind, normalizedMimeType);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const existingAssets = readReusableLibraryAssets(paths);

  // Deduplicate identical binary assets by SHA-256 hash
  const duplicate = existingAssets.find((item) => item.sha256 === sha256 && item.kind === kind);
  if (duplicate) {
    try {
      const dupPath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(duplicate.fileName));
      if (fs.existsSync(dupPath)) {
        return { asset: duplicate, assets: existingAssets, deduplicated: true };
      }
    } catch {
      // fall through and re-save if file missing
    }
  }

  if (existingAssets.length >= 500) throw new Error('Invalid reusable asset library: maximum of 500 assets reached');
  const id = generateId('lib');
  const fileName = assertSafeMediaFilename(`${id}.${extension}`);
  fs.mkdirSync(paths.reusableAssetsDir, { recursive: true });
  const targetPath = resolveConfinedPath(paths.reusableAssetsDir, fileName);
  writeFileAtomicSync(targetPath, buffer);

  const cleanTags = Array.isArray(meta?.tags)
    ? meta!.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15)
    : undefined;

  const asset: ReusableLibraryAsset = {
    id,
    kind,
    originalName: cleanName,
    fileName,
    mimeType: normalizedMimeType,
    sizeBytes: buffer.length,
    sha256,
    tags: cleanTags,
    description: typeof meta?.description === 'string' ? meta.description.trim().slice(0, 400) : undefined,
    category: typeof meta?.category === 'string' ? meta.category.trim().slice(0, 60) : undefined,
    createdAt: new Date().toISOString(),
  };
  const assets = [asset, ...existingAssets];
  try {
    writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(assets, null, 2));
  } catch (error) {
    fs.rmSync(targetPath, { force: true });
    throw error;
  }
  return { asset, assets, deduplicated: false };
}

export function updateReusableLibraryAssetMetadata(
  paths: StoragePaths,
  assetId: string,
  patch: { originalName?: string; tags?: string[]; description?: string; category?: string }
): ReusableLibraryAsset[] {
  const safeId = assertSafeIdentifier(assetId, 'assetId');
  const assets = readReusableLibraryAssets(paths);
  const idx = assets.findIndex((a) => a.id === safeId);
  if (idx === -1) throw new Error('Reusable asset not found');
  const current = assets[idx];
  const updated: ReusableLibraryAsset = {
    ...current,
    originalName:
      typeof patch.originalName === 'string' && patch.originalName.trim()
        ? path.basename(patch.originalName.trim()).replace(/[\r\n\0]/g, '').slice(0, 140)
        : current.originalName,
    tags: Array.isArray(patch.tags)
      ? patch.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15)
      : current.tags,
    description:
      typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 400)
        : current.description,
    category:
      typeof patch.category === 'string'
        ? patch.category.trim().slice(0, 60)
        : current.category,
  };
  const next = [...assets];
  next[idx] = updated;
  writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(next, null, 2));
  return next;
}

function assertSafeBundleZipEntries(zip: JSZip): void {
  const allEntries = Object.values(zip.files) as any[];
  if (allEntries.length > 2000) throw new Error('Archive contains too many entries');
  for (const entry of allEntries) {
    const rawName = String(entry.unsafeOriginalName ?? entry.name ?? '');
    const norm = rawName.replace(/\\/g, '/');
    if (!norm || norm.includes('\0') || norm.startsWith('/') || /^[a-z]:/i.test(norm) || norm.split('/').some((s: string) => s === '..')) {
      throw new Error('Archive contains unsafe file path');
    }
    const unixMode = typeof entry.unixPermissions === 'number' ? entry.unixPermissions & 0o170000 : 0;
    if (unixMode === 0o120000) throw new Error('Archive contains disallowed symbolic link');
  }
}

export async function exportReusableLibraryBundle(paths: StoragePaths): Promise<Buffer> {
  const assets = readReusableLibraryAssets(paths);
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), assets }, null, 2));
  for (const asset of assets) {
    try {
      const filePath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(asset.fileName));
      if (fs.existsSync(filePath)) {
        zip.file(`files/${asset.fileName}`, fs.readFileSync(filePath));
      }
    } catch {
      // skip missing
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function importReusableLibraryBundle(
  paths: StoragePaths,
  zipBuffer: Buffer
): Promise<{ importedCount: number; deduplicatedCount: number; assets: ReusableLibraryAsset[] }> {
  const zip = await JSZip.loadAsync(zipBuffer, { checkCRC32: true, createFolders: false });
  assertSafeBundleZipEntries(zip);
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) throw new Error('Library bundle missing manifest.json');
  const parsed = JSON.parse(await manifestFile.async('string'));
  const entries = Array.isArray(parsed?.assets) ? parsed.assets : [];
  let importedCount = 0;
  let deduplicatedCount = 0;
  let currentAssets = readReusableLibraryAssets(paths);
  for (const item of entries) {
    if (!item || typeof item.fileName !== 'string' || !['image', 'audio', 'video'].includes(item.kind)) continue;
    const safeName = assertSafeMediaFilename(item.fileName);
    const fileEntry = zip.file(`files/${safeName}`);
    if (!fileEntry || fileEntry.dir) continue;
    const buf = await fileEntry.async('nodebuffer');
    const res = saveReusableLibraryAsset(paths, item.kind, item.originalName || safeName, item.mimeType || 'application/octet-stream', buf, {
      tags: item.tags,
      description: item.description,
      category: item.category,
    });
    currentAssets = res.assets;
    if (res.deduplicated) deduplicatedCount += 1;
    else importedCount += 1;
  }
  return { importedCount, deduplicatedCount, assets: currentAssets };
}

export async function exportProjectShareBundle(paths: StoragePaths, projectId: string): Promise<Buffer> {
  const safeId = assertSafeIdentifier(projectId, 'projectId');
  const store = readProjectsStrict(paths);
  const project = store.projects.find((p) => p.id === safeId);
  if (!project) throw new Error('Project not found');
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify({ studioVersion: STUDIO_VERSION, schemaVersion: SCHEMA_VERSION, project }, null, 2));
  const recDir = resolveConfinedPath(paths.projectsDataDir, safeId, 'recordings');
  if (fs.existsSync(recDir)) {
    for (const name of fs.readdirSync(recDir)) {
      const full = resolveConfinedPath(recDir, name);
      if (fs.statSync(full).isFile()) zip.file(`recordings/${name}`, fs.readFileSync(full));
    }
  }
  const mediaDir = resolveConfinedPath(paths.projectsDataDir, safeId, 'media');
  if (fs.existsSync(mediaDir)) {
    for (const name of fs.readdirSync(mediaDir)) {
      const full = resolveConfinedPath(mediaDir, name);
      if (fs.statSync(full).isFile()) zip.file(`media/${name}`, fs.readFileSync(full));
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function importProjectShareBundle(paths: StoragePaths, zipBuffer: Buffer): Promise<Project> {
  const zip = await JSZip.loadAsync(zipBuffer, { checkCRC32: true, createFolders: false });
  assertSafeBundleZipEntries(zip);
  const projFile = zip.file('project.json');
  if (!projFile) throw new Error('Project bundle missing project.json');
  const parsed = JSON.parse(await projFile.async('string'));
  const incoming = parsed?.project ?? parsed;
  if (!incoming || typeof incoming.title !== 'string' || !Array.isArray(incoming.scenes)) {
    throw new Error('Invalid project structure in bundle');
  }
  const newId = generateId('proj');
  const now = new Date().toISOString();
  const importedProject: Project = {
    ...incoming,
    id: newId,
    title: `${incoming.title} (مستورد)`,
    createdAt: now,
    updatedAt: now,
  };
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    const name = String(entry.name || '');
    if (name.startsWith('recordings/') && !name.includes('..')) {
      const base = assertSafeAudioFilename(path.basename(name));
      const dest = resolveConfinedPath(paths.projectsDataDir, newId, 'recordings', base);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      writeFileAtomicSync(dest, await entry.async('nodebuffer'));
    } else if (name.startsWith('media/') && !name.includes('..')) {
      const base = assertSafeMediaFilename(path.basename(name));
      const dest = resolveConfinedPath(paths.projectsDataDir, newId, 'media', base);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      writeFileAtomicSync(dest, await entry.async('nodebuffer'));
    }
  }
  const store = readProjectsStrict(paths);
  writeProjectsAtomic(paths, { ...store, projects: [importedProject, ...store.projects] });
  return importedProject;
}

export function resolveReusableLibraryAssetPath(paths: StoragePaths, assetId: string): string {
  const safeId = assertSafeIdentifier(assetId, 'assetId');
  const asset = readReusableLibraryAssets(paths).find((item) => item.id === safeId);
  if (!asset) throw new Error('Reusable asset not found');
  const safeName = assertSafeMediaFilename(asset.fileName);
  return resolveConfinedPath(paths.reusableAssetsDir, safeName);
}

export function deleteReusableLibraryAsset(paths: StoragePaths, assetId: string): ReusableLibraryAsset[] {
  const safeId = assertSafeIdentifier(assetId, 'assetId');
  const assets = readReusableLibraryAssets(paths);
  const target = assets.find((asset) => asset.id === safeId);
  if (!target) throw new Error('Reusable asset not found');
  const next = assets.filter((asset) => asset.id !== safeId);
  writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(next, null, 2));
  const filePath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(target.fileName));
  if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
  return next;
}

export function readStudioSettings(paths: StoragePaths): StudioSettings {
  if (!fs.existsSync(paths.settingsFile)) {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.settingsFile, 'utf8'));
    return { ...DEFAULT_STUDIO_SETTINGS, ...(isRecord(parsed) ? parsed : {}) };
  } catch {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
}

export function writeStudioSettings(
  paths: StoragePaths,
  patch: Partial<StudioSettings>
): StudioSettings {
  const merged: StudioSettings = {
    ...readStudioSettings(paths),
    ...patch,
  };
  writeFileAtomicSync(paths.settingsFile, JSON.stringify(merged, null, 2));
  return merged;
}

export function listProjectSnapshots(
  paths: StoragePaths,
  projectId: string
): ProjectSnapshot[] {
  const safeId = assertSafeIdentifier(projectId, 'projectId');
  const snapPath = resolveConfinedPath(paths.projectsDataDir, safeId, 'snapshots.json');
  if (!fs.existsSync(snapPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createProjectSnapshot(
  paths: StoragePaths,
  projectId: string,
  label: string
): ProjectSnapshot[] {
  const safeId = assertSafeIdentifier(projectId, 'projectId');
  const store = readProjectsStrict(paths);
  const project = store.projects.find((p) => p.id === safeId);
  if (!project) throw new Error('Project not found');

  const existing = listProjectSnapshots(paths, safeId);
  const newSnap: ProjectSnapshot = {
    id: generateId('snap'),
    projectId: safeId,
    createdAt: new Date().toISOString(),
    label: label.trim().slice(0, 100) || 'Snapshot',
    project: JSON.parse(JSON.stringify(project)),
  };
  const next = [newSnap, ...existing].slice(0, 15);
  const snapPath = resolveConfinedPath(paths.projectsDataDir, safeId, 'snapshots.json');
  writeFileAtomicSync(snapPath, JSON.stringify(next, null, 2));
  return next;
}

export function restoreProjectSnapshot(
  paths: StoragePaths,
  projectId: string,
  snapshotId: string
): Project {
  const safeId = assertSafeIdentifier(projectId, 'projectId');
  const snaps = listProjectSnapshots(paths, safeId);
  const target = snaps.find((s) => s.id === snapshotId);
  if (!target) throw new Error('Snapshot not found');

  const store = readProjectsStrict(paths);
  const idx = store.projects.findIndex((p) => p.id === safeId);
  if (idx === -1) throw new Error('Project not found');

  const restored: Project = {
    ...JSON.parse(JSON.stringify(target.project)),
    id: safeId,
    updatedAt: new Date().toISOString(),
  };

  const nextProjects = [...store.projects];
  nextProjects[idx] = restored;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return restored;
}

export function collectDiagnostics(paths: StoragePaths, ffmpegAvailable: boolean) {
  let missingMediaCount = 0;
  const missingFiles: Array<{ projectId: string; projectTitle: string; fileName: string }> = [];

  try {
    const store = readProjectsStrict(paths);
    for (const proj of store.projects) {
      for (const sc of proj.scenes) {
        if (sc.audio) {
          try {
            const p = resolveRecordingPath(paths, proj.id, sc.audio.fileName);
            if (!fs.existsSync(p)) {
              missingMediaCount += 1;
              missingFiles.push({
                projectId: proj.id,
                projectTitle: proj.title,
                fileName: sc.audio.fileName,
              });
            }
          } catch {
            missingMediaCount += 1;
          }
        }
        for (const el of sc.elements ?? []) {
          if (el.type === 'image' && el.assetFileName) {
            try {
              const mp = resolveMediaPath(paths, proj.id, el.assetFileName);
              if (!fs.existsSync(mp)) {
                missingMediaCount += 1;
                missingFiles.push({
                  projectId: proj.id,
                  projectTitle: proj.title,
                  fileName: el.assetFileName,
                });
              }
            } catch {
              missingMediaCount += 1;
            }
          }
        }
      }
    }
  } catch {
    // ignore if store corrupted
  }

  let reusableAssetCount = 0;
  let reusableAssetBytes = 0;
  let missingReusableAssetCount = 0;
  let reusableAssetsLibraryCorrupted = false;
  try {
    const reusableAssets = readReusableLibraryAssets(paths);
    reusableAssetCount = reusableAssets.length;
    reusableAssetBytes = reusableAssets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
    for (const asset of reusableAssets) {
      try {
        const assetPath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(asset.fileName));
        if (!fs.existsSync(assetPath)) missingReusableAssetCount += 1;
      } catch {
        missingReusableAssetCount += 1;
      }
    }
  } catch {
    reusableAssetsLibraryCorrupted = true;
  }

  const mem = process.memoryUsage();
  const migrationHistory = readMigrationHistory(paths.baseDir);
  const issues: DiagnosticIssue[] = [];

  if (!ffmpegAvailable) {
    issues.push({
      id: 'diag_ffmpeg_missing',
      severity: 'warning',
      category: 'ffmpeg',
      titleAr: 'محرك FFmpeg غير متوفر',
      titleEn: 'FFmpeg binary unavailable',
      causeAr: 'لم يتم العثور على FFmpeg في حزمة ffmpeg-static أو مسار النظام PATH.',
      causeEn: 'FFmpeg was not found in ffmpeg-static or system PATH.',
      suggestedFixAr: 'تأكد من تثبيت الاعتماديات أو أضف ffmpeg إلى PATH لتفعيل تصدير MP4 H.264/AAC.',
      suggestedFixEn: 'Ensure dependencies are installed or add ffmpeg to PATH to enable MP4 H.264/AAC export.',
    });
  }
  if (missingMediaCount > 0) {
    issues.push({
      id: 'diag_missing_media',
      severity: 'error',
      category: 'media',
      titleAr: `ملفات وسائط مفقودة (${missingMediaCount})`,
      titleEn: `Missing project media files (${missingMediaCount})`,
      causeAr: 'تشير بعض المشاهد إلى تسجيلات صوتية أو صور غير موجودة في مجلد بيانات المشروع.',
      causeEn: 'Some scenes reference audio recordings or images missing from the project data folder.',
      suggestedFixAr: 'استعد نسخة احتياطية سابقة أو أعد استيراد الملفات المفقودة من مكتبة الأصول.',
      suggestedFixEn: 'Restore a previous backup or re-import the missing files from the Asset Library.',
      details: missingFiles.slice(0, 10).map((m) => `${m.projectTitle}: ${m.fileName}`).join(', '),
    });
  }
  if (reusableAssetsLibraryCorrupted || missingReusableAssetCount > 0) {
    issues.push({
      id: 'diag_assets_health',
      severity: reusableAssetsLibraryCorrupted ? 'error' : 'warning',
      category: 'storage',
      titleAr: reusableAssetsLibraryCorrupted ? 'تلف فهرس مكتبة الأصول' : `ملفات مفقودة في مكتبة الأصول (${missingReusableAssetCount})`,
      titleEn: reusableAssetsLibraryCorrupted ? 'Reusable asset library index corrupted' : `Missing reusable asset files (${missingReusableAssetCount})`,
      causeAr: 'فهرس مكتبة الأصول لا يطابق الملفات الفعلية على القرص.',
      causeEn: 'The asset library index does not match the files on disk.',
      suggestedFixAr: 'استعد نسخة احتياطية أو احذف السجلات اليتيمة وأعد استيراد الأصول.',
      suggestedFixEn: 'Restore a backup or remove orphaned entries and re-import assets.',
    });
  }
  const heapMb = Math.round(mem.heapUsed / (1024 * 1024));
  if (heapMb > 1024) {
    issues.push({
      id: 'diag_high_memory',
      severity: 'warning',
      category: 'offline',
      titleAr: `استهلاك ذاكرة مرتفع (${heapMb} MB)`,
      titleEn: `High memory usage (${heapMb} MB)`,
      causeAr: 'المشروع أو جلسة العمل الحالية تحتوي على وسائط أو صفحات كبيرة في الذاكرة.',
      causeEn: 'The current workspace holds large media or workbook pages in memory.',
      suggestedFixAr: 'احفظ المشروع وأعد تشغيل التطبيق أو قلل دقة المعاينة في الإعدادات.',
      suggestedFixEn: 'Save the project and restart the app, or switch preview quality to low in Settings.',
    });
  }

  return {
    studioVersion: STUDIO_VERSION,
    schemaVersion: SCHEMA_VERSION,
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    cpus: os.cpus().length,
    uptimeSec: Math.round(process.uptime()),
    memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
    heapUsedMb: heapMb,
    dataDir: paths.baseDir,
    ffmpegAvailable,
    missingMediaCount,
    missingFiles,
    reusableAssetCount,
    reusableAssetBytes,
    missingReusableAssetCount,
    reusableAssetsLibraryCorrupted,
    migrationHistory,
    issues,
  };
}
