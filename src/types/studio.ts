export type AppLanguage = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type AspectRatio = '16:9' | '9:16' | '1:1';
export type EditorMode = 'beginner' | 'pro';

export interface SceneAudioMeta {
  fileName: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  recordedAt: string;
  source?: 'microphone' | 'tts' | 'imported' | 'procedural';
}

export type SceneTransitionType = 'none' | 'fade' | 'slide-right' | 'slide-left' | 'zoom';

export type ElementType = 'text' | 'shape' | 'image' | 'video';
export type ShapeKind =
  | 'rect'
  | 'circle'
  | 'pill'
  | 'arrow'
  | 'speech_bubble'
  | 'thought_bubble'
  | 'star'
  | 'callout';
export type KeyframeEasing = 'linear' | 'easeInOut' | 'easeOut' | 'bezier';
export type ElementMaskKind = 'none' | 'rect' | 'circle' | 'arch' | 'star';

export interface ElementKeyframe {
  id: string;
  timeSec: number;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  scale: number; // 0.2..3
  rotationDeg: number; // -360..360
  opacity: number; // 0..1
  easing: KeyframeEasing;
  bezierControlPoints?: [number, number, number, number];
}

export interface CanvasElement {
  id: string;
  type: ElementType;
  label: string;
  x: number; // percentage center 0..100
  y: number; // percentage center 0..100
  width: number; // percentage 5..100
  height: number; // percentage 5..100
  startTimeSec: number;
  durationSec: number;
  rotationDeg: number;
  opacity: number;
  color: string;
  backgroundColor: string;
  fontSize: number;
  text: string;
  shapeKind?: ShapeKind;
  assetId?: string;
  assetFileName?: string;
  /** Volume of the embedded audio stream for video elements (0..2). */
  videoVolume?: number;
  /** Start offset within the source video/audio file, in seconds. */
  videoSourceStartSec?: number;
  /** Playback speed multiplier for video elements (0.25..3, default 1). */
  videoPlaybackRate?: number;
  zIndex?: number;
  locked?: boolean;
  hidden?: boolean;
  groupId?: string;
  mask?: ElementMaskKind;
  fontFamily?: string;
  keyframes: ElementKeyframe[];
}

export type ThreePresetId =
  | 'water_molecule'
  | 'atom'
  | 'solar_system'
  | 'dna_helix'
  | 'geometric_prism'
  | 'terrain_grid'
  | 'cartoon_tutor';

export interface Keyframe3D {
  id: string;
  timeSec: number;
  rotationYDeg: number;
  rotationXDeg: number;
  scale: number;
  posX: number;
  posY: number;
}

export interface Scene3DConfig {
  enabled: boolean;
  preset: ThreePresetId;
  primaryColor: string;
  secondaryColor: string;
  orbitSpeed: number; // rad/sec
  scale: number; // 0.4..2.0
  offsetX: number; // -3..3
  offsetY: number; // -2..2
  keyframes: Keyframe3D[];
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export type MediaAssetKind = 'image' | 'audio' | 'video' | 'document';


export type ReusableLibraryAssetKind = 'image' | 'audio' | 'video';

export interface ReusableLibraryAsset {
  id: string;
  kind: ReusableLibraryAssetKind;
  originalName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  tags?: string[];
  description?: string;
  category?: string;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  kind: MediaAssetKind;
  originalName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

// ---------- Environment, Camera & Effects ----------

export type EnvironmentPresetId =
  | 'solid'
  | 'classroom'
  | 'science_lab'
  | 'home'
  | 'street'
  | 'park'
  | 'space'
  | 'forest'
  | 'ocean'
  | 'city'
  | 'hospital';

export interface SceneEnvironmentConfig {
  preset: EnvironmentPresetId;
  lightingTint: string;
  lightingIntensity: number; // 0..1
  spotlightEnabled: boolean;
  spotlightX: number; // 0..100
  spotlightY: number; // 0..100
  vignette: number; // 0..0.85
  parallaxStrength: number; // 0..1
}

export type ParticleType =
  | 'none'
  | 'rain'
  | 'snow'
  | 'smoke'
  | 'sparks'
  | 'stars'
  | 'bubbles'
  | 'fireflies';

export interface ParticleEffectConfig {
  type: ParticleType;
  intensity: number; // 0.1..1.0
  color?: string;
}

export interface CameraKeyframe {
  id: string;
  timeSec: number;
  x: number; // pan X percentage -45..45
  y: number; // pan Y percentage -45..45
  zoom: number; // 0.7..2.4
  rotationDeg: number; // -25..25
  easing: KeyframeEasing;
}

export interface SceneCameraConfig {
  keyframes: CameraKeyframe[];
  followCharacterId?: string | null;
  shakeIntensity?: number; // 0..1
}

// ---------- Articulated Cartoon Characters & Skeletal Animation ----------

export type CharacterRole =
  | 'student_boy'
  | 'student_girl'
  | 'teacher_male'
  | 'teacher_female'
  | 'scientist'
  | 'doctor'
  | 'engineer'
  | 'robot'
  | 'owl_mascot'
  | 'custom';

export type CharacterGender = 'male' | 'female' | 'neutral';
export type CharacterAgeGroup = 'child' | 'teen' | 'adult';
export type HairStyleId =
  | 'short'
  | 'curly'
  | 'bun'
  | 'hijab'
  | 'long'
  | 'spiky'
  | 'bob'
  | 'bald';
export type OutfitStyleId =
  | 'casual'
  | 'suit'
  | 'lab_coat'
  | 'doctor_coat'
  | 'overalls'
  | 'school_uniform'
  | 'robot_chassis'
  | 'feathers';
export type AccessoryId =
  | 'none'
  | 'glasses'
  | 'graduation_cap'
  | 'headphones'
  | 'hardhat'
  | 'stethoscope'
  | 'bow';

export type FacialExpressionId =
  | 'neutral'
  | 'happy'
  | 'thinking'
  | 'surprised'
  | 'sad'
  | 'speaking';

export type MouthVisemeId = 'closed' | 'aa' | 'ee' | 'oo' | 'mbp' | 'fv';

export type CharacterActionId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'sit'
  | 'wave'
  | 'point'
  | 'explain'
  | 'laugh'
  | 'sad'
  | 'surprised'
  | 'think';

export interface JointPose {
  torsoLeanDeg: number;
  torsoBouncePx: number;
  headTiltDeg: number;
  leftShoulderDeg: number;
  leftElbowDeg: number;
  rightShoulderDeg: number;
  rightElbowDeg: number;
  leftHipDeg: number;
  leftKneeDeg: number;
  rightHipDeg: number;
  rightKneeDeg: number;
  offsetY: number;
}

export interface CharacterActionClip {
  id: string;
  action: CharacterActionId;
  startSec: number;
  endSec: number;
  expression?: FacialExpressionId;
  speedMultiplier?: number;
}

export interface CharacterBoneKeyframe {
  id: string;
  timeSec: number;
  x: number;
  y: number;
  scale: number;
  flipX: boolean;
  expression: FacialExpressionId;
  pose: JointPose;
}

export interface CharacterAppearance {
  role: CharacterRole;
  gender: CharacterGender;
  ageGroup: CharacterAgeGroup;
  skinColor: string;
  hairStyle: HairStyleId;
  hairColor: string;
  eyeColor: string;
  outfitStyle: OutfitStyleId;
  outfitPrimary: string;
  outfitSecondary: string;
  accessory: AccessoryId;
  heightScale?: number;
  widthScale?: number;
  /** Optional imported character portrait/sprite (data URL). */
  customImageUrl?: string;
}

export interface CharacterTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  appearance: CharacterAppearance;
  defaultExpression: FacialExpressionId;
  isBuiltIn?: boolean;
  createdAt?: string;
}

export interface StageCharacterInstance {
  id: string;
  templateId: string;
  name: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100 (anchor near feet/center)
  scale: number; // 0.4..2.2
  flipX: boolean;
  zIndex: number;
  locked?: boolean;
  hidden?: boolean;
  appearance: CharacterAppearance;
  defaultAction: CharacterActionId;
  defaultExpression: FacialExpressionId;
  lipSyncEnabled: boolean;
  use3DAvatar?: boolean;
  manualPose?: Partial<JointPose>;
  actionClips: CharacterActionClip[];
  keyframes: CharacterBoneKeyframe[];
  audioAmplitudeEnvelope?: number[]; // 0..1 sampled ~12Hz for true audio lip-sync
}

// ---------- Interactive Chalkboard / Whiteboard ----------

export interface ChalkStroke {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>; // 0..1 normalized inside board
  revealStartSec: number;
  revealEndSec: number;
}

export interface ChalkboardEquation {
  id: string;
  text: string;
  color?: string;
  fontSize?: number;
  revealSec: number;
}

export interface ChalkboardConfig {
  id: string;
  title: string;
  style: 'chalkboard' | 'whiteboard';
  x: number; // center %
  y: number; // center %
  width: number; // %
  height: number; // %
  startTimeSec: number;
  durationSec: number;
  zIndex: number;
  equations: ChalkboardEquation[];
  strokes: ChalkStroke[];
}

// ---------- Educational Visual Tools (Charts, Maps, Simulations, Code & Process) ----------

export type ChartVisualType = 'bar' | 'line' | 'pie' | 'comparison_table';

export interface ChartSeriesItem {
  id: string;
  name: string;
  color: string;
  values: number[];
}

export interface AnimatedChartConfig {
  id: string;
  title: string;
  chartType: ChartVisualType;
  categories: string[];
  series: ChartSeriesItem[];
  unit?: string;
  x: number; // center %
  y: number; // center %
  width: number; // %
  height: number; // %
  startTimeSec: number;
  durationSec: number;
  zIndex: number;
}

export type MapRegionId =
  | 'world'
  | 'arab_world'
  | 'egypt_nile'
  | 'gulf'
  | 'europe'
  | 'custom_grid';

export interface MapMarkerPoint {
  id: string;
  label: string;
  x: number; // 0..100 inside map canvas
  y: number; // 0..100 inside map canvas
  color: string;
  stepOrder: number;
}

export interface MapRouteArc {
  id: string;
  fromMarkerId: string;
  toMarkerId: string;
  label?: string;
  color: string;
}

export interface InteractiveMapConfig {
  id: string;
  title: string;
  region: MapRegionId;
  highlightLabel?: string;
  markers: MapMarkerPoint[];
  routes: MapRouteArc[];
  x: number;
  y: number;
  width: number;
  height: number;
  startTimeSec: number;
  durationSec: number;
  zIndex: number;
}

export type SimulationPresetId =
  | 'electric_circuit'
  | 'pendulum_gravity'
  | 'optics_refraction'
  | 'states_of_matter'
  | 'photosynthesis'
  | 'accounting_balance';

export interface ScienceSimulationConfig {
  id: string;
  title: string;
  simType: SimulationPresetId;
  paramALabel: string;
  paramAValue: number; // 0..100 normalized slider or real value
  paramBLabel: string;
  paramBValue: number;
  showFormulas: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  startTimeSec: number;
  durationSec: number;
  zIndex: number;
}

export type ProcessDiagramStyle = 'steps' | 'timeline' | 'code_walkthrough';

export interface ProcessStepItem {
  id: string;
  title: string;
  detail: string;
  codeLine?: string;
  revealSec: number;
}

export interface ProcessDiagramConfig {
  id: string;
  title: string;
  style: ProcessDiagramStyle;
  codeLanguage?: string;
  items: ProcessStepItem[];
  x: number;
  y: number;
  width: number;
  height: number;
  startTimeSec: number;
  durationSec: number;
  zIndex: number;
}

// ---------- Educational Quizzes & Royalty-Free Audio ----------

export type QuizQuestionType =
  | 'mcq'
  | 'multi_select'
  | 'true_false'
  | 'short_answer'
  | 'essay'
  | 'fill_blank'
  | 'matching'
  | 'ordering'
  | 'drag_words'
  | 'hotspot'
  | 'math';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizItem {
  id: string;
  type: QuizQuestionType;
  question: string;
  options?: string[];
  correctAnswer: string;
  correctAnswers?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  orderedItems?: string[];
  hotspotTarget?: { x: number; y: number; radiusPct: number; label?: string };
  mathTolerance?: number;
  explanation: string;
  wrongExplanation?: string;
  manualRubric?: string;
  stepByStepSolution?: string[];
  timeLimitSec?: number;
  points?: number;
  attemptsAllowed?: number;
  difficulty?: QuizDifficulty;
  lessonTag?: string;
  sourcePageRef?: number;
}

export type BuiltInAudioId =
  | 'pad_calm'
  | 'pad_science'
  | 'upbeat_kids'
  | 'sfx_chime'
  | 'sfx_pop'
  | 'sfx_chalk'
  | 'sfx_whoosh'
  | 'sfx_success';

export interface ProjectMusicTrack {
  fileName: string;
  originalName: string;
  builtInId?: BuiltInAudioId;
  volume: number; // 0..1
  fadeInSec: number;
  fadeOutSec: number;
  duckingDuringVoice: boolean;
  attribution: string;
}

export interface SceneSfxClip {
  id: string;
  fileName: string;
  label: string;
  startSec: number;
  volume: number;
  attribution: string;
}

// ---------- Scene & Project Core ----------

export interface Scene {
  id: string;
  title: string;
  narrationText: string;
  durationSec: number;
  backgroundColor: string;
  notes: string;
  audio: SceneAudioMeta | null;
  audioVolume?: number; // 0..1
  audioStartOffsetSec?: number;
  audioFadeInSec?: number;
  audioFadeOutSec?: number;
  sfxClips?: SceneSfxClip[];
  transition?: SceneTransitionType;
  transitionDurationSec?: number;
  elements?: CanvasElement[];
  scene3d?: Scene3DConfig;
  subtitles?: SubtitleCue[];
  visualSuggestion?: string;
  environment?: SceneEnvironmentConfig;
  camera?: SceneCameraConfig;
  particles?: ParticleEffectConfig;
  characters?: StageCharacterInstance[];
  chalkboards?: ChalkboardConfig[];
  charts?: AnimatedChartConfig[];
  maps?: InteractiveMapConfig[];
  simulations?: ScienceSimulationConfig[];
  processSteps?: ProcessDiagramConfig[];
  quizCardId?: string;
}

export type WorkbookAnnotationKind =
  | 'pen'
  | 'highlight'
  | 'circle'
  | 'arrow'
  | 'rect'
  | 'line'
  | 'callout'
  | 'text'
  | 'equation'
  | 'redact_mask'
  | 'audio_note'
  | 'table'
  | 'image';

export interface WorkbookAnnotation {
  id: string;
  kind: WorkbookAnnotationKind;
  color: string;
  fillColor?: string;
  strokeWidth?: number;
  opacity?: number;
  points?: Array<{ x: number; y: number }>; // normalized 0..1
  x?: number; // normalized 0..1
  y?: number; // normalized 0..1
  width?: number; // normalized 0..1
  height?: number; // normalized 0..1
  text?: string;
  latex?: string;
  shapeKind?: 'rect' | 'circle' | 'arrow' | 'line' | 'callout';
  audioFileName?: string;
  mediaFileName?: string;
  imageDataUrl?: string;
  fontSize?: number;
  createdAt: string;
}

export interface WorkbookOcrResult {
  extractedText: string;
  equations: string[];
  tables: Array<{ headers: string[]; rows: string[][] }>;
  confidenceLevel: 'high' | 'medium' | 'low';
  uncertainSpans: Array<{ line: string; reason: string }>;
  reviewedByUser: boolean;
  source?: 'ai' | 'local-tesseract';
}

export type WorkbookFontFamily = 'Cairo' | 'Amiri' | 'Tajawal' | 'Noto Naskh Arabic' | 'Inter';

export interface WorkbookCoverConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  author: string;
  subject: string;
  grade: string;
  accentColor: string;
  templateId?: 'lesson_notes' | 'exam_sheet' | 'science_lab' | 'stem_workbook' | 'custom';
}

export interface WorkbookPageData {
  id: string;
  pageNumber: number;
  order: number;
  rotationDeg: 0 | 90 | 180 | 270;
  title?: string;
  dir?: 'rtl' | 'ltr' | 'auto';
  fontFamily?: WorkbookFontFamily;
  contentOrigin?: 'extracted' | 'edited' | 'rebuilt' | 'blank';
  originalText: string;
  editedText: string;
  mediaFileName?: string;
  annotations: WorkbookAnnotation[];
  ocr?: WorkbookOcrResult;
}

export interface WorkbookDocument {
  id: string;
  title: string;
  sourceFileName: string;
  sourceFileType: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'scorm' | 'image' | 'txt';
  mediaFileName?: string;
  createdAt: string;
  updatedAt: string;
  defaultDir?: 'rtl' | 'ltr' | 'auto';
  defaultFont?: WorkbookFontFamily;
  includeToc?: boolean;
  coverConfig?: WorkbookCoverConfig;
  originalImmutableSnapshot: Array<{ pageNumber: number; text: string }>;
  pages: WorkbookPageData[];
}

export type ChannelLogoPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface ChannelLogoConfig {
  enabled: boolean;
  fileName: string;
  originalName: string;
  position: ChannelLogoPosition;
  sizePct: number; // 4..32% of stage width
  opacity: number; // 0.1..1.0
  marginPct?: number; // 1..12%
  channelName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  brandFont?: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  language?: AppLanguage;
  aspectRatio?: AspectRatio;
  gradeLevel?: string;
  subject?: string;
  term?: string;
  learningObjectives?: string[];
  lessonSummary?: string;
  quizzes?: QuizItem[];
  questionBank?: QuizItem[];
  workbooks?: WorkbookDocument[];
  scormPackages?: ScormPackageRecord[];
  coursePlan?: CourseCurriculum;
  quizAttempts?: QuizAttemptRecord[];
  interactiveActivities?: InteractiveActivity[];
  backgroundMusic?: ProjectMusicTrack | null;
  channelLogo?: ChannelLogoConfig | null;
  editorMode?: EditorMode;
  seriesId?: string;
  createdAt: string;
  updatedAt: string;
  scenes: Scene[];
  mediaAssets?: MediaAsset[];
}

export interface ProjectsStoreData {
  schemaVersion: number;
  appVersion: string;
  updatedAt: string;
  projects: Project[];
}

export interface StorageStatusInfo {
  dataFilePath: string;
  backupFilePath: string;
  dataFileExists: boolean;
  dataFileSizeBytes: number;
  backupExists: boolean;
  backupValid: boolean;
  backupProjectCount: number | null;
  backupUpdatedAt: string | null;
  projectCount: number;
}

export interface DataCorruptionDetails {
  errorCode: 'DATA_CORRUPTED';
  message: string;
  reason: string;
  hasValidBackup: boolean;
  backupProjectCount: number | null;
  backupUpdatedAt: string | null;
  rawPreview: string;
}

export interface ProjectExportPayload {
  exportedAt: string;
  studioVersion: string;
  schemaVersion: number;
  project: Project;
}

export interface ScormManifestItem {
  id: string;
  title: string;
  identifierRef?: string;
  launchPath?: string;
  children: ScormManifestItem[];
}

export interface ScormManifestOrganization {
  id: string;
  title: string;
  items: ScormManifestItem[];
}

export interface ScormResourceEntry {
  id: string;
  type: string;
  scormType: 'sco' | 'asset' | 'other';
  href: string;
}

export interface ScormManifestSummary {
  title: string;
  version: string;
  organizations: ScormManifestOrganization[];
  resources: ScormResourceEntry[];
  defaultLaunchPath?: string;
}

export interface ScormProgressRecord {
  lessonStatus: 'not attempted' | 'incomplete' | 'completed' | 'passed' | 'failed' | 'browsed';
  scoreRaw?: string;
  scoreMin?: string;
  scoreMax?: string;
  lessonLocation?: string;
  suspendData?: string;
  sessionTime?: string;
  updatedAt: string;
}

export interface ScormPackageRecord {
  id: string;
  fileName: string;
  title: string;
  importedAt: string;
  manifest: ScormManifestSummary;
  progress: Record<string, ScormProgressRecord>; // keyed by item id or launchPath
}

export interface ImportedDocumentResult {
  fileName: string;
  title?: string;
  fileType: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'scorm' | 'srt' | 'vtt' | 'txt';
  extractedText: string;
  sections: Array<{ title: string; text: string }>;
  tables?: Array<{ title: string; headers: string[]; rows: string[][] }>;
  scormManifest?: ScormManifestSummary;
  warning?: string;
}

export interface DiagnosticIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: 'storage' | 'media' | 'ffmpeg' | 'ai' | 'security' | 'offline';
  titleAr: string;
  titleEn: string;
  causeAr: string;
  causeEn: string;
  suggestedFixAr: string;
  suggestedFixEn: string;
  details?: string;
}

// ---------- Quality, Templates, Snapshots & Settings ----------

export type QualityIssueSeverity = 'error' | 'warning' | 'info';

export interface QualityIssue {
  id: string;
  severity: QualityIssueSeverity;
  category:
    | 'timing'
    | 'contrast'
    | 'subtitles'
    | 'bounds'
    | 'media'
    | 'content'
    | 'factcheck';
  sceneId?: string;
  sceneIndex?: number;
  elementId?: string;
  messageAr: string;
  messageEn: string;
  autoFixType?:
    | 'extend_scene_duration'
    | 'clamp_bounds'
    | 'regenerate_subtitles'
    | 'fix_contrast'
    | 'remove_empty_scene';
}

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  createdAt: string;
  label: string;
  project: Project;
}

export interface ProjectTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  subjectAr: string;
  subjectEn: string;
  aspectRatio: AspectRatio;
  descriptionAr: string;
  descriptionEn: string;
  isBuiltIn?: boolean;
  createdAt?: string;
  project: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>;
}

export interface StudioSettings {
  editorMode: EditorMode;
  previewQuality: 'high' | 'low';
  defaultAspectRatio: AspectRatio;
  autoSaveIntervalMs: number;
  defaultFps: 24 | 30;
  aiModel: string;
  enableAutoLipSync: boolean;
  enableAutoBlink: boolean;
  licensePlan: 'free_desktop' | 'pro_hook';
  language?: AppLanguage;
  sessionRecoveryEnabled?: boolean;
  accessibility?: AccessibilityPreferences;
  savedChannelLogo?: ChannelLogoConfig | null;
}

// ---------- Schema Migrations & Desktop Auto-Updates ----------

export interface StoreMigrationRecord {
  id: string;
  migratedAt: string;
  fromSchemaVersion: number;
  toSchemaVersion: number;
  projectCount: number;
  backupFileName: string;
  notes: string;
}

export type UpdateChannelStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'rolled-back';

export interface PreUpdateBackupInfo {
  id: string;
  createdAt: string;
  reason: string;
  appVersion: string;
  schemaVersion: number;
  fileCount: number;
  totalBytes: number;
  hasSecretsSnapshot: boolean;
  path: string;
}

export interface CompatibilityValidationResult {
  compatible: boolean;
  reason: string;
  requiresMigration: boolean;
}

export interface DesktopUpdateState {
  supported: boolean;
  status: UpdateChannelStatus;
  currentVersion: string;
  schemaVersion: number;
  availableVersion: string | null;
  releaseDate: string | null;
  releaseNotes: string | null;
  downloadPercent: number;
  transferredBytes: number;
  totalBytes: number;
  feedUrl: string;
  lastCheckedAt: string | null;
  errorMessage: string | null;
  lastBackupId: string | null;
}

export interface EduMotionDesktopBridge {
  platform: string;
  setGeminiApiKey: (apiKey: string) => Promise<{ configured: boolean }>;
  getGeminiKeyStatus: () => Promise<{ configured: boolean }>;
  clearGeminiApiKey: () => Promise<{ configured: boolean }>;
  getProviderKeyStatus: () => Promise<{ configured: string[] }>;
  setProviderKey: (id: string, apiKey: string, secretKey?: string) => Promise<{ configured: string[] }>;
  clearProviderKey: (id: string) => Promise<{ configured: string[] }>;
  getDataDirectory: () => Promise<string>;
  getUpdateState: () => Promise<DesktopUpdateState>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  downloadUpdate: () => Promise<DesktopUpdateState>;
  installUpdate: () => Promise<{ installing: boolean; backupId: string }>;
  createPreUpdateBackup: (reason: string) => Promise<PreUpdateBackupInfo>;
  listPreUpdateBackups: () => Promise<PreUpdateBackupInfo[]>;
  restorePreUpdateBackup: (backupId: string) => Promise<PreUpdateBackupInfo>;
  onUpdateEvent: (listener: (state: DesktopUpdateState) => void) => () => void;
}

declare global {
  interface Window {
    edumotionDesktop?: EduMotionDesktopBridge;
  }
}


// ---- مزودو الذكاء الاصطناعي (واجهة الحالة العامة؛ لا تحتوي أي مفتاح) ----
export type ProviderIdUi = 'gemini' | 'openai' | 'anthropic' | 'elevenlabs' | 'runway' | 'luma' | 'kling' | 'openrouter' | 'ollama';
export type ProviderCapabilityUi = 'text' | 'vision' | 'image' | 'video' | 'tts';
export type ProviderTaskUi = 'lesson' | 'script' | 'quiz' | 'ocr' | 'tutor' | 'image' | 'video' | 'tts';

export interface ProviderStatusUi {
  id: ProviderIdUi;
  name: string;
  capabilities: ProviderCapabilityUi[];
  needsSecretKey: boolean;
  docsUrl: string;
  billingNote: string;
  configured: boolean;
  keySource: 'app' | 'env' | 'local' | 'none';
  enabled: boolean;
  models: Partial<Record<ProviderCapabilityUi, string>>;
  defaultModels: Partial<Record<ProviderCapabilityUi, string>>;
  lastTest?: { ok: boolean; at: string; detail?: string; error?: string; code?: string };
  calls: number;
  failures: number;
  lastError?: string;
  lastLatencyMs?: number;
}

export interface ProviderSettingsUi {
  version: 1;
  enabled: Partial<Record<ProviderIdUi, boolean>>;
  models: Partial<Record<ProviderIdUi, Partial<Record<ProviderCapabilityUi, string>>>>;
  routing: Partial<Record<ProviderTaskUi, ProviderIdUi>>;
  fallbacks: Partial<Record<ProviderTaskUi, ProviderIdUi[]>>;
  defaultProvider?: ProviderIdUi;
}

export interface ProvidersOverview {
  providers: ProviderStatusUi[];
  settings: ProviderSettingsUi;
  tasks: Record<ProviderTaskUi, ProviderCapabilityUi>;
}


// ---------- EduMotion Studio 1.0: Course Studio, Document Intelligence, Interactive & Accessibility ----------

export type EducationStageTemplate =
  | 'primary'
  | 'preparatory'
  | 'high_school'
  | 'university'
  | 'vocational';

export interface CourseLesson {
  id: string;
  order: number;
  title: string;
  objectives: string[];
  textContent: string;
  linkedSceneIds: string[];
  linkedWorkbookId?: string;
  activityPrompt: string;
  preQuizId?: string;
  postQuizId?: string;
  estimatedMinutes: number;
}

export interface CourseUnit {
  id: string;
  order: number;
  title: string;
  summary: string;
  lessons: CourseLesson[];
}

export interface CourseCurriculum {
  id: string;
  title: string;
  subtitle: string;
  stage: EducationStageTemplate;
  subject: string;
  author: string;
  coverAccentColor: string;
  includeAutoToc: boolean;
  units: CourseUnit[];
  updatedAt: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  pageNumber?: number;
  mastered?: boolean;
}

export interface GlossaryTerm {
  term: string;
  definition: string;
  pageNumber: number;
}

export interface ChapterSummary {
  pageNumber: number;
  title: string;
  summary: string;
  keyPoints: string[];
}

export interface QuizAttemptRecord {
  id: string;
  studentName: string;
  startedAt: string;
  completedAt: string;
  durationSec: number;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  strengths: string[];
  weaknesses: string[];
}

export type InteractiveActivityKind = 'hotspot_pause' | 'drag_drop' | 'mind_map';

export interface InteractiveDragPair {
  id: string;
  left: string;
  right: string;
}

export interface InteractiveMindMapNode {
  id: string;
  label: string;
  parentId?: string;
  color?: string;
}

export interface InteractiveActivity {
  id: string;
  kind: InteractiveActivityKind;
  title: string;
  sceneId?: string;
  pauseAtSec?: number;
  questionPrompt?: string;
  options?: string[];
  correctOptionIndex?: number;
  dragPairs?: InteractiveDragPair[];
  mindMapNodes?: InteractiveMindMapNode[];
  reusable?: boolean;
}

export interface AccessibilityPreferences {
  fontScale: 100 | 115 | 130;
  highContrast: boolean;
  reduceMotion: boolean;
  screenReaderHints: boolean;
}
