import type {
  AnimatedChartConfig,
  AppLanguage,
  AspectRatio,
  CanvasElement,
  ChalkboardConfig,
  ChannelLogoConfig,
  ChannelLogoPosition,
  ElementType,
  InteractiveMapConfig,
  ProcessDiagramConfig,
  Project,
  ProjectExportPayload,
  Scene,
  Scene3DConfig,
  SceneCameraConfig,
  SceneEnvironmentConfig,
  ScienceSimulationConfig,
  ShapeKind,
  ThreePresetId,
} from '../types/studio';

export const STUDIO_VERSION = '1.0.1';
export const SCHEMA_VERSION = 4;

export interface SceneColorPreset {
  hex: string;
  label: string;
}

export const SCENE_COLOR_PRESETS: SceneColorPreset[] = [
  { hex: '#0F172A', label: 'كحلي ليلي' },
  { hex: '#1E3A8A', label: 'أزرق أكاديمي' },
  { hex: '#065F46', label: 'أخضر زمردي' },
  { hex: '#7C2D12', label: 'طيني دافئ' },
  { hex: '#312E81', label: 'نيلي عميق' },
  { hex: '#F8FAFC', label: 'أبيض سحابي' },
  { hex: '#FEF3C7', label: 'كريمي دافئ' },
  { hex: '#E0F2FE', label: 'سماوي فاتح' },
];

export const DURATION_PRESETS = [5, 8, 12, 15, 20];

export const THREE_PRESET_OPTIONS: Array<{
  id: ThreePresetId;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'water_molecule', labelAr: 'جزيء الماء H₂O', labelEn: 'Water Molecule H₂O' },
  { id: 'atom', labelAr: 'نموذج الذرة المداري', labelEn: 'Orbital Atom Model' },
  { id: 'solar_system', labelAr: 'المجموعة الشمسية', labelEn: 'Solar System' },
  { id: 'dna_helix', labelAr: 'الحمض النووي DNA', labelEn: 'DNA Double Helix' },
  { id: 'geometric_prism', labelAr: 'مجسم هندسي تعليمي', labelEn: 'Geometric Polyhedron' },
  { id: 'terrain_grid', labelAr: 'سطح طبوغرافي رياضي', labelEn: 'Topographic Wave Grid' },
  { id: 'cartoon_tutor', labelAr: 'شخصية كرتونية ثلاثية الأبعاد', labelEn: '3D Articulated Cartoon Tutor' },
];

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

export function sanitizeDuration(value: number): number {
  if (!Number.isFinite(value)) return 5;
  const rounded = Math.round(value);
  if (rounded < 1) return 1;
  if (rounded > 300) return 300;
  return rounded;
}

export function sanitizeHexColor(hex: string): string {
  const trimmed = hex.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return '#0F172A';
}

export function getAspectDimensions(
  aspectRatio: AspectRatio = '16:9',
  quality: '720p' | '1080p' | '4k' = '720p'
): { width: number; height: number } {
  const baseShort = quality === '4k' ? 2160 : quality === '1080p' ? 1080 : 720;
  if (aspectRatio === '9:16') {
    const height = quality === '4k' ? 3840 : quality === '1080p' ? 1920 : 1280;
    return { width: baseShort, height };
  }
  if (aspectRatio === '1:1') {
    const side = quality === '4k' ? 2160 : quality === '1080p' ? 1080 : 720;
    return { width: side, height: side };
  }
  const width = quality === '4k' ? 3840 : quality === '1080p' ? 1920 : 1280;
  return { width, height: baseShort };
}

export function getContrastTextStyle(hexColor: string): {
  isDarkBackground: boolean;
  primaryText: string;
  secondaryText: string;
  badgeBg: string;
  badgeText: string;
} {
  const normalized = sanitizeHexColor(hexColor).slice(1);
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  const isDarkBackground = luminance < 0.36;

  if (isDarkBackground) {
    return {
      isDarkBackground: true,
      primaryText: '#F8FAFC',
      secondaryText: 'rgba(241, 245, 249, 0.85)',
      badgeBg: 'rgba(255, 255, 255, 0.14)',
      badgeText: '#E2E8F0',
    };
  }

  return {
    isDarkBackground: false,
    primaryText: '#0F172A',
    secondaryText: 'rgba(15, 23, 42, 0.80)',
    badgeBg: 'rgba(15, 23, 42, 0.08)',
    badgeText: '#1E293B',
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getProjectTotalDuration(project: Pick<Project, 'scenes'>): number {
  return project.scenes.reduce((acc, scene) => acc + sanitizeDuration(scene.durationSec), 0);
}

export function createDefaultProject(input: {
  title: string;
  description: string;
  language?: AppLanguage;
  aspectRatio?: AspectRatio;
  scenes?: Scene[];
}): Project {
  const now = new Date().toISOString();
  return {
    id: generateId('proj'),
    title: input.title,
    description: input.description,
    language: input.language ?? 'ar',
    aspectRatio: input.aspectRatio ?? '16:9',
    createdAt: now,
    updatedAt: now,
    scenes: input.scenes ?? [createDefaultScene(0)],
  };
}

export function createDefaultScene3D(preset: ThreePresetId = 'atom'): Scene3DConfig {
  return {
    enabled: false,
    preset,
    primaryColor: '#38BDF8',
    secondaryColor: '#F59E0B',
    orbitSpeed: 0.7,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    keyframes: [],
  };
}

export function createDefaultEnvironment(): SceneEnvironmentConfig {
  return {
    preset: 'solid',
    lightingTint: '#FFFFFF',
    lightingIntensity: 0,
    spotlightEnabled: false,
    spotlightX: 50,
    spotlightY: 45,
    vignette: 0.12,
    parallaxStrength: 0.4,
  };
}

export function createDefaultCamera(): SceneCameraConfig {
  return {
    keyframes: [],
    followCharacterId: null,
    shakeIntensity: 0,
  };
}

export function createDefaultChalkboard(
  sceneDurationSec: number,
  options?: Partial<ChalkboardConfig>
): ChalkboardConfig {
  return {
    id: generateId('brd'),
    title: options?.title ?? 'السبورة التفاعلية',
    style: options?.style ?? 'chalkboard',
    x: options?.x ?? 62,
    y: options?.y ?? 45,
    width: options?.width ?? 52,
    height: options?.height ?? 48,
    startTimeSec: options?.startTimeSec ?? 0,
    durationSec: options?.durationSec ?? Math.max(3, sceneDurationSec),
    zIndex: options?.zIndex ?? 12,
    equations: options?.equations ?? [
      { id: generateId('eq'), text: 'E = m · c²', color: '#FEF08A', fontSize: 28, revealSec: 0.5 },
    ],
    strokes: options?.strokes ?? [],
  };
}

export function createDefaultChart(
  sceneDurationSec: number,
  options?: Partial<AnimatedChartConfig>
): AnimatedChartConfig {
  return {
    id: generateId('cht'),
    title: options?.title ?? 'مقارنة الأداء التعليمي والبيانات',
    chartType: options?.chartType ?? 'bar',
    categories: options?.categories ?? ['الربع 1', 'الربع 2', 'الربع 3', 'الربع 4'],
    series: options?.series ?? [
      { id: generateId('ser'), name: 'الإيرادات', color: '#38BDF8', values: [42, 68, 84, 96] },
      { id: generateId('ser'), name: 'التكاليف', color: '#F59E0B', values: [28, 36, 40, 44] },
    ],
    unit: options?.unit ?? '%',
    x: options?.x ?? 52,
    y: options?.y ?? 52,
    width: options?.width ?? 64,
    height: options?.height ?? 56,
    startTimeSec: options?.startTimeSec ?? 0,
    durationSec: options?.durationSec ?? Math.max(3, sceneDurationSec),
    zIndex: options?.zIndex ?? 14,
  };
}

export function createDefaultMap(
  sceneDurationSec: number,
  options?: Partial<InteractiveMapConfig>
): InteractiveMapConfig {
  const m1 = generateId('pin');
  const m2 = generateId('pin');
  const m3 = generateId('pin');
  return {
    id: generateId('map'),
    title: options?.title ?? 'خريطة المسار الجغرافي والتاريخي',
    region: options?.region ?? 'arab_world',
    highlightLabel: options?.highlightLabel ?? 'الوطن العربي وحوض المتوسط',
    markers: options?.markers ?? [
      { id: m1, label: 'القاهرة', x: 54, y: 42, color: '#38BDF8', stepOrder: 1 },
      { id: m2, label: 'الرياض', x: 69, y: 52, color: '#F59E0B', stepOrder: 2 },
      { id: m3, label: 'الرباط', x: 20, y: 34, color: '#22C55E', stepOrder: 3 },
    ],
    routes: options?.routes ?? [
      { id: generateId('rt'), fromMarkerId: m1, toMarkerId: m2, label: 'طريق التجارة', color: '#FBBF24' },
      { id: generateId('rt'), fromMarkerId: m1, toMarkerId: m3, label: 'الامتداد المغاربي', color: '#38BDF8' },
    ],
    x: options?.x ?? 50,
    y: options?.y ?? 52,
    width: options?.width ?? 66,
    height: options?.height ?? 58,
    startTimeSec: options?.startTimeSec ?? 0,
    durationSec: options?.durationSec ?? Math.max(3, sceneDurationSec),
    zIndex: options?.zIndex ?? 13,
  };
}

export function createDefaultSimulation(
  sceneDurationSec: number,
  options?: Partial<ScienceSimulationConfig>
): ScienceSimulationConfig {
  return {
    id: generateId('sim'),
    title: options?.title ?? 'محاكاة قانون أوم والدائرة الكهربائية',
    simType: options?.simType ?? 'electric_circuit',
    paramALabel: options?.paramALabel ?? 'الجهد (V)',
    paramAValue: options?.paramAValue ?? 12,
    paramBLabel: options?.paramBLabel ?? 'المقاومة (Ω)',
    paramBValue: options?.paramBValue ?? 4,
    showFormulas: options?.showFormulas ?? true,
    x: options?.x ?? 52,
    y: options?.y ?? 52,
    width: options?.width ?? 64,
    height: options?.height ?? 56,
    startTimeSec: options?.startTimeSec ?? 0,
    durationSec: options?.durationSec ?? Math.max(3, sceneDurationSec),
    zIndex: options?.zIndex ?? 15,
  };
}

export function createDefaultProcessDiagram(
  sceneDurationSec: number,
  options?: Partial<ProcessDiagramConfig>
): ProcessDiagramConfig {
  return {
    id: generateId('prc'),
    title: options?.title ?? 'خطوات التنفيذ المرحلية',
    style: options?.style ?? 'steps',
    codeLanguage: options?.codeLanguage ?? 'python',
    items: options?.items ?? [
      { id: generateId('stp'), title: '1. تحديد المدخلات', detail: 'تهيئة المعطيات الأولية للدرس', codeLine: 'total = 0', revealSec: 0.4 },
      { id: generateId('stp'), title: '2. المعالجة والحساب', detail: 'تنفيذ القاعدة أو الخوارزمية خطوة بخطوة', codeLine: 'for x in scores: total += x', revealSec: 2.0 },
      { id: generateId('stp'), title: '3. النتيجة النهائية', detail: 'عرض المخرج والتحقق من صحته', codeLine: 'print(total / len(scores))', revealSec: 3.6 },
    ],
    x: options?.x ?? 52,
    y: options?.y ?? 52,
    width: options?.width ?? 64,
    height: options?.height ?? 56,
    startTimeSec: options?.startTimeSec ?? 0,
    durationSec: options?.durationSec ?? Math.max(3, sceneDurationSec),
    zIndex: options?.zIndex ?? 16,
  };
}

export function createDefaultElement(
  type: ElementType,
  sceneDurationSec: number,
  options?: {
    shapeKind?: ShapeKind;
    text?: string;
    assetId?: string;
    assetFileName?: string;
    label?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    color?: string;
    backgroundColor?: string;
  }
): CanvasElement {
  const baseDuration = Math.max(2, Math.min(sceneDurationSec, 6));
  const isShape = type === 'shape';
  const isImage = type === 'image' || type === 'video';
  const defaultX = options?.x ?? 50;
  const defaultY = options?.y ?? (type === 'text' ? 76 : 30);

  return {
    id: generateId('el'),
    type,
    label:
      options?.label ??
      (type === 'text'
        ? 'نص توضيحي'
        : isShape
        ? 'شكل تعليمي'
        : type === 'image'
        ? 'صورة مرفقة'
        : 'مقطع مرفق'),
    x: defaultX,
    y: defaultY,
    width: options?.width ?? (isImage ? 34 : isShape ? 24 : 54),
    height: options?.height ?? (isImage ? 34 : isShape ? 16 : 14),
    startTimeSec: 0.3,
    durationSec: baseDuration,
    rotationDeg: 0,
    opacity: 1,
    color: options?.color ?? '#FFFFFF',
    backgroundColor:
      options?.backgroundColor ?? (isShape ? '#2563EB' : 'rgba(15, 23, 42, 0.55)'),
    fontSize: 24,
    text: options?.text ?? (type === 'text' ? 'نقطة تعليمية مهمة' : ''),
    shapeKind: options?.shapeKind ?? 'rect',
    assetId: options?.assetId,
    assetFileName: options?.assetFileName,
    zIndex: 20,
    locked: false,
    hidden: false,
    mask: 'none',
    fontFamily: 'Cairo',
    keyframes: [
      {
        id: generateId('kf'),
        timeSec: 0,
        x: defaultX,
        y: Math.min(92, defaultY + 4),
        scale: 0.88,
        rotationDeg: 0,
        opacity: 1,
        easing: 'easeOut',
      },
      {
        id: generateId('kf'),
        timeSec: 0.7,
        x: defaultX,
        y: defaultY,
        scale: 1,
        rotationDeg: 0,
        opacity: 1,
        easing: 'easeOut',
      },
    ],
  };
}

export function createDefaultScene(index: number): Scene {
  const paletteIndex = index % SCENE_COLOR_PRESETS.length;
  return {
    id: generateId('scn'),
    title: `المشهد ${index + 1}`,
    narrationText: '',
    durationSec: 8,
    backgroundColor: SCENE_COLOR_PRESETS[paletteIndex].hex,
    notes: '',
    audio: null,
    audioVolume: 1,
    audioStartOffsetSec: 0,
    audioFadeInSec: 0,
    audioFadeOutSec: 0,
    sfxClips: [],
    transition: 'fade',
    transitionDurationSec: 0.5,
    elements: [],
    scene3d: createDefaultScene3D('atom'),
    subtitles: [],
    environment: createDefaultEnvironment(),
    camera: createDefaultCamera(),
    particles: { type: 'none', intensity: 0.5 },
    characters: [],
    chalkboards: [],
    charts: [],
    maps: [],
    simulations: [],
    processSteps: [],
  };
}

export function reorderScenes(scenes: Scene[], fromIndex: number, toIndex: number): Scene[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= scenes.length ||
    toIndex >= scenes.length ||
    fromIndex === toIndex
  ) {
    return scenes;
  }
  const copy = [...scenes];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function filterProjects(projects: Project[], query: string): Project[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return projects;
  return projects.filter((project) => {
    const inTitle = project.title.toLowerCase().includes(normalized);
    const inDesc = project.description.toLowerCase().includes(normalized);
    const inSubject = (project.subject ?? '').toLowerCase().includes(normalized);
    const inGrade = (project.gradeLevel ?? '').toLowerCase().includes(normalized);
    const inScenes = project.scenes.some(
      (s) =>
        s.title.toLowerCase().includes(normalized) ||
        s.narrationText.toLowerCase().includes(normalized)
    );
    return inTitle || inDesc || inSubject || inGrade || inScenes;
  });
}

export function buildProjectExportPayload(
  project: Project,
  exportedAt: string = new Date().toISOString()
): ProjectExportPayload {
  return {
    exportedAt,
    studioVersion: STUDIO_VERSION,
    schemaVersion: SCHEMA_VERSION,
    project,
  };
}

export function formatArabicDate(isoString: string, lang: 'ar' | 'en' = 'ar'): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function makeSafeExportFilename(
  title: string,
  ext: 'json' | 'mp4' | 'html' | 'srt' | 'pdf' | 'pptx' | 'docx' | 'zip' | 'webm' | 'csv' = 'json'
): string {
  const cleaned = title
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/\s+/g, '-');
  return `${cleaned || 'edumotion-project'}-edumotion.${ext}`;
}

const VALID_LOGO_POSITIONS: ChannelLogoPosition[] = [
  'top-right',
  'top-left',
  'bottom-right',
  'bottom-left',
];

export function normalizeChannelLogo(raw: unknown): ChannelLogoConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const fileName = typeof obj.fileName === 'string' ? obj.fileName.trim() : '';
  if (!fileName || !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|svg)$/.test(fileName)) {
    return null;
  }
  const rawPos = obj.position as ChannelLogoPosition;
  const position: ChannelLogoPosition = VALID_LOGO_POSITIONS.includes(rawPos)
    ? rawPos
    : 'top-left';
  const sizeNum = Number(obj.sizePct);
  const sizePct = Number.isFinite(sizeNum) ? Math.max(4, Math.min(32, Math.round(sizeNum))) : 12;
  const opNum = Number(obj.opacity);
  const opacity = Number.isFinite(opNum)
    ? Math.max(0.1, Math.min(1, Math.round(opNum * 100) / 100))
    : 0.9;
  const marginNum = Number(obj.marginPct);
  const marginPct = Number.isFinite(marginNum)
    ? Math.max(1, Math.min(12, Math.round(marginNum * 10) / 10))
    : 3;

  const brandColorHex = (val: unknown): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const t = val.trim();
    return /^#[0-9A-Fa-f]{6}$/.test(t) ? t.toUpperCase() : undefined;
  };

  return {
    enabled: obj.enabled === true,
    fileName,
    originalName:
      typeof obj.originalName === 'string' && obj.originalName.trim()
        ? obj.originalName.trim().slice(0, 140)
        : fileName,
    position,
    sizePct,
    opacity,
    marginPct,
    channelName:
      typeof obj.channelName === 'string' && obj.channelName.trim()
        ? obj.channelName.trim().slice(0, 80)
        : undefined,
    primaryColor: brandColorHex(obj.primaryColor),
    secondaryColor: brandColorHex(obj.secondaryColor),
    brandFont:
      typeof obj.brandFont === 'string' && obj.brandFont.trim()
        ? obj.brandFont.trim().slice(0, 40)
        : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

export function getChannelLogoFileUrl(fileName: string): string {
  return `/api/channel-logo/file/${encodeURIComponent(fileName)}`;
}

