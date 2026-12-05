import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type {
  AppLanguage,
  AspectRatio,
  ChannelLogoConfig,
  DataCorruptionDetails,
  ImportedDocumentResult,
  Project,
  ProjectMusicTrack,
  QuizItem,
  Scene,
  StorageStatusInfo,
  StudioSettings,
  ThemeMode,
  WorkbookDocument,
} from './types/studio';
import {
  ApiCorruptionError,
  createProject,
  deleteProject,
  duplicateProject,
  fetchProjects,
  fetchStudioSettings,
  resetStorageClean,
  restoreStorageBackup,
  saveProject,
  updateStudioSettings,
} from './services/api';
import { createDefaultScene, generateId } from './utils/studioLogic';
import { TopHeader } from './components/TopHeader';
import { ProjectsDashboard } from './components/ProjectsDashboard';
import { CorruptionRecoveryView } from './components/CorruptionRecoveryView';
import { StorageBackupModal } from './components/StorageBackupModal';
import { AIStoryboardModal } from './components/AIStoryboardModal';
import { AIDirectorModal } from './components/AIDirectorModal';
import { CharacterStudioModal } from './components/CharacterStudioModal';
import { SettingsModal } from './components/SettingsModal';
import { ChannelLogoModal } from './components/ChannelLogoModal';
import { ScormPlayerModal } from './components/ScormPlayerModal';
import { CourseStudioModal } from './components/CourseStudioModal';
import { InteractiveStudioModal } from './components/InteractiveStudioModal';
import { applyAccessibilityPreferencesToDocument, DEFAULT_ACCESSIBILITY_PREFS } from './utils/accessibility';
import {
  convertImportedDocumentToScenes,
  ImportFilesModal,
} from './components/ImportFilesModal';

const SceneEditorWorkspace = lazy(() =>
  import('./components/SceneEditorWorkspace').then((module) => ({
    default: module.SceneEditorWorkspace,
  }))
);

const PdfWorkbookStudioModal = lazy(() =>
  import('./components/PdfWorkbookStudioModal').then((module) => ({
    default: module.PdfWorkbookStudioModal,
  }))
);

const DEFAULT_SETTINGS: StudioSettings = {
  editorMode: 'pro',
  previewQuality: 'high',
  defaultAspectRatio: '16:9',
  autoSaveIntervalMs: 450,
  defaultFps: 24,
  aiModel: 'gemini-4-hydrogen',
  enableAutoLipSync: true,
  enableAutoBlink: true,
  licensePlan: 'free_desktop',
};

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatusInfo | null>(null);
  const [studioSettings, setStudioSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [corruption, setCorruption] = useState<DataCorruptionDetails | null>(null);

  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('edumotion_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [isOffline, setIsOffline] = useState<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [activeScormPkgId, setActiveScormPkgId] = useState<string | null>(null);
  const [isCourseStudioOpen, setIsCourseStudioOpen] = useState(false);
  const [isInteractiveStudioOpen, setIsInteractiveStudioOpen] = useState(false);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isStorageModalOpen, setIsStorageModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isAiDirectorOpen, setIsAiDirectorOpen] = useState(false);
  const [isGlobalCharStudioOpen, setIsGlobalCharStudioOpen] = useState(false);
  const [aiPrefillText, setAiPrefillText] = useState('');
  const [aiPrefillTopic, setAiPrefillTopic] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportMp4Open, setIsExportMp4Open] = useState(false);
  const [isChannelLogoOpen, setIsChannelLogoOpen] = useState(false);
  const [isPdfStudioOpen, setIsPdfStudioOpen] = useState(false);

  // Sync HTML dir/lang & persist language preference
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('edumotion_lang', language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist active project ID for session recovery
  useEffect(() => {
    try {
      if (activeProjectId) localStorage.setItem('edumotion_last_project', activeProjectId);
      else localStorage.removeItem('edumotion_last_project');
    } catch {
      // ignore
    }
  }, [activeProjectId]);

  useEffect(() => {
    applyAccessibilityPreferencesToDocument(studioSettings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS);
  }, [studioSettings.accessibility]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setCorruption(null);
    try {
      const [data, settingsRes] = await Promise.all([
        fetchProjects(),
        fetchStudioSettings().catch(() => ({ settings: DEFAULT_SETTINGS })),
      ]);
      setProjects(data.projects);
      setStorageStatus(data.status);
      setStudioSettings(settingsRes.settings);
      if (settingsRes.settings.language === 'ar' || settingsRes.settings.language === 'en') {
        setLanguage(settingsRes.settings.language);
      }
      try {
        const lastProj = localStorage.getItem('edumotion_last_project');
        if (lastProj && data.projects.some((p) => p.id === lastProj)) {
          setActiveProjectId((prev) => prev ?? lastProj);
        }
      } catch {
        // ignore
      }
    } catch (err) {
      if (err instanceof ApiCorruptionError) {
        setCorruption(err.details);
      } else {
        setLoadError(
          err instanceof Error ? err.message : 'تعذّر تحميل بيانات المشروعات.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? null;

  const handleCreateProject = async (input: {
    title: string;
    description: string;
    language?: AppLanguage;
    aspectRatio?: AspectRatio;
    subject?: string;
    gradeLevel?: string;
    learningObjectives?: string[];
    backgroundMusic?: ProjectMusicTrack | null;
    quizzes?: QuizItem[];
    questionBank?: QuizItem[];
    workbooks?: WorkbookDocument[];
    channelLogo?: ChannelLogoConfig | null;
    scenes?: Scene[];
  }) => {
    try {
      const result = await createProject({
        ...input,
        aspectRatio: input.aspectRatio ?? studioSettings.defaultAspectRatio,
        channelLogo: input.channelLogo ?? null,
      });
      setProjects(result.projects);
      setStorageStatus(result.status);
      setIsCreateModalOpen(false);
      setActiveProjectId(result.project.id);
    } catch (err) {
      if (err instanceof ApiCorruptionError) {
        setCorruption(err.details);
        setIsCreateModalOpen(false);
      }
      throw err;
    }
  };

  const handleDuplicateProject = async (projectId: string) => {
    try {
      const result = await duplicateProject(projectId);
      setProjects(result.projects);
      setStorageStatus(result.status);
    } catch (err) {
      if (err instanceof ApiCorruptionError) {
        setCorruption(err.details);
      }
    }
  };

  const handleSaveProject = async (updated: Project): Promise<Project> => {
    try {
      const result = await saveProject(updated);
      setProjects((prev) =>
        prev.map((p) => (p.id === result.project.id ? result.project : p))
      );
      setStorageStatus(result.status);
      return result.project;
    } catch (err) {
      if (err instanceof ApiCorruptionError) {
        setCorruption(err.details);
      }
      throw err;
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      const result = await deleteProject(projectId);
      setProjects(result.projects);
      setStorageStatus(result.status);
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
    } catch (err) {
      if (err instanceof ApiCorruptionError) {
        setCorruption(err.details);
      }
      throw err;
    }
  };

  const handleRestoreBackup = async () => {
    const result = await restoreStorageBackup();
    setProjects(result.projects);
    setStorageStatus(result.status);
    setCorruption(null);
    setActiveProjectId(null);
  };

  const handleResetClean = async () => {
    const result = await resetStorageClean();
    setProjects(result.projects);
    setStorageStatus(result.status);
    setCorruption(null);
    setActiveProjectId(null);
  };

  const handleCreateFromDocument = async (doc: ImportedDocumentResult) => {
    const baseTitle = doc.fileName.replace(/\.[^.]+$/, '');
    const scenes = convertImportedDocumentToScenes(doc);
    await handleCreateProject({
      title: baseTitle,
      description:
        language === 'ar'
          ? `تم الاستيراد من ملف ${doc.fileName}`
          : `Imported from ${doc.fileName}`,
      language,
      scenes,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <TopHeader
        activeProjectTitle={activeProject?.title ?? null}
        activeProjectLogoEnabled={Boolean(activeProject?.channelLogo?.enabled)}
        language={language}
        theme={theme}
        onToggleLanguage={() => {
            setLanguage((l) => {
              const next = l === 'ar' ? 'en' : 'ar';
              updateStudioSettings({ language: next }).catch(() => {});
              return next;
            });
          }}
        onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
        onNavigateProjects={() => setActiveProjectId(null)}
        onOpenChannelLogo={() => setIsChannelLogoOpen(true)}
        onOpenCharacterStudio={() => setIsGlobalCharStudioOpen(true)}
        onOpenAiDirector={() => setIsAiDirectorOpen(true)}
        onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
        onCreateProject={() => setIsCreateModalOpen(true)}
        onOpenExportMp4Modal={activeProject ? () => setIsExportMp4Open(true) : null}
        isCorrupted={Boolean(corruption)}
      />

      {corruption ? (
        <CorruptionRecoveryView
          details={corruption}
          language={language}
          onRestoreBackup={handleRestoreBackup}
          onResetClean={handleResetClean}
        />
      ) : loadError ? (
        <main className="mx-auto max-w-xl px-4 py-12 text-center">
          <div className="rounded-xl border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-slate-900">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar'
                ? 'تعذّر الاتصال بالخادم المحلي'
                : 'Could not connect to local server'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={loadAll}
              className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        </main>
      ) : activeProject ? (
        <Suspense
          fallback={
            <main
              className="mx-auto flex min-h-48 max-w-xl items-center justify-center px-4 py-12 text-center text-sm text-slate-600 dark:text-slate-300"
              role="status"
              aria-busy="true"
              aria-live="polite"
            >
              {language === 'ar' ? 'جارٍ تحميل مساحة التحرير...' : 'Loading the editor workspace...'}
            </main>
          }
        >
          <SceneEditorWorkspace
            project={activeProject}
            language={language}
            studioSettings={studioSettings}
            isExportMp4Open={isExportMp4Open}
            onOpenExportMp4={() => setIsExportMp4Open(true)}
            onCloseExportMp4={() => setIsExportMp4Open(false)}
            onOpenImportModal={() => setIsImportModalOpen(true)}
            onOpenChannelLogo={() => setIsChannelLogoOpen(true)}
            onOpenPdfStudio={() => setIsPdfStudioOpen(true)}
            onSaveProject={handleSaveProject}
            onProjectReplacedFromServer={(updated) => {
              setProjects((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              );
            }}
            onBackToProjects={() => setActiveProjectId(null)}
          />
        </Suspense>
      ) : (
        <ProjectsDashboard
          projects={projects}
          loading={loading}
          status={storageStatus}
          language={language}
          theme={theme}
          isCreateModalOpen={isCreateModalOpen}
          onOpenCreateModal={() => setIsCreateModalOpen(true)}
          onCloseCreateModal={() => setIsCreateModalOpen(false)}
          onCreateProject={handleCreateProject}
          onSelectProject={(id) => setActiveProjectId(id)}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onOpenStorageModal={() => setIsStorageModalOpen(true)}
          onOpenAiModal={() => {
            setAiPrefillText('');
            setAiPrefillTopic('');
            setIsAiModalOpen(true);
          }}
          onOpenAiDirector={() => setIsAiDirectorOpen(true)}
          onOpenImportModal={() => setIsImportModalOpen(true)}
          onOpenPdfStudio={() => setIsPdfStudioOpen(true)}
          onOpenChannelLogo={() => setIsChannelLogoOpen(true)}
          onToggleLanguage={() => {
            setLanguage((l) => {
              const next = l === 'ar' ? 'en' : 'ar';
              updateStudioSettings({ language: next }).catch(() => {});
              return next;
            });
          }}
          onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
        />
      )}

      <StorageBackupModal
        isOpen={isStorageModalOpen}
        status={storageStatus}
        language={language}
        onClose={() => setIsStorageModalOpen(false)}
        onRestoreBackup={handleRestoreBackup}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        language={language}
        activeProject={activeProject}
        onClose={() => setIsSettingsModalOpen(false)}
        onSettingsUpdated={(s) => setStudioSettings(s)}
        onProjectRestored={(restored) => {
          setProjects((prev) =>
            prev.map((p) => (p.id === restored.id ? restored : p))
          );
        }}
        onOpenStorageModal={() => {
          setIsSettingsModalOpen(false);
          setIsStorageModalOpen(true);
        }}
      />

      <AIDirectorModal
        isOpen={isAiDirectorOpen}
        language={language}
        activeProject={activeProject}
        activeScene={activeProject?.scenes[0] ?? null}
        onClose={() => setIsAiDirectorOpen(false)}
        onCreateProjectFromPlan={async (plan) => {
          await handleCreateProject(plan);
        }}
      />

      <CharacterStudioModal
        isOpen={isGlobalCharStudioOpen}
        language={language}
        hasActiveScene={Boolean(activeProject?.scenes[0])}
        onClose={() => setIsGlobalCharStudioOpen(false)}
        onInsertCharacter={async (char) => {
          if (!activeProject || !activeProject.scenes[0]) return;
          const existing = activeProject.scenes[0].characters ?? [];
          const slots = [24, 76, 48, 36, 64];
          const placedChar = {
            ...char,
            x: slots[existing.length % slots.length],
            y: 84,
            flipX: existing.length % 2 === 1 ? !char.flipX : char.flipX,
          };
          const updated: Project = {
            ...activeProject,
            scenes: activeProject.scenes.map((sc, idx) =>
              idx === 0 ? { ...sc, characters: [...existing, placedChar] } : sc
            ),
          };
          await handleSaveProject(updated);
        }}
      />

      <AIStoryboardModal
        isOpen={isAiModalOpen}
        defaultLanguage={language}
        initialSourceText={aiPrefillText}
        initialTopic={aiPrefillTopic}
        onClose={() => setIsAiModalOpen(false)}
        onCreateGeneratedProject={handleCreateProject}
      />

      <ImportFilesModal
        isOpen={isImportModalOpen}
        language={language}
        activeProject={activeProject}
        onClose={() => setIsImportModalOpen(false)}
        onDocumentToAi={(doc) => {
          setAiPrefillTopic(doc.fileName.replace(/\.[^.]+$/, ''));
          setAiPrefillText(doc.extractedText);
          setIsAiModalOpen(true);
        }}
        onCreateProjectFromDocument={handleCreateFromDocument}
        onAddMediaAssetToProject={async (updatedProject) => {
          await handleSaveProject(updatedProject);
        }}
      />

      <ChannelLogoModal
        isOpen={isChannelLogoOpen}
        language={language}
        hasActiveProject={Boolean(activeProject)}
        projectTitle={activeProject?.title}
        projectLogo={activeProject?.channelLogo ?? null}
        savedGlobalLogo={studioSettings.savedChannelLogo ?? null}
        onClose={() => setIsChannelLogoOpen(false)}
        onApplyToProject={async (logo) => {
          if (!activeProject) return;
          await handleSaveProject({
            ...activeProject,
            channelLogo: logo,
          });
        }}
        onSaveGlobalLogo={async (logo) => {
          const res = await updateStudioSettings({ savedChannelLogo: logo });
          setStudioSettings(res.settings);
        }}
        onInsertBrandedScene={
          activeProject
            ? async (role, logo) => {
                const bg = logo?.primaryColor || '#0F172A';
                const accent = logo?.secondaryColor || '#38BDF8';
                const brandName = logo?.channelName?.trim() || activeProject.title;
                const fontFamily = logo?.brandFont || 'Cairo';
                const base = createDefaultScene(
                  role === 'intro' ? 0 : activeProject.scenes.length
                );
                const brandedScene: Scene = {
                  ...base,
                  id: generateId('scn'),
                  title:
                    role === 'intro'
                      ? language === 'ar'
                        ? `افتتاحية — ${brandName}`
                        : `Intro — ${brandName}`
                      : language === 'ar'
                      ? `خاتمة — ${brandName}`
                      : `Outro — ${brandName}`,
                  narrationText:
                    role === 'intro'
                      ? language === 'ar'
                        ? `مرحبًا بكم في ${brandName}: ${activeProject.title}`
                        : `Welcome to ${brandName}: ${activeProject.title}`
                      : language === 'ar'
                      ? `شكرًا للمشاهدة — تابعونا على ${brandName}`
                      : `Thank you for watching — ${brandName}`,
                  durationSec: 5,
                  backgroundColor: bg,
                  elements: [
                    {
                      id: generateId('el'),
                      type: 'text',
                      label: brandName,
                      text: brandName,
                      x: 50,
                      y: 42,
                      width: 68,
                      height: 16,
                      rotationDeg: 0,
                      opacity: 1,
                      color: '#FFFFFF',
                      backgroundColor: 'transparent',
                      fontSize: 40,
                      fontFamily,
                      zIndex: 4,
                      startTimeSec: 0,
                      durationSec: 5,
                      keyframes: [
                        { id: generateId('kf'), timeSec: 0, x: 50, y: 42, scale: 0.9, rotationDeg: 0, opacity: 0.2, easing: 'easeOut' },
                        { id: generateId('kf'), timeSec: 0.8, x: 50, y: 42, scale: 1, rotationDeg: 0, opacity: 1, easing: 'easeOut' },
                      ],
                    },
                    {
                      id: generateId('el'),
                      type: 'text',
                      label: activeProject.title,
                      text:
                        role === 'intro'
                          ? activeProject.title
                          : language === 'ar'
                          ? 'ملخص الدرس والمصادر التعليمية'
                          : 'Lesson Summary & Resources',
                      x: 50,
                      y: 62,
                      width: 62,
                      height: 12,
                      rotationDeg: 0,
                      opacity: 1,
                      color: accent,
                      backgroundColor: 'transparent',
                      fontSize: 22,
                      fontFamily,
                      zIndex: 4,
                      startTimeSec: 0.4,
                      durationSec: 4.6,
                      keyframes: [],
                    },
                  ],
                };
                const nextScenes =
                  role === 'intro'
                    ? [brandedScene, ...activeProject.scenes]
                    : [...activeProject.scenes, brandedScene];
                await handleSaveProject({
                  ...activeProject,
                  scenes: nextScenes,
                });
              }
            : undefined
        }
      />

      {activeProject && (
        <div className="fixed bottom-12 end-3 z-40 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsCourseStudioOpen(true)}
            className="rounded-lg border border-blue-400 bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-md hover:bg-blue-800 cursor-pointer"
          >
            {language === 'ar' ? 'استوديو المنهج والمقرر' : 'Course Studio'}
          </button>
          <button
            type="button"
            onClick={() => setIsInteractiveStudioOpen(true)}
            className="rounded-lg border border-violet-400 bg-violet-700 px-3 py-1.5 text-xs font-bold text-white shadow-md hover:bg-violet-800 cursor-pointer"
          >
            {language === 'ar' ? 'التعلم التفاعلي' : 'Interactive Studio'}
          </button>
        </div>
      )}

      {activeProject && (activeProject.scormPackages?.length ?? 0) > 0 && (
        <div className="fixed bottom-3 end-3 z-40 flex flex-wrap gap-2">
          {activeProject.scormPackages!.slice(0, 3).map((pkg) => (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setActiveScormPkgId(pkg.id)}
              className="rounded-lg border border-emerald-400 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 cursor-pointer"
            >
              {language === 'ar' ? `تشغيل SCORM: ${pkg.title}` : `Launch SCORM: ${pkg.title}`}
            </button>
          ))}
        </div>
      )}

      {isOffline && (
        <div className="fixed bottom-3 start-3 z-40 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-sm dark:border-amber-700 dark:bg-amber-950/90 dark:text-amber-200">
          {language === 'ar'
            ? 'وضع عدم الاتصال — جميع الأدوات المحلية والتصدير تعمل بالكامل'
            : 'Offline Mode — All local authoring & export tools are active'}
        </div>
      )}

      {activeProject && activeScormPkgId && (
        <ScormPlayerModal
          isOpen={Boolean(activeScormPkgId)}
          language={language}
          project={activeProject}
          scormPackage={(activeProject.scormPackages ?? []).find((s) => s.id === activeScormPkgId) ?? null}
          onClose={() => setActiveScormPkgId(null)}
          onProjectUpdated={(updated) => {
            setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }}
        />
      )}

      <CourseStudioModal
        isOpen={isCourseStudioOpen}
        language={language}
        project={activeProject}
        onClose={() => setIsCourseStudioOpen(false)}
        onSaveProject={async (project) => {
          await handleSaveProject(project);
        }}
      />

      <InteractiveStudioModal
        isOpen={isInteractiveStudioOpen}
        language={language}
        project={activeProject}
        onClose={() => setIsInteractiveStudioOpen(false)}
        onSaveProject={async (project) => {
          await handleSaveProject(project);
        }}
      />

      <Suspense fallback={null}>
        <PdfWorkbookStudioModal
          isOpen={isPdfStudioOpen}
          language={language}
          project={activeProject}
          onClose={() => setIsPdfStudioOpen(false)}
          onSaveProject={handleSaveProject}
          onCreateProjectFromScenes={async (input) => {
            await handleCreateProject({
              title: input.title,
              description: input.description,
              language,
              scenes: input.scenes,
              workbooks: input.workbooks,
              channelLogo: null,
            });
            setIsPdfStudioOpen(false);
          }}
          onInsertScenesToActiveProject={
            activeProject
              ? async (scenesToAdd) => {
                  await handleSaveProject({
                    ...activeProject,
                    scenes: [...activeProject.scenes, ...scenesToAdd],
                  });
                  setIsPdfStudioOpen(false);
                }
              : undefined
          }
        />
      </Suspense>
    </div>
  );
}
