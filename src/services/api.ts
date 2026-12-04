import type { ProviderSettingsUi, ProvidersOverview } from '../types/studio';
import type {
  AppLanguage,
  AspectRatio,
  BuiltInAudioId,
  ChannelLogoConfig,
  CharacterTemplate,
  DataCorruptionDetails,
  DesktopUpdateState,
  DiagnosticIssue,
  ImportedDocumentResult,
  MediaAsset,
  MediaAssetKind,
  Project,
  ProjectSnapshot,
  ProjectTemplate,
  ReusableLibraryAsset,
  ReusableLibraryAssetKind,
  ScormPackageRecord,
  ScormProgressRecord,
  WorkbookOcrResult,
  QuizItem,
  SceneAudioMeta,
  StorageStatusInfo,
  StoreMigrationRecord,
  StudioSettings,
  WorkbookDocument,
} from '../types/studio';
import type {
  DirectorPlanScene,
  DirectorProductionPlan,
  GeneratedLessonDraft,
  OcrExtractResponse,
  WorkbookTutorResponse,
} from '../../server/ai';

export class ApiCorruptionError extends Error {
  public readonly details: DataCorruptionDetails;

  constructor(details: DataCorruptionDetails) {
    super(details.message);
    this.name = 'ApiCorruptionError';
    this.details = details;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (res.status === 422 && data && data.errorCode === 'DATA_CORRUPTED') {
    throw new ApiCorruptionError(data as DataCorruptionDetails);
  }
  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `فشل الطلب (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchProjects(): Promise<{
  projects: Project[];
  status: StorageStatusInfo;
}> {
  const res = await fetch('/api/projects');
  return parseJsonOrThrow(res);
}

export async function createProject(input: {
  title: string;
  description: string;
  language?: AppLanguage;
  aspectRatio?: AspectRatio;
  subject?: string;
  gradeLevel?: string;
  learningObjectives?: string[];
  backgroundMusic?: Project['backgroundMusic'];
  channelLogo?: ChannelLogoConfig | null;
  quizzes?: QuizItem[];
  questionBank?: QuizItem[];
  workbooks?: WorkbookDocument[];
  scenes?: Project['scenes'];
}): Promise<{ project: Project; projects: Project[]; status: StorageStatusInfo }> {
  const res = await fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function duplicateProject(projectId: string): Promise<{
  project: Project;
  projects: Project[];
  status: StorageStatusInfo;
}> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/duplicate`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function saveProject(project: Project): Promise<{
  project: Project;
  status: StorageStatusInfo;
}> {
  const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: project.title,
      description: project.description,
      language: project.language,
      aspectRatio: project.aspectRatio,
      gradeLevel: project.gradeLevel,
      subject: project.subject,
      term: project.term,
      learningObjectives: project.learningObjectives,
      lessonSummary: project.lessonSummary,
      quizzes: project.quizzes,
      questionBank: project.questionBank ?? [],
      workbooks: project.workbooks ?? [],
      backgroundMusic: project.backgroundMusic,
      channelLogo: project.channelLogo ?? null,
      editorMode: project.editorMode,
      scenes: project.scenes,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function deleteProject(projectId: string): Promise<{
  deletedId: string;
  projects: Project[];
  status: StorageStatusInfo;
}> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  return parseJsonOrThrow(res);
}

export async function uploadSceneAudio(
  projectId: string,
  sceneId: string,
  blob: Blob,
  durationSec: number,
  source: 'microphone' | 'imported' | 'procedural' = 'microphone'
): Promise<{ project: Project; audio: SceneAudioMeta }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/scenes/${encodeURIComponent(sceneId)}/audio`,
    {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'audio/webm',
        'X-Audio-Duration': String(durationSec),
        'X-Audio-Source': source,
      },
      body: blob,
    }
  );
  return parseJsonOrThrow(res);
}

export async function deleteSceneAudio(
  projectId: string,
  sceneId: string
): Promise<{ project: Project }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/scenes/${encodeURIComponent(sceneId)}/audio`,
    {
      method: 'DELETE',
    }
  );
  return parseJsonOrThrow(res);
}

export async function uploadProjectMedia(
  projectId: string,
  file: File,
  kind: MediaAssetKind
): Promise<{ project: Project; asset: MediaAsset }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/media`, {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-Media-Kind': kind,
    },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export async function createProceduralProjectAudio(
  projectId: string,
  audioId: BuiltInAudioId
): Promise<{ project: Project; asset: MediaAsset; durationSec: number }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/procedural-audio`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioId }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function importDocumentFile(file: File): Promise<ImportedDocumentResult> {
  const res = await fetch('/api/import/document', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export function getSceneRecordingUrl(projectId: string, fileName: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/recordings/${encodeURIComponent(fileName)}`;
}

export function getProjectMediaUrl(projectId: string, fileName: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/media/${encodeURIComponent(fileName)}`;
}

export function getProjectExportUrl(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/export`;
}

// Shared reusable media library (available to every project on this device).
export async function fetchReusableLibraryAssets(): Promise<{ assets: ReusableLibraryAsset[] }> {
  const res = await fetch('/api/library/assets');
  return parseJsonOrThrow(res);
}

export async function uploadReusableLibraryAsset(
  file: File,
  kind: ReusableLibraryAssetKind
): Promise<{ asset: ReusableLibraryAsset; assets: ReusableLibraryAsset[] }> {
  const res = await fetch('/api/library/assets', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-Asset-Kind': kind,
    },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export async function deleteReusableLibraryAssetApi(assetId: string): Promise<{ assets: ReusableLibraryAsset[] }> {
  const res = await fetch(`/api/library/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' });
  return parseJsonOrThrow(res);
}

export function getReusableLibraryAssetUrl(assetId: string): string {
  return `/api/library/assets/${encodeURIComponent(assetId)}/file`;
}

// Characters & Templates & Settings & Snapshots & Diagnostics
export async function fetchCustomCharacters(): Promise<{ characters: CharacterTemplate[] }> {
  const res = await fetch('/api/characters');
  return parseJsonOrThrow(res);
}

export async function saveCustomCharacterApi(
  tpl: CharacterTemplate
): Promise<{ character: CharacterTemplate; characters: CharacterTemplate[] }> {
  const res = await fetch('/api/characters', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tpl),
  });
  return parseJsonOrThrow(res);
}

export async function deleteCustomCharacterApi(
  charId: string
): Promise<{ characters: CharacterTemplate[] }> {
  const res = await fetch(`/api/characters/${encodeURIComponent(charId)}`, {
    method: 'DELETE',
  });
  return parseJsonOrThrow(res);
}

export async function fetchCustomTemplates(): Promise<{ templates: ProjectTemplate[] }> {
  const res = await fetch('/api/templates');
  return parseJsonOrThrow(res);
}

export async function saveCustomTemplateApi(
  tpl: ProjectTemplate
): Promise<{ template: ProjectTemplate; templates: ProjectTemplate[] }> {
  const res = await fetch('/api/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tpl),
  });
  return parseJsonOrThrow(res);
}

export async function fetchStudioSettings(): Promise<{ settings: StudioSettings }> {
  const res = await fetch('/api/settings');
  return parseJsonOrThrow(res);
}

export async function updateStudioSettings(
  patch: Partial<StudioSettings>
): Promise<{ settings: StudioSettings }> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export function getChannelLogoUrl(fileName: string): string {
  return `/api/channel-logo/file/${encodeURIComponent(fileName)}`;
}

export async function uploadChannelLogoFile(file: File): Promise<{
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const res = await fetch('/api/channel-logo', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'image/png',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export async function deleteChannelLogoFile(fileName: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`/api/channel-logo/${encodeURIComponent(fileName)}`, {
    method: 'DELETE',
  });
  return parseJsonOrThrow(res);
}

export async function fetchDiagnostics(): Promise<{
  studioVersion: string;
  schemaVersion: number;
  nodeVersion: string;
  platform: string;
  arch: string;
  cpus: number;
  uptimeSec: number;
  memoryRssMb: number;
  heapUsedMb: number;
  dataDir: string;
  ffmpegAvailable: boolean;
  missingMediaCount: number;
  missingFiles: Array<{ projectId: string; projectTitle: string; fileName: string }>;
  reusableAssetCount?: number;
  reusableAssetBytes?: number;
  missingReusableAssetCount?: number;
  reusableAssetsLibraryCorrupted?: boolean;
  migrationHistory?: StoreMigrationRecord[];
  issues?: DiagnosticIssue[];
}> {
  const res = await fetch('/api/diagnostics');
  return parseJsonOrThrow(res);
}

export async function fetchStorageMigrations(): Promise<{
  schemaVersion: number;
  appVersion: string;
  dataDir: string;
  history: StoreMigrationRecord[];
}> {
  const res = await fetch('/api/storage/migrations');
  return parseJsonOrThrow(res);
}

export async function fetchUpdateStatus(): Promise<DesktopUpdateState> {
  const res = await fetch('/api/updates/status');
  return parseJsonOrThrow(res);
}

export async function fetchProjectSnapshots(
  projectId: string
): Promise<{ snapshots: ProjectSnapshot[] }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/snapshots`);
  return parseJsonOrThrow(res);
}

export async function createProjectSnapshotApi(
  projectId: string,
  label: string
): Promise<{ snapshots: ProjectSnapshot[] }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label }),
  });
  return parseJsonOrThrow(res);
}

export async function restoreProjectSnapshotApi(
  projectId: string,
  snapshotId: string
): Promise<{ project: Project }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshotId)}/restore`,
    { method: 'POST' }
  );
  return parseJsonOrThrow(res);
}

// Gemini AI API routes
export async function fetchAiStatus(): Promise<{ configured: boolean }> {
  const res = await fetch('/api/ai/status');
  return parseJsonOrThrow(res);
}

export async function generateAiLesson(input: {
  topic: string;
  language: AppLanguage;
  sceneCount: number;
  gradeLevel?: string;
  sourceText?: string;
}): Promise<GeneratedLessonDraft> {
  const res = await fetch('/api/ai/generate-lesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function generateAiDirectorPlan(input: {
  idea: string;
  language: AppLanguage;
  gradeLevel?: string;
  subject?: string;
  aspectRatio?: AspectRatio;
  sceneCount?: number;
}): Promise<DirectorProductionPlan> {
  const res = await fetch('/api/ai/director-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function convertAiScriptToAnimation(input: {
  script: string;
  language: AppLanguage;
}): Promise<DirectorProductionPlan> {
  const res = await fetch('/api/ai/script-to-animation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function generateAiCharacter(input: {
  prompt: string;
  language: AppLanguage;
}): Promise<Omit<CharacterTemplate, 'id'>> {
  const res = await fetch('/api/ai/generate-character', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function generateAiQuiz(input: {
  topic: string;
  lessonText: string;
  questionCount: number;
  language: AppLanguage;
}): Promise<{ items: QuizItem[] }> {
  const res = await fetch('/api/ai/generate-quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function regenerateAiSingleScene(input: {
  projectTitle: string;
  sceneTitle: string;
  narrationText: string;
  instruction: string;
  language: AppLanguage;
}): Promise<DirectorPlanScene> {
  const res = await fetch('/api/ai/regenerate-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function reviewAiQuality(input: {
  projectTitle: string;
  scenesSummary: Array<{ title: string; narrationText: string }>;
  language: AppLanguage;
}): Promise<{
  linguisticSuggestions: string[];
  pedagogicalAdvice: string[];
  factCheckFlags: Array<{ sceneIndex: number; claim: string; note: string }>;
}> {
  const res = await fetch('/api/ai/review-quality', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function enhanceAiScene(input: {
  sceneTitle: string;
  narrationText: string;
  language: AppLanguage;
}): Promise<{
  improvedTitle: string;
  improvedNarration: string;
  visualSuggestion: string;
  keyPointText: string;
}> {
  const res = await fetch('/api/ai/enhance-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function generateAiTts(input: {
  projectId: string;
  sceneId: string;
  text: string;
  language: AppLanguage;
  voiceName?: string;
}): Promise<{ project: Project; audio: SceneAudioMeta }> {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

// FFmpeg MP4 Export routes
export async function fetchExportCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  ffmpegPath: string;
}> {
  const res = await fetch('/api/export/capabilities');
  return parseJsonOrThrow(res);
}

export async function startMp4Export(input: {
  projectId: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
}): Promise<{ jobId: string }> {
  const res = await fetch('/api/export/mp4/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function uploadMp4Frame(
  jobId: string,
  frameIndex: number,
  frameBlob: Blob,
  signal?: AbortSignal
): Promise<{ receivedFrames: number }> {
  const res = await fetch(
    `/api/export/mp4/${encodeURIComponent(jobId)}/frame/${frameIndex}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: frameBlob,
      signal,
    }
  );
  return parseJsonOrThrow(res);
}

export async function finishMp4Export(jobId: string): Promise<{
  status: string;
  encodeProgressPct: number;
  downloadUrl: string;
}> {
  const res = await fetch(`/api/export/mp4/${encodeURIComponent(jobId)}/finish`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function fetchStorageStatus(): Promise<StorageStatusInfo> {
  const res = await fetch('/api/storage/status');
  return parseJsonOrThrow(res);
}

export async function restoreStorageBackup(): Promise<{
  projects: Project[];
  status: StorageStatusInfo;
}> {
  const res = await fetch('/api/storage/restore-backup', { method: 'POST' });
  return parseJsonOrThrow(res);
}

export async function resetStorageClean(): Promise<{
  projects: Project[];
  status: StorageStatusInfo;
}> {
  const res = await fetch('/api/storage/reset-clean', { method: 'POST' });
  return parseJsonOrThrow(res);
}

export async function ocrExtractImage(input: {
  imageBase64: string;
  mimeType: string;
  language: AppLanguage;
}): Promise<OcrExtractResponse> {
  const res = await fetch('/api/ocr/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function workbookTutorApi(input: {
  action: 'explain' | 'summarize' | 'solve_steps' | 'generate_questions' | 'compare_attempt';
  pageNumber: number;
  sourceExcerpt: string;
  userAttempt?: string;
  language: AppLanguage;
}): Promise<WorkbookTutorResponse> {
  const res = await fetch('/api/ai/workbook-tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}



// ---- Providers (AI / TTS / image / video) ----

export async function fetchProviders(): Promise<ProvidersOverview> {
  return parseJsonOrThrow(await fetch('/api/providers'));
}

export async function saveProviderSettings(patch: Partial<ProviderSettingsUi>): Promise<ProvidersOverview> {
  const res = await fetch('/api/providers/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export async function testProviderConnection(id: string): Promise<ProvidersOverview> {
  const res = await fetch(`/api/providers/${encodeURIComponent(id)}/test`, { method: 'POST' });
  const data = await parseJsonOrThrow<{ status: ProvidersOverview }>(res);
  return data.status;
}

export async function fetchProviderModels(id: string): Promise<{ id: string; label?: string }[]> {
  const res = await fetch(`/api/providers/${encodeURIComponent(id)}/models`);
  return (await parseJsonOrThrow<{ models: { id: string; label?: string }[] }>(res)).models;
}

export async function generateProviderImage(input: { projectId: string; prompt: string; size?: string }) {
  const res = await fetch('/api/providers/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<{ saved: { project: Project; asset: unknown }; provider: string; model: string }>(res);
}

export async function startProviderVideo(input: {
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  durationSec?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
}) {
  const res = await fetch('/api/providers/video/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<{ jobId: string; provider: string; model: string }>(res);
}

export async function fetchProviderVideoStatus(jobId: string) {
  const res = await fetch(`/api/providers/video/${encodeURIComponent(jobId)}`);
  return parseJsonOrThrow<{ state: 'pending' | 'running' | 'succeeded' | 'failed'; progress?: number; error?: string; provider: string; ready: boolean }>(res);
}

export async function saveProviderVideoToProject(jobId: string, projectId: string): Promise<{ saved: { project: Project; asset: MediaAsset }; provider: string }> {
  const res = await fetch(`/api/providers/video/${encodeURIComponent(jobId)}/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId }),
  });
  return parseJsonOrThrow<{ saved: { project: Project; asset: MediaAsset }; provider: string }>(res);
}


export async function updateLibraryAssetMetadata(
  assetId: string,
  patch: { originalName?: string; tags?: string[]; description?: string; category?: string }
): Promise<{ assets: ReusableLibraryAsset[] }> {
  const res = await fetch(`/api/library/assets/${encodeURIComponent(assetId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res);
}

export function getLibraryExportUrl(): string {
  return '/api/library/export';
}

export async function importLibraryBundle(
  file: File
): Promise<{ importedCount: number; deduplicatedCount: number; assets: ReusableLibraryAsset[] }> {
  const res = await fetch('/api/library/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip' },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export function getProjectShareBundleUrl(projectId: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/share-bundle`;
}

export async function importProjectShareBundle(file: File): Promise<{ project: Project }> {
  const res = await fetch('/api/projects/import-bundle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip' },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export async function importScormPackageToProject(
  projectId: string,
  file: File
): Promise<{ project: Project; scormPackage: ScormPackageRecord; imported: ImportedDocumentResult }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/scorm/import`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/zip',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
  return parseJsonOrThrow(res);
}

export async function saveScormProgress(
  projectId: string,
  packageId: string,
  itemKey: string,
  progress: Partial<ScormProgressRecord>
): Promise<{ project: Project }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/scorm/${encodeURIComponent(packageId)}/progress`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey, ...progress }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function extractLocalOcrFromImage(input: {
  imageBase64: string;
  language: AppLanguage;
}): Promise<WorkbookOcrResult> {
  const res = await fetch('/api/ocr/local', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export function getDiagnosticsReportUrl(format: 'json' | 'md' = 'md'): string {
  return `/api/diagnostics/report?format=${format}`;
}
