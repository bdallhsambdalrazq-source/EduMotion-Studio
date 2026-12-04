import {
  Clapperboard,
  Film,
  Globe,
  ImagePlus,
  Moon,
  Plus,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import type { AppLanguage, ThemeMode } from '../types/studio';
import { getUiText } from '../utils/i18n';

interface TopHeaderProps {
  activeProjectTitle: string | null;
  activeProjectLogoEnabled?: boolean;
  language: AppLanguage;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onNavigateProjects: () => void;
  onOpenCharacterStudio: () => void;
  onOpenAiDirector: () => void;
  onOpenChannelLogo: () => void;
  onOpenSettingsModal: () => void;
  onCreateProject: () => void;
  onOpenExportMp4Modal: (() => void) | null;
  isCorrupted: boolean;
}

export function TopHeader({
  activeProjectTitle,
  activeProjectLogoEnabled = false,
  language,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onNavigateProjects,
  onOpenCharacterStudio,
  onOpenAiDirector,
  onOpenChannelLogo,
  onOpenSettingsModal,
  onCreateProject,
  onOpenExportMp4Modal,
  isCorrupted,
}: TopHeaderProps) {
  const t = getUiText(language);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
        {/* Brand */}
        <button
          type="button"
          onClick={onNavigateProjects}
          className="min-w-0 truncate text-start text-sm font-extrabold tracking-tight text-slate-900 transition-colors hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400 sm:text-lg sm:whitespace-nowrap sm:shrink-0 cursor-pointer"
        >
          {t.brand}
        </button>

        {/* Clean Single-Line Nav */}
        <nav
          aria-label={language === 'ar' ? 'التنقل الرئيسي' : 'Primary Navigation'}
          className="hidden md:flex items-center gap-4 text-sm font-semibold text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={onNavigateProjects}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !activeProjectTitle
                ? 'text-blue-700 underline decoration-2 underline-offset-8 dark:text-blue-400'
                : 'hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.projectsNav}
          </button>

          <button
            type="button"
            onClick={onOpenAiDirector}
            disabled={isCorrupted}
            className="inline-flex items-center gap-1.5 py-1 transition-colors hover:text-slate-900 disabled:opacity-40 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clapperboard className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t.aiDirectorNav}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCharacterStudio}
            disabled={isCorrupted}
            className="inline-flex items-center gap-1.5 py-1 transition-colors hover:text-slate-900 disabled:opacity-40 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            <span>{t.charactersNav}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettingsModal}
            className="inline-flex items-center gap-1.5 py-1 transition-colors hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{t.storageNav}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={language === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{t.langSwitch}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{theme === 'dark' ? t.lightMode : t.darkMode}</span>
          </button>
        </nav>

        {/* Primary CTA + Standalone Channel Logo Button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="header-channel-logo-btn"
            onClick={onOpenChannelLogo}
            disabled={isCorrupted}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1.5 text-[11px] font-bold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 sm:h-4 sm:w-4" aria-hidden="true" />
            <span>{language === 'ar' ? 'لوجو القناة' : 'Channel Logo'}</span>
            {activeProjectLogoEnabled && (
              <span
                className="h-2 w-2 rounded-full bg-emerald-500"
                title={language === 'ar' ? 'مفعّل في هذا المشروع' : 'Enabled on active project'}
              />
            )}
          </button>

          {activeProjectTitle && onOpenExportMp4Modal ? (
            <button
              type="button"
              onClick={onOpenExportMp4Modal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{t.exportMp4}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateProject}
              disabled={isCorrupted}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{t.newProject}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
