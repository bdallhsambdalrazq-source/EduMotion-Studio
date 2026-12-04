import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Clapperboard,
  Copy,
  Download,
  FileUp,
  FolderOpen,
  ImagePlus,
  LayoutTemplate,
  Mic,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AspectRatio,
  ChannelLogoConfig,
  Project,
  ProjectTemplate,
  Scene,
  StorageStatusInfo,
  ThemeMode,
  WorkbookDocument,
} from '../types/studio';
import {
  filterProjects,
  formatArabicDate,
  formatDurationClock,
  getProjectTotalDuration,
  STUDIO_VERSION,
} from '../utils/studioLogic';
import {
  BUILT_IN_PROJECT_TEMPLATES,
  instantiateProjectFromTemplate,
} from '../utils/studioTemplates';
import { fetchCustomTemplates, getProjectExportUrl } from '../services/api';
import { getUiText } from '../utils/i18n';

interface ProjectsDashboardProps {
  projects: Project[];
  loading: boolean;
  status: StorageStatusInfo | null;
  language: AppLanguage;
  theme: ThemeMode;
  isCreateModalOpen: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onCreateProject: (input: {
    title: string;
    description: string;
    language?: AppLanguage;
    aspectRatio?: AspectRatio;
    subject?: string;
    gradeLevel?: string;
    learningObjectives?: string[];
    backgroundMusic?: Project['backgroundMusic'];
    quizzes?: Project['quizzes'];
    questionBank?: Project['questionBank'];
    workbooks?: WorkbookDocument[];
    channelLogo?: ChannelLogoConfig | null;
    scenes?: Scene[];
  }) => Promise<void>;
  onSelectProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onOpenStorageModal: () => void;
  onOpenAiModal: () => void;
  onOpenAiDirector: () => void;
  onOpenImportModal: () => void;
  onOpenPdfStudio: () => void;
  onOpenChannelLogo: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}

export function ProjectsDashboard({
  projects,
  loading,
  status,
  language,
  theme,
  isCreateModalOpen,
  onOpenCreateModal,
  onCloseCreateModal,
  onCreateProject,
  onSelectProject,
  onDuplicateProject,
  onDeleteProject,
  onOpenStorageModal,
  onOpenAiModal,
  onOpenAiDirector,
  onOpenImportModal,
  onOpenPdfStudio,
  onOpenChannelLogo,
  onToggleLanguage,
  onToggleTheme,
}: ProjectsDashboardProps) {
  const t = getUiText(language);
  const [searchQuery, setSearchQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAspectRatio, setNewAspectRatio] = useState<AspectRatio>('16:9');
  const [newSubject, setNewSubject] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [customTemplates, setCustomTemplates] = useState<ProjectTemplate[]>([]);
  const [creatingTemplateId, setCreatingTemplateId] = useState<string | null>(null);

  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    fetchCustomTemplates()
      .then((res) => setCustomTemplates(res.templates ?? []))
      .catch(() => {});
  }, []);

  const allTemplates = useMemo(
    () => [...BUILT_IN_PROJECT_TEMPLATES, ...customTemplates],
    [customTemplates]
  );

  const filteredProjects = useMemo(
    () => filterProjects(projects, searchQuery),
    [projects, searchQuery]
  );

  const handleUseTemplate = async (tpl: ProjectTemplate) => {
    setCreatingTemplateId(tpl.id);
    try {
      const instantiated = instantiateProjectFromTemplate(tpl);
      await onCreateProject({
        title: instantiated.title,
        description: instantiated.description,
        language: instantiated.language ?? language,
        aspectRatio: instantiated.aspectRatio ?? tpl.aspectRatio,
        subject: instantiated.subject,
        gradeLevel: instantiated.gradeLevel,
        learningObjectives: instantiated.learningObjectives,
        backgroundMusic: instantiated.backgroundMusic,
        quizzes: instantiated.quizzes,
        scenes: instantiated.scenes,
      });
    } finally {
      setCreatingTemplateId(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) {
      setFormError(
        language === 'ar'
          ? 'يرجى إدخال عنوان المشروع قبل الحفظ.'
          : 'Please enter a project title before saving.'
      );
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onCreateProject({
        title: trimmedTitle,
        description: newDescription.trim(),
        language,
        aspectRatio: newAspectRatio,
        subject: newSubject.trim() || undefined,
      });
      setNewTitle('');
      setNewDescription('');
      setNewSubject('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : language === 'ar'
          ? 'تعذّر إنشاء المشروع.'
          : 'Failed to create project.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicate = async (projectId: string) => {
    setDuplicatingId(projectId);
    try {
      await onDuplicateProject(projectId);
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteProject(projectToDelete.id);
      setProjectToDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'تعذّر حذف المشروع.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      {/* Page Header & Search Toolbar */}
      <section className="flex flex-col gap-5 border-b border-slate-200 pb-6 dark:border-slate-800 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            {t.projectsTitle}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t.projectsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-56 lg:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="projects-search" className="sr-only">
              {t.searchPlaceholder}
            </label>
            <input
              id="projects-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={onOpenAiDirector}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-sm font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clapperboard className="h-4 w-4" />
            <span>{t.aiDirectorNav}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAiModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t.aiGenerateNav}</span>
          </button>

          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="h-4 w-4" />
            <span>{t.importFiles}</span>
          </button>

          {/* Mobile quick toggles */}
          <div className="flex flex-wrap items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={onOpenChannelLogo}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 cursor-pointer"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'لوجو القناة' : 'Channel Logo'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenPdfStudio}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {t.langSwitch}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'dark' ? t.lightMode : t.darkMode}
            </button>
            <button
              type="button"
              onClick={onOpenStorageModal}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {t.storageNav}
            </button>
          </div>
        </div>
      </section>

      {/* Manual-First Studio Quick Launch Strip */}
      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {language === 'ar'
                ? 'استوديو التأليف اليدوي المتكامل (يعمل دون إنترنت)'
                : 'Manual-First Authoring Workspace (Works Offline)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'ابدأ مشروعًا فارغًا، حوّل كتب PDF والمذكرات إلى دروس وشروح تفاعلية، أو خصّص لوجو القناة باختيارك.'
                : 'Start from a blank project, open the PDF & Workbook Studio, or manage your Channel Logo manually.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="dashboard-blank-project-btn"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {language === 'ar' ? 'مشروع فارغ من الصفر' : 'Blank Project from Scratch'}
              </span>
            </button>
            <button
              type="button"
              data-testid="dashboard-pdf-studio-btn"
              onClick={onOpenPdfStudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>
                {language === 'ar' ? 'استوديو PDF والمذكرات' : 'PDF & Workbooks Studio'}
              </span>
            </button>
            <button
              type="button"
              data-testid="dashboard-channel-logo-btn"
              onClick={onOpenChannelLogo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 cursor-pointer"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? 'لوجو القناة' : 'Channel Logo'}</span>
            </button>
            <a
              href="/api/studio/download-source-zip"
              download={`EduMotion-Studio-${STUDIO_VERSION}-Complete.zip`}
              data-testid="dashboard-download-source-zip-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {language === 'ar'
                  ? 'تنزيل ملفات المشروع كاملة (.zip)'
                  : 'Download Full Project (.zip)'}
              </span>
            </a>
          </div>
        </div>
      </section>

      {/* Educational Ready Templates Strip */}
      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <LayoutTemplate className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {language === 'ar'
              ? 'قوالب إنتاج سريعة جاهزة (ابدأ بضغطة واحدة)'
              : 'Quick Start Production Templates'}
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {allTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={creatingTemplateId === tpl.id}
              onClick={() => handleUseTemplate(tpl)}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-start transition-colors hover:border-blue-500 hover:bg-blue-50/30 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500 cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="text-blue-700 dark:text-blue-400">
                    {language === 'ar' ? tpl.subjectAr : tpl.subjectEn}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {tpl.aspectRatio}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {language === 'ar' ? tpl.nameAr : tpl.nameEn}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? tpl.descriptionAr : tpl.descriptionEn}
                </p>
              </div>
              <span className="mt-2.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
                {creatingTemplateId === tpl.id
                  ? language === 'ar'
                    ? 'جارٍ التحضير...'
                    : 'Creating...'
                  : language === 'ar'
                  ? 'استخدام القالب ←'
                  : 'Use Template →'}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Summary Metadata Strip */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {language === 'ar'
              ? `${filteredProjects.length} من أصل ${projects.length} مشروع`
              : `${filteredProjects.length} of ${projects.length} projects`}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {language === 'ar'
              ? status?.backupValid
                ? 'حفظ محلي ذري مع نسخة احتياطية نشطة (.bak)'
                : 'حفظ محلي ذري جاهز'
              : status?.backupValid
              ? 'Atomic local persistence with active (.bak) backup'
              : 'Atomic local persistence ready'}
          </span>
        </div>
        {searchQuery.trim() && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-400 cursor-pointer"
          >
            {language === 'ar' ? 'مسح البحث' : 'Clear search'}
          </button>
        )}
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {language === 'ar' ? 'لا توجد مشروعات بعد' : 'No projects yet'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {language === 'ar'
              ? 'اختر قالبًا أعلاه، أو أنشئ مشروعًا جديدًا، أو استخدم المخرج الذكي لإنتاج درس كرتوني متكامل.'
              : 'Pick a template above, create a new project, or launch AI Director.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{t.newProject}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAiDirector}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Clapperboard className="h-4 w-4" />
              <span>{t.aiDirectorNav}</span>
            </button>
          </div>
        </section>
      ) : filteredProjects.length === 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {language === 'ar' ? 'لا توجد مشروعات مطابقة' : 'No matching projects'}
          </h2>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {language === 'ar' ? 'عرض جميع المشروعات' : 'Show all projects'}
          </button>
        </section>
      ) : (
        <section
          aria-label={language === 'ar' ? 'المشروعات المحفوظة' : 'Saved Projects'}
          className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredProjects.map((project) => {
            const totalDuration = getProjectTotalDuration(project);
            const audioCount = project.scenes.filter((s) => s.audio !== null).length;

            return (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div>
                  <div
                    className="mb-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    aria-hidden="true"
                  >
                    {project.scenes.length > 0 ? (
                      project.scenes.map((scene) => (
                        <div
                          key={scene.id}
                          style={{ backgroundColor: scene.backgroundColor }}
                          className="h-full flex-1 border-e border-white/40 last:border-e-0"
                        />
                      ))
                    ) : (
                      <div className="h-full w-full bg-slate-200 dark:bg-slate-700" />
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
                      {project.title}
                    </h2>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {project.aspectRatio ?? '16:9'}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {project.description ||
                      (language === 'ar'
                        ? 'لا يوجد وصف مضاف لهذا المشروع.'
                        : 'No description provided.')}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      {project.scenes.length} {t.scenesCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                      {formatDurationClock(totalDuration)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Mic className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {audioCount} {t.recordingsCount}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
                    {t.lastUpdated} {formatArabicDate(project.updatedAt, language)}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectProject(project.id)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    <span>{t.openEditor}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDuplicate(project.id)}
                    disabled={duplicatingId === project.id}
                    aria-label={`${t.duplicateProject} ${project.title}`}
                    title={t.duplicateProject}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="h-4 w-4" />
                  </button>

                  <a
                    href={getProjectExportUrl(project.id)}
                    aria-label={`${t.exportJson} ${project.title}`}
                    title={t.exportJson}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setProjectToDelete(project);
                    }}
                    aria-label={`${t.deleteProject} ${project.title}`}
                    title={t.deleteProject}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create Project Modal */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <h2
                id="create-project-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {language === 'ar' ? 'إنشاء مشروع تعليمي جديد' : 'Create New Educational Project'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  onCloseCreateModal();
                }}
                aria-label={language === 'ar' ? 'إغلاق' : 'Close'}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="new-project-title"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  {language === 'ar' ? 'عنوان المشروع' : 'Project Title'}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  id="new-project-title"
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={
                    language === 'ar'
                      ? 'مثال: أساسيات الكهرباء الساكنة'
                      : 'e.g., Fundamentals of Electrostatics'
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'المادة / التخصص' : 'Subject'}
                  </label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder={language === 'ar' ? 'رياضيات، علوم...' : 'Math, Science...'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'نسبة الأبعاد' : 'Aspect Ratio'}
                  </label>
                  <select
                    value={newAspectRatio}
                    onChange={(e) => setNewAspectRatio(e.target.value as AspectRatio)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="16:9">16:9 (YouTube / عرض أفقي)</option>
                    <option value="9:16">9:16 (Shorts / Reels عمودي)</option>
                    <option value="1:1">1:1 (مربع)</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-project-desc"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  {language === 'ar' ? 'الوصف (اختياري)' : 'Description (optional)'}
                </label>
                <textarea
                  id="new-project-desc"
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {formError && (
                <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    onCloseCreateModal();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? language === 'ar'
                      ? 'جارٍ الإنشاء...'
                      : 'Creating...'
                    : language === 'ar'
                    ? 'إنشاء وفتح المحرر'
                    : 'Create & Open Studio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <h2
              id="delete-project-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {language === 'ar' ? 'تأكيد حذف المشروع' : 'Confirm Project Deletion'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {language === 'ar' ? (
                <>
                  هل أنت متأكد من حذف المشروع «
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {projectToDelete.title}
                  </span>
                  »؟ سيتم حذف جميع المشاهد والتسجيلات والوسائط بشكل نهائي.
                </>
              ) : (
                <>
                  Delete project «
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {projectToDelete.title}
                  </span>
                  »? All scenes, recordings, and media files will be permanently removed.
                </>
              )}
            </p>

            {deleteError && (
              <p role="alert" className="mt-3 text-sm font-semibold text-red-700 dark:text-red-400">
                {deleteError}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                disabled={deleting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {deleting
                  ? language === 'ar'
                    ? 'جارٍ الحذف...'
                    : 'Deleting...'
                  : language === 'ar'
                  ? 'تأكيد الحذف'
                  : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
