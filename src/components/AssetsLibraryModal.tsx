import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  Search,
  Shapes,
  Sparkles,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  BuiltInAudioId,
  CanvasElement,
  EnvironmentPresetId,
  ParticleType,
  Project,
  ProjectMusicTrack,
  ReusableLibraryAsset,
  ReusableLibraryAssetKind,
  SceneSfxClip,
} from '../types/studio';
import {
  BUILT_IN_AUDIO_CATALOG,
  BUILT_IN_ENVIRONMENTS,
  BUILT_IN_PARTICLES,
  BUILT_IN_VECTOR_ITEMS,
  EDUCATIONAL_FONT_OPTIONS,
} from '../utils/studioTemplates';
import { synthesizeBuiltInWav } from '../utils/proceduralAudio';
import { createDefaultElement, generateId } from '../utils/studioLogic';
import {
  createProceduralProjectAudio,
  deleteReusableLibraryAssetApi,
  fetchReusableLibraryAssets,
  getReusableLibraryAssetUrl,
  uploadProjectMedia,
  uploadReusableLibraryAsset,
  getLibraryExportUrl,
  importLibraryBundle,
  getProjectShareBundleUrl,
} from '../services/api';

interface AssetsLibraryModalProps {
  isOpen: boolean;
  language: AppLanguage;
  projectId: string | null;
  onProjectUpdated: (project: Project) => void;
  hasActiveScene: boolean;
  sceneDurationSec: number;
  sceneElapsedSec: number;
  onClose: () => void;
  onApplyEnvironment: (preset: EnvironmentPresetId, baseColor: string) => void;
  onInsertElement: (el: CanvasElement) => void;
  onApplyParticles: (type: ParticleType) => void;
  onAttachMusicTrack: (track: ProjectMusicTrack) => void;
  onAttachSceneSfx: (clip: SceneSfxClip) => void;
  onOpenCharacterStudio: () => void;
  onOpenImportModal: () => void;
}

type AssetTab = 'environments' | 'vectors' | 'effects' | 'audio' | 'fonts' | 'my-assets';

export function AssetsLibraryModal({
  isOpen,
  language,
  projectId,
  onProjectUpdated,
  hasActiveScene,
  sceneDurationSec,
  sceneElapsedSec,
  onClose,
  onApplyEnvironment,
  onInsertElement,
  onApplyParticles,
  onAttachMusicTrack,
  onAttachSceneSfx,
  onOpenCharacterStudio,
  onOpenImportModal,
}: AssetsLibraryModalProps) {
  const [tab, setTab] = useState<AssetTab>('environments');
  const [search, setSearch] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('edumotion_fav_assets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioBusyId, setAudioBusyId] = useState<string | null>(null);
  const [libraryAssets, setLibraryAssets] = useState<ReusableLibraryAsset[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryBusyId, setLibraryBusyId] = useState<string | null>(null);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const bundleInputRef = useRef<HTMLInputElement | null>(null);
  const [libraryNotice, setLibraryNotice] = useState<string | null>(null);

  const handleImportLibraryBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLibraryBusyId('import-bundle');
    setLibraryError(null);
    setLibraryNotice(null);
    try {
      const res = await importLibraryBundle(file);
      setLibraryAssets(res.assets);
      setLibraryNotice(
        language === 'ar'
          ? `تم استيراد ${res.importedCount} أصلًا جديدًا (وتخطي ${res.deduplicatedCount} أصلًا مكررًا عبر SHA-256).`
          : `Imported ${res.importedCount} new assets (${res.deduplicatedCount} deduplicated via SHA-256).`
      );
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Failed to import library bundle');
    } finally {
      setLibraryBusyId(null);
    }
  };
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const toggleFav = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('edumotion_fav_assets', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const q = search.trim().toLowerCase();

  const filteredEnvs = useMemo(
    () =>
      BUILT_IN_ENVIRONMENTS.filter((e) => {
        if (onlyFavs && !favorites.includes(`env_${e.id}`)) return false;
        return !q || e.nameAr.includes(q) || e.nameEn.toLowerCase().includes(q);
      }),
    [q, onlyFavs, favorites]
  );

  const filteredVectors = useMemo(
    () =>
      BUILT_IN_VECTOR_ITEMS.filter((v) => {
        if (onlyFavs && !favorites.includes(v.id)) return false;
        return !q || v.labelAr.includes(q) || v.labelEn.toLowerCase().includes(q);
      }),
    [q, onlyFavs, favorites]
  );

  const filteredAudio = useMemo(
    () =>
      BUILT_IN_AUDIO_CATALOG.filter((a) => {
        if (onlyFavs && !favorites.includes(a.id)) return false;
        return !q || a.nameAr.includes(q) || a.nameEn.toLowerCase().includes(q);
      }),
    [q, onlyFavs, favorites]
  );
  const filteredLibraryAssets = libraryAssets.filter((asset) => {
    if (onlyFavs && !favorites.includes(`lib_${asset.id}`)) return false;
    return !q || asset.originalName.toLowerCase().includes(q) || asset.kind.includes(q);
  });

  useEffect(() => {
    if (!isOpen || tab !== 'my-assets') return;
    let cancelled = false;
    setLibraryLoading(true);
    setLibraryError(null);
    fetchReusableLibraryAssets()
      .then((result) => { if (!cancelled) setLibraryAssets(result.assets); })
      .catch((error) => { if (!cancelled) setLibraryError(error instanceof Error ? error.message : 'Library load failed'); })
      .finally(() => { if (!cancelled) setLibraryLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const handleUploadReusableAsset = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const kind: ReusableLibraryAssetKind | null = file.type.startsWith('image/')
      ? 'image' : file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : null;
    if (!kind || (kind === 'image' && !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type))
      || (kind === 'video' && !['video/mp4', 'video/webm'].includes(file.type))) {
      setLibraryError(language === 'ar' ? 'اختر صورة أو ملفًا صوتيًا أو فيديو.' : 'Choose an image, audio, or video file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setLibraryError(language === 'ar' ? 'الحد الأقصى لحجم الأصل 25 ميجابايت.' : 'Maximum asset size is 25 MB.');
      return;
    }
    setLibraryBusyId('upload');
    setLibraryError(null);
    try {
      const result = await uploadReusableLibraryAsset(file, kind);
      setLibraryAssets(result.assets);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setLibraryBusyId(null);
    }
  };

  const handleDeleteReusableAsset = async (asset: ReusableLibraryAsset) => {
    if (!window.confirm(language === 'ar' ? 'حذف الأصل من المكتبة المشتركة؟ لن تُحذف النسخ التي أُضيفت إلى المشروعات.' : 'Remove this item from the shared library? Copies already added to projects will remain.')) return;
    setLibraryBusyId(asset.id);
    try {
      const result = await deleteReusableLibraryAssetApi(asset.id);
      setLibraryAssets(result.assets);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Delete failed');
    } finally {
      setLibraryBusyId(null);
    }
  };

  const handleUseReusableAsset = async (asset: ReusableLibraryAsset, audioUse?: 'music' | 'sfx') => {
    if (!projectId) return;
    if ((asset.kind === 'image' || asset.kind === 'video' || (asset.kind === 'audio' && audioUse !== 'music')) && !hasActiveScene) {
      setLibraryError(language === 'ar' ? 'افتح مشهدًا أولًا لإدراج هذا الأصل.' : 'Open a scene before inserting this asset.');
      return;
    }
    setLibraryBusyId(asset.id);
    setLibraryError(null);
    try {
      const response = await fetch(getReusableLibraryAssetUrl(asset.id));
      if (!response.ok) throw new Error(language === 'ar' ? 'تعذر قراءة ملف الأصل.' : 'Could not read the library asset.');
      const blob = await response.blob();
      const file = new File([blob], asset.originalName, { type: asset.mimeType });
      const uploaded = await uploadProjectMedia(projectId, file, asset.kind);
      onProjectUpdated(uploaded.project);
      const label = asset.originalName.replace(/\.[^.]+$/, '');
      if (asset.kind === 'image' || asset.kind === 'video') {
        const element = createDefaultElement(asset.kind, sceneDurationSec, {
          assetId: uploaded.asset.id,
          assetFileName: uploaded.asset.fileName,
          label,
          x: 50,
          y: 48,
          width: 52,
          height: 52,
        });
        onInsertElement(element);
      } else if (audioUse === 'music') {
        onAttachMusicTrack({
          fileName: uploaded.asset.fileName,
          originalName: asset.originalName,
          volume: 0.35,
          fadeInSec: 0.8,
          fadeOutSec: 1.2,
          duckingDuringVoice: true,
          attribution: 'User-owned reusable asset',
        });
      } else {
        onAttachSceneSfx({
          id: generateId('sfx'),
          fileName: uploaded.asset.fileName,
          label,
          startSec: Math.max(0, Math.round(sceneElapsedSec * 10) / 10),
          volume: 0.75,
          attribution: 'User-owned reusable asset',
        });
      }
      onClose();
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Unable to use reusable asset');
    } finally {
      setLibraryBusyId(null);
    }
  };

  const handlePlayPreviewAudio = (audioId: BuiltInAudioId) => {
    if (playingAudioId === audioId) {
      previewAudioRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }
    const { wavBytes } = synthesizeBuiltInWav(audioId);
    const blob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
    }
    const el = previewAudioRef.current;
    el.src = url;
    el.onended = () => {
      setPlayingAudioId(null);
      URL.revokeObjectURL(url);
    };
    setPlayingAudioId(audioId);
    el.play().catch(() => setPlayingAudioId(null));
  };

  const handleUseBuiltInAudio = async (item: (typeof BUILT_IN_AUDIO_CATALOG)[number]) => {
    if (!projectId) return;
    setAudioBusyId(item.id);
    try {
      const res = await createProceduralProjectAudio(projectId, item.id);
      if (item.kind === 'music') {
        onAttachMusicTrack({
          fileName: res.asset.fileName,
          originalName: language === 'ar' ? item.nameAr : item.nameEn,
          builtInId: item.id,
          volume: 0.35,
          fadeInSec: 0.8,
          fadeOutSec: 1.2,
          duckingDuringVoice: true,
          attribution: item.attribution,
        });
      } else {
        onAttachSceneSfx({
          id: generateId('sfx'),
          fileName: res.asset.fileName,
          label: language === 'ar' ? item.nameAr : item.nameEn,
          startSec: Math.max(0, Math.round(sceneElapsedSec * 10) / 10),
          volume: 0.75,
          attribution: item.attribution,
        });
      }
      onClose();
    } finally {
      setAudioBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assets-lib-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="assets-lib-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar' ? 'مكتبة الأصول والمؤثرات الصوتية' : 'Assets, Environments & Audio Library'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'خلفيات مرسومة متدرجة، أشكال وفقاعات، مؤثرات جوية، وموسيقى مجانية مدمجة (CC0).'
                : 'Built-in procedural backgrounds, bubbles, particle effects, and CC0 synthesized audio.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              previewAudioRef.current?.pause();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search + Filter + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'environments', ar: 'البيئات والخلفيات', en: 'Environments', icon: <Layers className="h-3.5 w-3.5" /> },
              { id: 'vectors', ar: 'فقاعات وأشكال', en: 'Shapes & Bubbles', icon: <Shapes className="h-3.5 w-3.5" /> },
              { id: 'effects', ar: 'مؤثرات وجسيمات', en: 'Particles', icon: <Sparkles className="h-3.5 w-3.5" /> },
              { id: 'audio', ar: 'موسيقى ومؤثرات CC0', en: 'Audio & SFX (CC0)', icon: <AudioLines className="h-3.5 w-3.5" /> },
              { id: 'fonts', ar: 'الخطوط والرموز', en: 'Fonts', icon: <ImageIcon className="h-3.5 w-3.5" /> },
              { id: 'my-assets', ar: 'أصولي المشتركة', en: 'My Shared Assets', icon: <Star className="h-3.5 w-3.5" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AssetTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === item.id
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{language === 'ar' ? item.ar : item.en}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={language === 'ar' ? 'بحث...' : 'Search...'}
                className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 ps-8 pe-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyFavs((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                onlyFavs
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'المفضلة' : 'Favorites'}</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <input ref={libraryInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,audio/*,video/mp4,video/webm" onChange={handleUploadReusableAsset} className="hidden" />
          {tab === 'my-assets' && (
            <div className="space-y-4">
              <input ref={bundleInputRef} type="file" accept=".zip,application/zip" onChange={handleImportLibraryBundle} className="hidden" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {language === 'ar' ? 'أصولك المحفوظة هنا متاحة لإعادة الاستخدام في كل مشروعات هذا الجهاز مع منع التكرار التلقائي (SHA-256).' : 'Assets saved here are reusable across all local projects with automatic SHA-256 deduplication.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getLibraryExportUrl()}
                    download="edumotion-assets-library.zip"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {language === 'ar' ? 'تصدير المكتبة (.zip)' : 'Export Library (.zip)'}
                  </a>
                  <button
                    type="button"
                    disabled={libraryBusyId === 'import-bundle'}
                    onClick={() => bundleInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    {language === 'ar' ? 'استيراد مكتبة' : 'Import Library'}
                  </button>
                  {projectId && (
                    <a
                      href={getProjectShareBundleUrl(projectId)}
                      download={`edumotion-project-${projectId}.zip`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200"
                    >
                      {language === 'ar' ? 'مشاركة حزمة المشروع' : 'Share Project Bundle'}
                    </a>
                  )}
                  <button type="button" disabled={libraryBusyId === 'upload'} onClick={() => libraryInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">
                    {libraryBusyId === 'upload' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
                    {language === 'ar' ? 'إضافة أصل للمكتبة' : 'Add to Library'}
                  </button>
                </div>
              </div>
              {libraryNotice && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">{libraryNotice}</p>}
              {libraryError && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{libraryError}</p>}
              {libraryLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{language === 'ar' ? 'جارٍ تحميل المكتبة...' : 'Loading library...'}</div>
              ) : libraryAssets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
                  {language === 'ar' ? 'لم تضف أصولًا بعد. ارفع صورة أو صوتًا أو فيديو ليظهر هنا في كل مشروعاتك.' : 'No custom assets yet. Upload an image, audio, or video to reuse it across projects.'}
                </div>
              ) : filteredLibraryAssets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
                  {language === 'ar' ? 'لا توجد أصول مطابقة للبحث أو التصفية الحالية.' : 'No assets match the current search or filter.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredLibraryAssets.map((asset) => (
                    <div key={asset.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{asset.kind.toUpperCase()}</span>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => toggleFav(`lib_${asset.id}`)} title={language === 'ar' ? 'إضافة للمفضلة' : 'Favorite'} className={`rounded p-1 cursor-pointer ${favorites.includes(`lib_${asset.id}`) ? 'text-amber-500' : 'text-slate-400'}`}><Star className="h-3.5 w-3.5" /></button>
                          <button type="button" disabled={libraryBusyId === asset.id} onClick={() => void handleDeleteReusableAsset(asset)} title={language === 'ar' ? 'حذف من المكتبة' : 'Delete from library'} className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                      <p className="mt-2 truncate text-xs font-bold text-slate-900 dark:text-slate-100" title={asset.originalName}>{asset.originalName}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{(asset.sizeBytes / (1024 * 1024)).toFixed(2)} MB</p>
                      {asset.kind === 'image' && <img src={getReusableLibraryAssetUrl(asset.id)} alt={asset.originalName} loading="lazy" className="mt-2 h-28 w-full rounded-lg bg-slate-100 object-contain dark:bg-slate-800" />}
                      {asset.kind === 'audio' && <audio controls preload="none" src={getReusableLibraryAssetUrl(asset.id)} className="mt-3 w-full" />}
                      {asset.kind === 'video' && <video controls preload="none" src={getReusableLibraryAssetUrl(asset.id)} className="mt-3 max-h-36 w-full rounded-lg bg-black" />}
                      {asset.kind === 'audio' ? (
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button type="button" disabled={!projectId || libraryBusyId === asset.id} onClick={() => void handleUseReusableAsset(asset, 'music')} className="rounded-lg bg-blue-700 px-2 py-2 text-[10px] font-bold text-white disabled:opacity-40 cursor-pointer">{language === 'ar' ? 'موسيقى خلفية' : 'Background Music'}</button>
                          <button type="button" disabled={!projectId || !hasActiveScene || libraryBusyId === asset.id} onClick={() => void handleUseReusableAsset(asset, 'sfx')} className="rounded-lg border border-slate-300 px-2 py-2 text-[10px] font-bold text-slate-700 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 cursor-pointer">{language === 'ar' ? 'مؤثر صوتي' : 'Sound Effect'}</button>
                        </div>
                      ) : (
                        <button type="button" disabled={!projectId || !hasActiveScene || libraryBusyId === asset.id} onClick={() => void handleUseReusableAsset(asset)} className="mt-3 rounded-lg bg-blue-700 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40 cursor-pointer">{libraryBusyId === asset.id ? (language === 'ar' ? 'جارٍ الإضافة...' : 'Adding...') : language === 'ar' ? 'إدراج في المشهد الحالي' : 'Insert into Current Scene'}</button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {(!projectId || !hasActiveScene) && <p className="text-xs text-amber-700 dark:text-amber-300">{language === 'ar' ? 'افتح مشروعًا ومشهدًا لإدراج الصور والفيديو والمؤثرات الصوتية. يمكن إضافة الموسيقى الخلفية دون مشهد.' : 'Open a project and scene to insert images, videos and sound effects. Background music can be added without an active scene.'}</p>}
            </div>
          )}
          {tab === 'environments' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {filteredEnvs.map((env) => {
                const favKey = `env_${env.id}`;
                return (
                  <div
                    key={env.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          style={{ backgroundColor: env.baseColor }}
                          className="h-8 w-8 rounded-lg border border-black/15"
                        />
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {language === 'ar' ? env.nameAr : env.nameEn}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFav(favKey)}
                        className={`p-1 cursor-pointer ${favorites.includes(favKey) ? 'text-amber-500' : 'text-slate-400'}`}
                      >
                        <Star className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyEnvironment(env.id, env.baseColor);
                        onClose();
                      }}
                      className="mt-3 w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 cursor-pointer"
                    >
                      {language === 'ar' ? 'تطبيق على المشهد' : 'Apply to Scene'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vectors' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {filteredVectors.map((vec) => (
                <div
                  key={vec.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {language === 'ar' ? vec.labelAr : vec.labelEn}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleFav(vec.id)}
                      className={`p-1 cursor-pointer ${favorites.includes(vec.id) ? 'text-amber-500' : 'text-slate-400'}`}
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{vec.defaultText}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const el = createDefaultElement('shape', sceneDurationSec, {
                        shapeKind: vec.shapeKind,
                        text: vec.defaultText,
                        label: language === 'ar' ? vec.labelAr : vec.labelEn,
                        backgroundColor: vec.bgColor,
                        color: vec.textColor,
                        x: 50,
                        y: 35,
                        width: 34,
                        height: 18,
                      });
                      onInsertElement(el);
                      onClose();
                    }}
                    className="mt-3 w-full rounded-lg bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    {language === 'ar' ? 'إدراج في المشهد' : 'Insert into Scene'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'effects' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {BUILT_IN_PARTICLES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onApplyParticles(p.id);
                    onClose();
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs font-bold text-slate-800 hover:border-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {language === 'ar' ? p.ar : p.en}
                </button>
              ))}
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-2.5">
              {filteredAudio.map((item) => {
                const isPlaying = playingAudioId === item.id;
                const isBusy = audioBusyId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handlePlayPreviewAudio(item.id)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                      >
                        {isPlaying ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {language === 'ar' ? item.nameAr : item.nameEn}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.kind === 'music'
                            ? language === 'ar'
                              ? 'موسيقى خلفية متكررة'
                              : 'Looping Background Track'
                            : language === 'ar'
                            ? 'مؤثر صوتي (SFX)'
                            : 'Sound Effect (SFX)'}{' '}
                          · {item.durationSec}s · {item.attribution}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFav(item.id)}
                        className={`p-1.5 cursor-pointer ${favorites.includes(item.id) ? 'text-amber-500' : 'text-slate-400'}`}
                      >
                        <Star className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!projectId || isBusy}
                        onClick={() => handleUseBuiltInAudio(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {item.kind === 'music'
                            ? language === 'ar'
                              ? 'تعيين كموسيقى للمشروع'
                              : 'Set Project Music'
                            : language === 'ar'
                            ? 'إدراج في المشهد'
                            : 'Insert at Playhead'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'fonts' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {EDUCATIONAL_FONT_OPTIONS.map((f) => (
                <div
                  key={f.id}
                  style={{ fontFamily: f.id }}
                  className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{f.label}</div>
                  <p className="mt-1 text-base text-slate-600 dark:text-slate-300">
                    أبجد هوز — E = mc² — Educational Motion
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCharacterStudio();
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {language === 'ar' ? 'فتح استوديو الشخصيات' : 'Open Character Studio'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImportModal();
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {language === 'ar' ? 'استيراد صور وملفات من جهازك' : 'Import Local Files'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white dark:bg-slate-700 cursor-pointer"
          >
            {language === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
