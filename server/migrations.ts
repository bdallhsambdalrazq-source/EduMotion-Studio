import fs from 'node:fs';
import path from 'node:path';
import type {
  Project,
  ProjectsStoreData,
  Scene,
  StoreMigrationRecord,
} from '../src/types/studio';
import {
  createDefaultCamera,
  createDefaultEnvironment,
  createDefaultScene3D,
  generateId,
  SCHEMA_VERSION,
  STUDIO_VERSION,
} from '../src/utils/studioLogic';

export interface StoreMigrationResult {
  migrated: boolean;
  fromVersion: number;
  toVersion: number;
  store: ProjectsStoreData;
  notes: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function migrateScene(raw: Record<string, unknown>, fromVersion: number): Scene {
  const scene = raw as unknown as Scene;
  const migrated: Scene = {
    ...scene,
    audioVolume: typeof scene.audioVolume === 'number' ? scene.audioVolume : 1,
    audioStartOffsetSec:
      typeof scene.audioStartOffsetSec === 'number' ? scene.audioStartOffsetSec : 0,
    audioFadeInSec: typeof scene.audioFadeInSec === 'number' ? scene.audioFadeInSec : 0,
    audioFadeOutSec: typeof scene.audioFadeOutSec === 'number' ? scene.audioFadeOutSec : 0,
    sfxClips: Array.isArray(scene.sfxClips) ? scene.sfxClips : [],
    transition: scene.transition ?? 'fade',
    transitionDurationSec:
      typeof scene.transitionDurationSec === 'number' ? scene.transitionDurationSec : 0.5,
    elements: Array.isArray(scene.elements) ? scene.elements : [],
    subtitles: Array.isArray(scene.subtitles) ? scene.subtitles : [],
    scene3d: scene.scene3d ?? createDefaultScene3D('atom'),
    environment: scene.environment ?? createDefaultEnvironment(),
    camera: scene.camera ?? createDefaultCamera(),
    particles: scene.particles ?? { type: 'none', intensity: 0.5 },
    characters: Array.isArray(scene.characters) ? scene.characters : [],
    chalkboards: Array.isArray(scene.chalkboards) ? scene.chalkboards : [],
    charts: Array.isArray(scene.charts) ? scene.charts : [],
    maps: Array.isArray(scene.maps) ? scene.maps : [],
    simulations: Array.isArray(scene.simulations) ? scene.simulations : [],
    processSteps: Array.isArray(scene.processSteps) ? scene.processSteps : [],
  };

  if (fromVersion < 2 && migrated.elements) {
    migrated.elements = migrated.elements.map((el) => ({
      ...el,
      keyframes: Array.isArray(el.keyframes) ? el.keyframes : [],
    }));
  }

  return migrated;
}

function migrateProject(raw: Record<string, unknown>, fromVersion: number): Project {
  const proj = raw as unknown as Project;
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  return {
    ...proj,
    language: proj.language === 'en' ? 'en' : 'ar',
    aspectRatio:
      proj.aspectRatio === '9:16' || proj.aspectRatio === '1:1' ? proj.aspectRatio : '16:9',
    learningObjectives: Array.isArray(proj.learningObjectives) ? proj.learningObjectives : [],
    quizzes: Array.isArray(proj.quizzes) ? proj.quizzes : [],
    mediaAssets: Array.isArray(proj.mediaAssets) ? proj.mediaAssets : [],
    editorMode: proj.editorMode === 'beginner' ? 'beginner' : 'pro',
    scenes: rawScenes.map((s) =>
      isRecord(s) ? migrateScene(s, fromVersion) : (s as unknown as Scene)
    ),
  };
}

/**
 * Pure idempotent schema migration upgrading v1 / v2 / v3 projects stores to v4 (SCHEMA_VERSION)
 * without losing any user projects, scenes, audio tracks, media metadata, or custom properties.
 */
export function migrateProjectsStore(
  rawData: unknown,
  targetSchemaVersion: number = SCHEMA_VERSION
): StoreMigrationResult {
  if (!isRecord(rawData) || !Array.isArray(rawData.projects)) {
    throw new Error('Cannot migrate invalid store payload');
  }

  const fromVersion =
    typeof rawData.schemaVersion === 'number' && Number.isFinite(rawData.schemaVersion)
      ? rawData.schemaVersion
      : 1;

  if (fromVersion >= targetSchemaVersion) {
    return {
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      store: rawData as unknown as ProjectsStoreData,
      notes: [],
    };
  }

  const notes: string[] = [];
  if (fromVersion < 2) notes.push('v1->v2: initialized scene3d, elements keyframes, and mediaAssets');
  if (fromVersion < 3) notes.push('v2->v3: initialized characters, environment, camera, and chalkboards');
  if (fromVersion < 4) {
    notes.push('v3->v4: added charts, interactive maps, science simulations, and process/code diagrams');
  }

  const migratedProjects = rawData.projects.map((p) => {
    if (!isRecord(p)) throw new Error('Invalid project entry encountered during migration');
    return migrateProject(p, fromVersion);
  });

  const store: ProjectsStoreData = {
    schemaVersion: targetSchemaVersion,
    appVersion: STUDIO_VERSION,
    updatedAt:
      typeof rawData.updatedAt === 'string' && rawData.updatedAt
        ? rawData.updatedAt
        : new Date().toISOString(),
    projects: migratedProjects,
  };

  return {
    migrated: true,
    fromVersion,
    toVersion: targetSchemaVersion,
    store,
    notes,
  };
}

export function getMigrationHistoryPath(baseDir: string): string {
  return path.join(path.resolve(baseDir), 'migration-history.json');
}

export function readMigrationHistory(baseDir: string): StoreMigrationRecord[] {
  const filePath = getMigrationHistoryPath(baseDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as StoreMigrationRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordMigrationEvent(
  baseDir: string,
  entry: Omit<StoreMigrationRecord, 'id' | 'migratedAt'>
): StoreMigrationRecord[] {
  const existing = readMigrationHistory(baseDir);
  const nextRecord: StoreMigrationRecord = {
    id: generateId('mig'),
    migratedAt: new Date().toISOString(),
    ...entry,
  };
  const next = [nextRecord, ...existing].slice(0, 25);
  fs.mkdirSync(path.resolve(baseDir), { recursive: true });
  fs.writeFileSync(getMigrationHistoryPath(baseDir), JSON.stringify(next, null, 2), 'utf8');
  return next;
}
