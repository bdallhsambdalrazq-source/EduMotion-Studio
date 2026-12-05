import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  DownloadCloud,
  History,
  Keyboard,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import ProvidersPanel from './ProvidersPanel';
import { DEFAULT_ACCESSIBILITY_PREFS, diffProjectSnapshots } from '../utils/accessibility';
import type {
  AppLanguage,
  AspectRatio,
  DesktopUpdateState,
  EditorMode,
  PreUpdateBackupInfo,
  Project,
  ProjectSnapshot,
  StoreMigrationRecord,
  StudioSettings,
} from '../types/studio';
import { STUDIO_VERSION } from '../utils/studioLogic';
import {
  createProjectSnapshotApi,
  fetchDiagnostics,
  getDiagnosticsReportUrl,
  fetchProjectSnapshots,
  fetchStorageMigrations,
  fetchStudioSettings,
  fetchUpdateStatus,
  restoreProjectSnapshotApi,
  updateStudioSettings,
} from '../services/api';

interface SettingsModalProps {
  isOpen: boolean;
  language: AppLanguage;
  activeProject: Project | null;
  onClose: () => void;
  onSettingsUpdated?: (settings: StudioSettings) => void;
  onProjectRestored?: (project: Project) => void;
  onOpenStorageModal?: () => void;
}

type ModalTab = 'preferences' | 'snapshots' | 'diagnostics' | 'updates' | 'shortcuts' | 'providers';

function formatOperationError(
  error: unknown,
  language: AppLanguage,
  contextAr: string,
  contextEn: string
): string {
  const detail = error instanceof Error && error.message ? error.message : 'Unknown error';
  return language === 'ar' ? `${contextAr}: ${detail}` : `${contextEn}: ${detail}`;
}

export function SettingsModal({
  isOpen,
  language,
  activeProject,
  onClose,
  onSettingsUpdated,
  onProjectRestored,
  onOpenStorageModal,
}: SettingsModalProps) {
  const [tab, setTab] = useState<ModalTab>('preferences');
  const [settings, setSettings] = useState<StudioSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  const [snapLabel, setSnapLabel] = useState('');
  const [snapBusy, setSnapBusy] = useState(false);
  const [snapshotsError, setSnapshotsError] = useState<string | null>(null);

  const [diag, setDiag] = useState<Awaited<ReturnType<typeof fetchDiagnostics>> | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);

  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);
  const [migrationsInfo, setMigrationsInfo] = useState<{
    schemaVersion: number;
    appVersion: string;
    dataDir: string;
    history: StoreMigrationRecord[];
  } | null>(null);
  const [preBackups, setPreBackups] = useState<PreUpdateBackupInfo[]>([]);
  const [updateBusy, setUpdateBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const loadDiagnostics = useCallback(async () => {
    setDiagError(null);
    setDiagLoading(true);
    try {
      setDiag(await fetchDiagnostics());
    } catch (error) {
      setDiagError(formatOperationError(error, language, 'تعذر فحص النظام', 'Could not run diagnostics'));
    } finally {
      setDiagLoading(false);
    }
  }, [language]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusableSelector =
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusableElements = () =>
      dialog
        ? Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
            (element) => element.getAttribute('aria-hidden') !== 'true'
          )
        : [];
    getFocusableElements()[0]?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;

      const focusableElements = getFocusableElements();
      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
      previousFocusRef.current = null;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setErrorMsg(null);
    fetchStudioSettings()
      .then((res) => setSettings(res.settings))
      .catch((error: unknown) =>
        setErrorMsg(formatOperationError(error, language, 'تعذر تحميل الإعدادات', 'Could not load settings'))
      );
    if (activeProject) {
      setSnapshotsError(null);
      fetchProjectSnapshots(activeProject.id)
        .then((res) => setSnapshots(res.snapshots))
        .catch((error: unknown) => {
          setSnapshots([]);
          setSnapshotsError(
            formatOperationError(error, language, 'تعذر تحميل النسخ التاريخية', 'Could not load snapshots')
          );
        });
    }
  }, [isOpen, activeProject?.id, language]);

  useEffect(() => {
    if (isOpen && tab === 'diagnostics') void loadDiagnostics();
  }, [isOpen, tab, loadDiagnostics]);

  useEffect(() => {
    if (!isOpen || tab !== 'updates') return;
    let unsubscribe: (() => void) | undefined;
    fetchStorageMigrations()
      .then(setMigrationsInfo)
      .catch((error: unknown) =>
        setErrorMsg(formatOperationError(error, language, 'تعذر تحميل سجل الترحيل', 'Could not load migration history'))
      );
    if (window.edumotionDesktop) {
      window.edumotionDesktop.getUpdateState()
        .then(setUpdateState)
        .catch((error) =>
          setErrorMsg(formatOperationError(error, language, 'تعذر قراءة حالة التحديث', 'Could not read update status'))
        );
      window.edumotionDesktop.listPreUpdateBackups()
        .then(setPreBackups)
        .catch((error) =>
          setErrorMsg(formatOperationError(error, language, 'تعذر تحميل النسخ الاحتياطية', 'Could not load backups'))
        );
      unsubscribe = window.edumotionDesktop.onUpdateEvent((next) => setUpdateState(next));
    } else {
      fetchUpdateStatus()
        .then(setUpdateState)
        .catch((error: unknown) =>
          setErrorMsg(formatOperationError(error, language, 'تعذر قراءة حالة التحديث', 'Could not read update status'))
        );
    }
    return () => {
      unsubscribe?.();
    };
  }, [isOpen, tab, language]);

  if (!isOpen) return null;

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await updateStudioSettings(settings);
      setSettings(res.settings);
      onSettingsUpdated?.(res.settings);
      setStatusMsg(
        language === 'ar' ? 'تم حفظ الإعدادات بنجاح.' : 'Studio settings saved.'
      );
    } catch (error) {
      setErrorMsg(formatOperationError(error, language, 'تعذر حفظ الإعدادات', 'Could not save settings'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSnapshot = async () => {
    if (!activeProject) return;
    setSnapBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const label =
        snapLabel.trim() ||
        (language === 'ar' ? `نسخة محفوظة (${new Date().toLocaleTimeString()})` : `Snapshot (${new Date().toLocaleTimeString()})`);
      const res = await createProjectSnapshotApi(activeProject.id, label);
      setSnapshots(res.snapshots);
      setSnapLabel('');
      setStatusMsg(language === 'ar' ? 'تم حفظ نسخة المراجعة (Snapshot).' : 'Snapshot saved.');
    } catch (error) {
      setErrorMsg(formatOperationError(error, language, 'تعذر حفظ النسخة التاريخية', 'Could not save snapshot'));
    } finally {
      setSnapBusy(false);
    }
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    if (!activeProject) return;
    setSnapBusy(true);
    setErrorMsg(null);
    try {
      const res = await restoreProjectSnapshotApi(activeProject.id, snapshotId);
      onProjectRestored?.(res.project);
      setStatusMsg(language === 'ar' ? 'تمت استعادة النسخة بنجاح.' : 'Snapshot restored.');
    } catch (error) {
      setErrorMsg(formatOperationError(error, language, 'تعذرت استعادة النسخة التاريخية', 'Could not restore snapshot'));
    } finally {
      setSnapBusy(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      tabIndex={-1}
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Settings className="h-5 w-5 text-slate-700 dark:text-slate-300" aria-hidden="true" />
            <h2
              id="settings-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {language === 'ar'
                ? 'الإعدادات، النسخ التاريخية والتشخيص'
                : 'Settings, Snapshots & Diagnostics'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-slate-100 bg-slate-50 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => setTab('preferences')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === 'preferences'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{language === 'ar' ? 'تفضيلات الاستوديو' : 'Preferences'}</span>
          </button>
          {activeProject && (
            <button
              type="button"
              onClick={() => setTab('snapshots')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'snapshots'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>{language === 'ar' ? `سجل النسخ (${snapshots.length})` : `Snapshots (${snapshots.length})`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('diagnostics')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === 'diagnostics'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{language === 'ar' ? 'فحص النظام والملفات' : 'Diagnostics'}</span>
          </button>
          <button
            type="button"
            data-testid="settings-updates-tab"
            onClick={() => setTab('updates')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === 'updates'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <DownloadCloud className="h-3.5 w-3.5" />
            <span>{language === 'ar' ? 'التحديثات والترحيل' : 'Updates & Migrations'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('providers')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === 'providers'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{language === 'ar' ? 'مزودو الذكاء الاصطناعي' : 'AI Providers'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('shortcuts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === 'shortcuts'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>{language === 'ar' ? 'اختصارات لوحة المفاتيح' : 'Shortcuts'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {statusMsg && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              role="alert"
            >
              {errorMsg}
            </p>
          )}

          {tab === 'preferences' && settings && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'مستوى واجهة المحرر' : 'Editor Complexity Mode'}
                  </label>
                  <select
                    value={settings.editorMode}
                    onChange={(e) =>
                      setSettings({ ...settings, editorMode: e.target.value as EditorMode })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="pro">
                      {language === 'ar' ? 'الوضع الاحترافي (كامل الأدوات)' : 'Pro Mode (All Controls)'}
                    </option>
                    <option value="beginner">
                      {language === 'ar' ? 'الوضع المبسط للمبتدئين' : 'Beginner Mode (Guided)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'جودة المعاينة الحية' : 'Live Preview Quality'}
                  </label>
                  <select
                    value={settings.previewQuality}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        previewQuality: e.target.value === 'low' ? 'low' : 'high',
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="high">
                      {language === 'ar' ? 'عالية الدقة (High)' : 'High Quality'}
                    </option>
                    <option value="low">
                      {language === 'ar' ? 'أداء سريع (Fast Draft)' : 'Performance Draft (Low)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'نسبة الأبعاد الافتراضية' : 'Default Aspect Ratio'}
                  </label>
                  <select
                    value={settings.defaultAspectRatio}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        defaultAspectRatio: e.target.value as AspectRatio,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="16:9">16:9 (YouTube / عرض أفقي)</option>
                    <option value="9:16">9:16 (Shorts / Reels عمودي)</option>
                    <option value="1:1">1:1 (مربع اجتماعي)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {language === 'ar' ? 'معدل الإطارات الافتراضي' : 'Default FPS'}
                  </label>
                  <select
                    value={settings.defaultFps}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        defaultFps: Number(e.target.value) === 30 ? 30 : 24,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={30}>30 FPS</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span>
                    {language === 'ar'
                      ? 'تفعيل مزامنة الشفاه التلقائية للشخصيات (Auto Lip-Sync)'
                      : 'Enable Automatic Character Lip-Sync'}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.enableAutoLipSync}
                    onChange={(e) =>
                      setSettings({ ...settings, enableAutoLipSync: e.target.checked })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span>
                    {language === 'ar'
                      ? 'تفعيل رمش العين الطبيعي للشخصيات (Auto Blink)'
                      : 'Enable Natural Character Eye Blink'}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.enableAutoBlink}
                    onChange={(e) =>
                      setSettings({ ...settings, enableAutoBlink: e.target.checked })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
              </div>

              <div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/20">
                <div className="text-xs font-bold text-blue-900 dark:text-blue-200">
                  {language === 'ar' ? 'إمكانية الوصول (WCAG 2.2 AA)' : 'Accessibility (WCAG 2.2 AA)'}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">{language === 'ar' ? 'حجم النص العام' : 'Global Text Scale'}</span>
                  <select
                    value={(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS).fontScale}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        accessibility: {
                          ...(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS),
                          fontScale: Number(e.target.value) as 100 | 115 | 130,
                        },
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value={100}>100%</option>
                    <option value={115}>115%</option>
                    <option value={130}>130%</option>
                  </select>
                </div>
                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span>{language === 'ar' ? 'وضع التباين العالي' : 'High Contrast Mode'}</span>
                  <input
                    type="checkbox"
                    checked={(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS).highContrast}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        accessibility: {
                          ...(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS),
                          highContrast: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span>{language === 'ar' ? 'تقليل الحركة والانتقالات (Reduce Motion)' : 'Reduce Motion & Animations'}</span>
                  <input
                    type="checkbox"
                    checked={(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS).reduceMotion}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        accessibility: {
                          ...(settings.accessibility ?? DEFAULT_ACCESSIBILITY_PREFS),
                          reduceMotion: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{language === 'ar' ? 'حفظ التفضيلات' : 'Save Preferences'}</span>
              </button>
            </div>
          )}

          {tab === 'snapshots' && activeProject && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder={
                    language === 'ar'
                      ? 'وصف النسخة (مثل: قبل إضافة المشهد الختامي)...'
                      : 'Snapshot label (e.g. Before final scene)...'
                  }
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleCreateSnapshot}
                  disabled={snapBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>{language === 'ar' ? 'حفظ نسخة احتياطية الآن' : 'Save Snapshot Now'}</span>
                </button>
              </div>

              {snapshots.length >= 2 && (() => {
                const diff = diffProjectSnapshots(snapshots[1], snapshots[0]);
                return (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                    <strong>{language === 'ar' ? 'مقارنة أحدث نسختين:' : 'Latest Snapshot Comparison:'}</strong>{' '}
                    {language === 'ar'
                      ? `المشاهد: ${diff.sceneCountBefore} → ${diff.sceneCountAfter} | فرق المدة: ${diff.totalDurationDeltaSec}ث | الاختبارات: ${diff.quizCountDelta >= 0 ? '+' : ''}${diff.quizCountDelta}`
                      : `Scenes: ${diff.sceneCountBefore} → ${diff.sceneCountAfter} | Duration delta: ${diff.totalDurationDeltaSec}s | Quizzes: ${diff.quizCountDelta >= 0 ? '+' : ''}${diff.quizCountDelta}`}
                  </div>
                );
              })()}
              {snapshotsError ? (
                <div
                  className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                  role="alert"
                >
                  <p>{snapshotsError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeProject) return;
                      setSnapshotsError(null);
                      fetchProjectSnapshots(activeProject.id)
                        .then((res) => setSnapshots(res.snapshots))
                        .catch((error: unknown) =>
                          setSnapshotsError(
                            formatOperationError(error, language, 'تعذر تحميل النسخ التاريخية', 'Could not load snapshots')
                          )
                        );
                    }}
                    className="mt-3 rounded-lg border border-red-300 px-3 py-1.5 font-semibold hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-950 cursor-pointer"
                  >
                    {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  </button>
                </div>
              ) : snapshots.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
                  {language === 'ar'
                    ? 'لا توجد نسخ تاريخية محفوظة لهذا المشروع بعد.'
                    : 'No snapshots recorded for this project yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">{snap.label}</p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {new Date(snap.createdAt).toLocaleString()} · {snap.project.scenes.length}{' '}
                          {language === 'ar' ? 'مشاهد' : 'scenes'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreSnapshot(snap.id)}
                        disabled={snapBusy}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{language === 'ar' ? 'استعادة' : 'Restore'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'diagnostics' && (
            <div className="space-y-3 text-xs">
              {diagLoading ? (
                <div className="flex items-center justify-center py-8 text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin me-2" />
                  <span>{language === 'ar' ? 'جارٍ فحص النظام...' : 'Running diagnostics...'}</span>
                </div>
              ) : diagError ? (
                <div
                  className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                  role="alert"
                >
                  <p>{diagError}</p>
                  <button
                    type="button"
                    onClick={() => void loadDiagnostics()}
                    className="mt-3 rounded-lg border border-red-300 px-3 py-1.5 font-semibold hover:bg-red-100 dark:border-red-800 dark:hover:bg-red-950 cursor-pointer"
                  >
                    {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  </button>
                </div>
              ) : diag ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-slate-500">{language === 'ar' ? 'إصدار الاستوديو' : 'Studio Version'}</div>
                    <div className="mt-1 font-mono-tabular font-bold">
                      v{diag.studioVersion} (Schema v{diag.schemaVersion})
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-slate-500">{language === 'ar' ? 'محرك FFmpeg' : 'FFmpeg Encoder'}</div>
                    <div className={`mt-1 font-bold ${diag.ffmpegAvailable ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {diag.ffmpegAvailable
                        ? language === 'ar'
                          ? 'متاح ويعمل'
                          : 'Available'
                        : language === 'ar'
                        ? 'غير متوفر'
                        : 'Missing'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-slate-500">{language === 'ar' ? 'بيئة التشغيل' : 'Runtime & Memory'}</div>
                    <div className="mt-1 font-mono-tabular">
                      Node {diag.nodeVersion} · {diag.platform}/{diag.arch} · {diag.memoryRssMb} MB RSS
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-slate-500">{language === 'ar' ? 'سلامة الوسائط المحلية' : 'Media Asset Integrity'}</div>
                    <div className="mt-1 font-bold">
                      {diag.missingMediaCount === 0
                        ? language === 'ar'
                          ? 'جميع الملفات سليمة (0 مفقود)'
                          : 'All assets healthy (0 missing)'
                        : language === 'ar'
                        ? `${diag.missingMediaCount} ملفات مفقودة`
                        : `${diag.missingMediaCount} missing files`}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="text-slate-500">{language === 'ar' ? 'مكتبة الأصول المشتركة' : 'Shared Asset Library'}</div>
                    <div className="mt-1 font-bold">
                      {diag.reusableAssetsLibraryCorrupted
                        ? language === 'ar' ? 'ملف المكتبة يحتاج مراجعة' : 'Library metadata needs review'
                        : `${diag.reusableAssetCount ?? 0} · ${((diag.reusableAssetBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB`}
                    </div>
                    {(diag.missingReusableAssetCount ?? 0) > 0 && <div className="mt-1 text-xs text-red-600">{language === 'ar' ? `${diag.missingReusableAssetCount} ملفات مفقودة` : `${diag.missingReusableAssetCount} missing files`}</div>}
                  </div>
                  <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-slate-500">{language === 'ar' ? 'مسار حفظ البيانات المحلي' : 'Local Data Directory'}</div>
                        <div dir="ltr" className="mt-1 break-all font-mono text-[11px]">
                          {diag.dataDir}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={getDiagnosticsReportUrl('md')}
                          download="edumotion-diagnostics.md"
                          className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
                        >
                          {language === 'ar' ? 'تصدير تقرير (Markdown)' : 'Export Report (MD)'}
                        </a>
                        <a
                          href={getDiagnosticsReportUrl('json')}
                          download="edumotion-diagnostics.json"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {language === 'ar' ? 'تصدير JSON' : 'Export JSON'}
                        </a>
                        {onOpenStorageModal && (
                          <button
                            type="button"
                            onClick={onOpenStorageModal}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                          >
                            {language === 'ar' ? 'إدارة النسخ الاحتياطي (.bak)' : 'Manage (.bak) Storage'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      {language === 'ar'
                        ? `مركز تحليل الأعطال والحلول المقترحة (${diag.issues?.length ?? 0})`
                        : `Diagnostics & Suggested Fixes (${diag.issues?.length ?? 0})`}
                    </div>
                    {!diag.issues || diag.issues.length === 0 ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                        {language === 'ar'
                          ? 'لم يتم اكتشاف أي أعطال في التخزين أو الوسائط أو محرك التصدير.'
                          : 'No storage, media, or encoder issues detected.'}
                      </div>
                    ) : (
                      diag.issues.map((issue) => (
                        <div
                          key={issue.id}
                          className={`rounded-lg border p-3 ${
                            issue.severity === 'error'
                              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200'
                              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                          }`}
                        >
                          <div className="font-bold">{language === 'ar' ? issue.titleAr : issue.titleEn}</div>
                          <div className="mt-1 opacity-90">
                            <strong>{language === 'ar' ? 'السبب:' : 'Cause:'}</strong>{' '}
                            {language === 'ar' ? issue.causeAr : issue.causeEn}
                          </div>
                          <div className="mt-1">
                            <strong>{language === 'ar' ? 'الحل المقترح:' : 'Suggested Fix:'}</strong>{' '}
                            {language === 'ar' ? issue.suggestedFixAr : issue.suggestedFixEn}
                          </div>
                          {issue.details && (
                            <div dir="ltr" className="mt-1 font-mono text-[11px] opacity-80">
                              {issue.details}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {tab === 'updates' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      {language === 'ar'
                        ? 'حالة التحديثات التلقائية (Windows Electron)'
                        : 'Desktop Auto-Updater Status'}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {updateState
                        ? `v${updateState.currentVersion} · Schema v${updateState.schemaVersion} · ${updateState.status}`
                        : language === 'ar'
                        ? 'جارٍ قراءة الحالة...'
                        : 'Loading status...'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {window.edumotionDesktop ? (
                      <>
                        <button
                          type="button"
                          disabled={updateBusy}
                          onClick={async () => {
                            if (!window.edumotionDesktop) return;
                            setUpdateBusy(true);
                            setErrorMsg(null);
                            try {
                              const next = await window.edumotionDesktop.checkForUpdates();
                              setUpdateState(next);
                            } catch (error) {
                              setErrorMsg(formatOperationError(error, language, 'تعذر فحص التحديثات', 'Could not check for updates'));
                            } finally {
                              setUpdateBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{language === 'ar' ? 'فحص التحديثات' : 'Check Updates'}</span>
                        </button>
                        {updateState?.status === 'available' && (
                          <button
                            type="button"
                            disabled={updateBusy}
                            onClick={async () => {
                              if (!window.edumotionDesktop) return;
                              setUpdateBusy(true);
                              setErrorMsg(null);
                              try {
                                const next = await window.edumotionDesktop.downloadUpdate();
                                setUpdateState(next);
                              } catch (error) {
                                setErrorMsg(formatOperationError(error, language, 'تعذر تنزيل التحديث', 'Could not download update'));
                              } finally {
                                setUpdateBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <DownloadCloud className="h-3.5 w-3.5" />
                            <span>{language === 'ar' ? 'تنزيل التحديث' : 'Download Update'}</span>
                          </button>
                        )}
                        {updateState?.status === 'downloaded' && (
                          <button
                            type="button"
                            disabled={updateBusy}
                            onClick={async () => {
                              if (!window.edumotionDesktop) return;
                              setUpdateBusy(true);
                              setErrorMsg(null);
                              try {
                                await window.edumotionDesktop.installUpdate();
                              } catch (error) {
                                setErrorMsg(formatOperationError(error, language, 'تعذر تثبيت التحديث', 'Could not install update'));
                              } finally {
                                setUpdateBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 font-bold text-white hover:bg-indigo-800 cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{language === 'ar' ? 'تثبيت الآن وإعادة التشغيل' : 'Install & Restart'}</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        {language === 'ar'
                          ? 'التحديث التلقائي متاح في تطبيق Windows Desktop المثبّت، وهنا سجل الترحيل الكامل'
                          : 'Auto-updater runs inside installed Windows Desktop app; showing schema status here'}
                      </span>
                    )}
                  </div>
                </div>
                {updateState?.errorMessage && (
                  <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                    {updateState.errorMessage}
                  </p>
                )}
              </div>

              {window.edumotionDesktop && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      {language === 'ar' ? 'النسخ الاحتياطية قبل التحديث (Pre-Update Backups)' : 'Pre-Update Backups'}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.edumotionDesktop) return;
                        setErrorMsg(null);
                        try {
                          const b = await window.edumotionDesktop.createPreUpdateBackup('manual-backup');
                          setPreBackups((prev) => [b, ...prev]);
                          setStatusMsg(language === 'ar' ? 'تم إنشاء نسخة أمان قبل التحديث.' : 'Created pre-update safety backup.');
                        } catch (error) {
                          setErrorMsg(formatOperationError(error, language, 'تعذر إنشاء النسخة الاحتياطية', 'Could not create backup'));
                        }
                      }}
                      className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                    >
                      {language === 'ar' ? '+ نسخة قبل التحديث' : '+ Create Safety Backup'}
                    </button>
                  </div>
                  {preBackups.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      {language === 'ar' ? 'لا توجد نسخ احتياطية قبل التحديث بعد.' : 'No pre-update backups recorded yet.'}
                    </p>
                  ) : (
                    preBackups.map((bk) => (
                      <div key={bk.id} className="flex items-center justify-between rounded border border-slate-200 p-2 dark:border-slate-800">
                        <div>
                          <div className="font-bold">{bk.reason} · v{bk.appVersion}</div>
                          <div className="font-mono-tabular text-[10px] text-slate-500">
                            {new Date(bk.createdAt).toLocaleString()} · {bk.fileCount} files
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.edumotionDesktop) return;
                            setErrorMsg(null);
                            try {
                              await window.edumotionDesktop.restorePreUpdateBackup(bk.id);
                              setStatusMsg(language === 'ar' ? 'تمت استعادة نسخة التراجع بنجاح.' : 'Backup restored.');
                            } catch (error) {
                              setErrorMsg(formatOperationError(error, language, 'تعذرت استعادة النسخة الاحتياطية', 'Could not restore backup'));
                            }
                          }}
                          className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
                        >
                          {language === 'ar' ? 'تراجع واستعادة' : 'Rollback'}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Schema Migration History */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {language === 'ar'
                      ? 'سجل ترحيل قاعدة البيانات المحلية (Schema Migrations)'
                      : 'Local Schema Migration History'}
                  </span>
                  {migrationsInfo && (
                    <span className="font-mono-tabular text-[11px] text-slate-500">
                      v{migrationsInfo.appVersion} · Schema v{migrationsInfo.schemaVersion}
                    </span>
                  )}
                </div>
                {!migrationsInfo || migrationsInfo.history.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    {language === 'ar'
                      ? 'تم تهيئة قاعدة البيانات على أحدث إصدار بنجاح دون فقدان أي مشاريع.'
                      : 'Storage initialized cleanly on current schema version with zero data loss.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {migrationsInfo.history.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] dark:border-slate-700 dark:bg-slate-800/60"
                      >
                        <div>
                          <span className="font-bold">
                            v{rec.fromSchemaVersion} → v{rec.toSchemaVersion}
                          </span>
                          <span className="ms-2 text-slate-600 dark:text-slate-300">{rec.notes}</span>
                        </div>
                        <span className="font-mono-tabular text-[10px] text-slate-500">
                          {new Date(rec.migratedAt).toLocaleString()} · {rec.projectCount} proj
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Full Studio Source Package Download */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/30 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                      {language === 'ar'
                        ? 'تنزيل الحزمة الكاملة لملفات المشروع (Source + Windows Scripts)'
                        : 'Download Complete Project Source Package (.zip)'}
                    </div>
                    <p className="mt-0.5 text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
                      {language === 'ar'
                        ? 'يحتوي كل ملفات الكود والواجهة والخادم وElectron مع ملفَي تشغيل-EduMotion.bat وبناء-مثبت-ويندوز-Setup.bat للتشغيل أو بناء EduMotion Studio Setup.exe على Windows 10/11.'
                        : 'Includes complete React, Express, Electron, and Windows batch scripts for local launch or building EduMotion Studio Setup.exe on Windows.'}
                    </p>
                  </div>
                  <a
                    href="/api/studio/download-source-zip"
                    download={`EduMotion-Studio-${STUDIO_VERSION}-Complete.zip`}
                    data-testid="settings-download-source-zip-btn"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-800 cursor-pointer"
                  >
                    <DownloadCloud className="h-4 w-4" />
                    <span>
                      {language === 'ar'
                        ? 'تنزيل ملفات المشروع (.zip)'
                        : 'Download Project ZIP'}
                    </span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {tab === 'providers' && <ProvidersPanel language={language} />}

          {tab === 'shortcuts' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
              {[
                { key: 'Space', ar: 'تشغيل / إيقاف مؤقت للمعاينة', en: 'Play / Pause stage preview' },
                { key: 'Ctrl + Z', ar: 'تراجع عن آخر تعديل (Undo)', en: 'Undo last edit' },
                { key: 'Ctrl + Y', ar: 'إعادة التعديل (Redo)', en: 'Redo edit' },
                { key: '← / →', ar: 'التنقل خطوة زمنية (0.5 ث)', en: 'Step playhead ±0.5s' },
                { key: 'Delete', ar: 'حذف العنصر أو الشخصية المحددة', en: 'Delete selected element/character' },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {language === 'ar' ? row.ar : row.en}
                  </span>
                  <kbd
                    dir="ltr"
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {row.key}
                  </kbd>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {language === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
