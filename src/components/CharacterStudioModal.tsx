import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Save, Sparkles, Trash2, UserPlus, X } from 'lucide-react';
import type {
  AccessoryId,
  AppLanguage,
  CharacterActionId,
  CharacterAppearance,
  CharacterTemplate,
  FacialExpressionId,
  HairStyleId,
  OutfitStyleId,
  StageCharacterInstance,
} from '../types/studio';
import {
  BUILT_IN_CHARACTER_TEMPLATES,
  CHARACTER_ACTION_OPTIONS,
  instantiateCharacterFromTemplate,
} from '../utils/characterLibrary';
import { renderCharacter2D } from '../utils/characterRenderer2D';
import { generateId } from '../utils/studioLogic';
import {
  deleteCustomCharacterApi,
  fetchCustomCharacters,
  generateAiCharacter,
  saveCustomCharacterApi,
} from '../services/api';

interface CharacterStudioModalProps {
  isOpen: boolean;
  language: AppLanguage;
  hasActiveScene: boolean;
  onClose: () => void;
  onInsertCharacter: (character: StageCharacterInstance) => void;
}

const HAIR_OPTIONS: Array<{ id: HairStyleId; ar: string; en: string }> = [
  { id: 'short', ar: 'قصير', en: 'Short' },
  { id: 'curly', ar: 'مجعد', en: 'Curly' },
  { id: 'bob', ar: 'قصير ناعم', en: 'Bob' },
  { id: 'long', ar: 'طويل', en: 'Long' },
  { id: 'bun', ar: 'كعكة شعر', en: 'Bun' },
  { id: 'hijab', ar: 'حجاب', en: 'Hijab' },
  { id: 'spiky', ar: 'شبابي شائك', en: 'Spiky' },
  { id: 'bald', ar: 'بدون شعر / روبوت', en: 'None / Robot' },
];

const OUTFIT_OPTIONS: Array<{ id: OutfitStyleId; ar: string; en: string }> = [
  { id: 'suit', ar: 'بدلة رسمية', en: 'Formal Suit' },
  { id: 'school_uniform', ar: 'زي مدرسي', en: 'School Uniform' },
  { id: 'lab_coat', ar: 'معطف مختبر', en: 'Lab Coat' },
  { id: 'doctor_coat', ar: 'معطف طبيب', en: 'Doctor Coat' },
  { id: 'overalls', ar: 'ملابس هندسة', en: 'Work Overalls' },
  { id: 'casual', ar: 'ملابس كاجوال', en: 'Casual' },
  { id: 'robot_chassis', ar: 'هيكل روبوت', en: 'Robot Chassis' },
  { id: 'feathers', ar: 'ريش بومة', en: 'Owl Feathers' },
];

const ACCESSORY_OPTIONS: Array<{ id: AccessoryId; ar: string; en: string }> = [
  { id: 'none', ar: 'بدون', en: 'None' },
  { id: 'glasses', ar: 'نظارة طبية', en: 'Glasses' },
  { id: 'graduation_cap', ar: 'قبعة تخرج', en: 'Graduation Cap' },
  { id: 'hardhat', ar: 'خوذة أمان', en: 'Hardhat' },
  { id: 'stethoscope', ar: 'سماعة طبيب', en: 'Stethoscope' },
  { id: 'headphones', ar: 'سماعات رأس', en: 'Headphones' },
  { id: 'bow', ar: 'فيونكة', en: 'Hair Bow' },
];

const EXPRESSION_OPTIONS: Array<{ id: FacialExpressionId; ar: string; en: string }> = [
  { id: 'happy', ar: 'سعيد', en: 'Happy' },
  { id: 'neutral', ar: 'طبيعي', en: 'Neutral' },
  { id: 'speaking', ar: 'متحدث', en: 'Speaking' },
  { id: 'thinking', ar: 'مفكر', en: 'Thinking' },
  { id: 'surprised', ar: 'مندهش', en: 'Surprised' },
  { id: 'sad', ar: 'حزين', en: 'Sad' },
];

export function CharacterStudioModal({
  isOpen,
  language,
  hasActiveScene,
  onClose,
  onInsertCharacter,
}: CharacterStudioModalProps) {
  const [customChars, setCustomChars] = useState<CharacterTemplate[]>([]);
  const [selectedTpl, setSelectedTpl] = useState<CharacterTemplate>(
    BUILT_IN_CHARACTER_TEMPLATES[0]
  );
  const [customName, setCustomName] = useState(BUILT_IN_CHARACTER_TEMPLATES[0].nameAr);
  const [appearance, setAppearance] = useState<CharacterAppearance>({
    ...BUILT_IN_CHARACTER_TEMPLATES[0].appearance,
  });
  const [testAction, setTestAction] = useState<CharacterActionId>('explain');
  const [testExpression, setTestExpression] = useState<FacialExpressionId>('happy');
  const [lipSyncTest, setLipSyncTest] = useState(true);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatusMsg(null);
    fetchCustomCharacters()
      .then((res) => setCustomChars(res.characters))
      .catch(() => {});
  }, [isOpen]);

  // Live animated 2D skeletal rig preview inside the modal
  useEffect(() => {
    if (!isOpen) return;
    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const t = (now - start) / 1000;
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
          grad.addColorStop(0, '#0F172A');
          grad.addColorStop(1, '#1E293B');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(0, canvas.height * 0.82, canvas.width, canvas.height * 0.18);

          const dummyInstance: StageCharacterInstance = {
            id: 'preview_char',
            templateId: selectedTpl.id,
            name: customName,
            x: 50,
            y: 80,
            scale: 1.55,
            flipX: false,
            zIndex: 10,
            appearance,
            defaultAction: testAction,
            defaultExpression: testExpression,
            lipSyncEnabled: lipSyncTest,
            actionClips: [],
            keyframes: [],
          };

          renderCharacter2D(ctx, canvas.width, canvas.height, dummyInstance, t, {
            narrationText: lipSyncTest ? 'مرحبًا بكم في درس اليوم المفيد والممتع!' : '',
            sceneDurationSec: 8,
            enableAutoBlink: true,
          });
        }
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, appearance, testAction, testExpression, lipSyncTest, selectedTpl.id, customName]);

  if (!isOpen) return null;

  const allTemplates = [...customChars, ...BUILT_IN_CHARACTER_TEMPLATES];

  const handleSelectTemplate = (tpl: CharacterTemplate) => {
    setSelectedTpl(tpl);
    setCustomName(language === 'ar' ? tpl.nameAr : tpl.nameEn);
    setAppearance({ ...tpl.appearance });
    setTestExpression(tpl.defaultExpression);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleSaveCustom = async () => {
    setSaveBusy(true);
    setErrorMsg(null);
    try {
      const payload: CharacterTemplate = {
        id: selectedTpl.isBuiltIn ? generateId('char') : selectedTpl.id,
        nameAr: customName.trim() || 'شخصية مخصصة',
        nameEn: customName.trim() || 'Custom Character',
        descriptionAr: 'شخصية مخصصة محفوظة في مكتبة المستخدم',
        descriptionEn: 'Custom saved character rig',
        appearance: { ...appearance },
        defaultExpression: testExpression,
      };
      const res = await saveCustomCharacterApi(payload);
      setCustomChars(res.characters);
      setSelectedTpl(res.character);
      setStatusMsg(
        language === 'ar'
          ? 'تم حفظ الشخصية في مكتبتك لإعادة استخدامها.'
          : 'Character saved to your reusable library.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDeleteCustom = async (charId: string) => {
    try {
      const res = await deleteCustomCharacterApi(charId);
      setCustomChars(res.characters);
      if (selectedTpl.id === charId) {
        handleSelectTemplate(BUILT_IN_CHARACTER_TEMPLATES[0]);
      }
    } catch {
      // ignore
    }
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const bp = await generateAiCharacter({ prompt: aiPrompt.trim(), language });
      const tpl: CharacterTemplate = {
        ...bp,
        id: generateId('char'),
        isBuiltIn: false,
      };
      setSelectedTpl(tpl);
      setCustomName(language === 'ar' ? tpl.nameAr : tpl.nameEn);
      setAppearance({ ...tpl.appearance });
      setTestExpression(tpl.defaultExpression);
      setStatusMsg(
        language === 'ar'
          ? 'تم توليد تصميم الشخصية بالذكاء الاصطناعي! يمكنك تعديلها أو حفظها.'
          : 'Character generated! Customize or save it below.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI generation failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddToScene = () => {
    const instance = instantiateCharacterFromTemplate(
      { ...selectedTpl, appearance, defaultExpression: testExpression },
      { action: testAction, lang: language }
    );
    instance.name = customName.trim() || instance.name;
    instance.lipSyncEnabled = lipSyncTest;
    onInsertCharacter(instance);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="char-studio-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id="char-studio-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar' ? 'استوديو الشخصيات الكرتونية (Rigged 2D)' : 'Cartoon Character Rig Studio'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'شخصيات بمفاصل حقيقية قابلة للتحريك، التخصيص، التزامن الصوتي (Lip-Sync)، والحفظ في المكتبة.'
                : 'Articulated skeletal characters with customizable traits, pose actions, and lip-sync.'}
            </p>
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

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-[260px_280px_1fr]">
          {/* Column 1: Library list + AI generator */}
          <div className="space-y-4">
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/40">
              <label className="block text-xs font-bold text-blue-900 dark:text-blue-200">
                {language === 'ar' ? 'توليد شخصية من وصف نصي (AI)' : 'Generate from Text (AI)'}
              </label>
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={language === 'ar' ? 'عالم فضاء بنظارات...' : 'Astronaut girl with glasses...'}
                  className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAiGenerate}
                  disabled={aiBusy || !aiPrompt.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
              <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200">
                {language === 'ar' ? 'استيراد صورة شخصية (PNG / JPG / WebP)' : 'Import Character Image (PNG / JPG / WebP)'}
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const dataUrl = String(reader.result || '');
                      if (dataUrl.startsWith('data:image/')) {
                        setAppearance((prev) => ({ ...prev, customImageUrl: dataUrl }));
                        setCustomName(file.name.replace(/\.[^.]+$/, ''));
                        setStatusMsg(language === 'ar' ? 'تم استيراد صورة الشخصية! يمكنك تحريكها ومزامنة فمها.' : 'Character image imported! Ready for animation & lip-sync.');
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="block w-full text-[11px]"
                />
                {appearance.customImageUrl && (
                  <button
                    type="button"
                    onClick={() => setAppearance((prev) => ({ ...prev, customImageUrl: undefined }))}
                    className="rounded border border-red-300 px-2 py-1 text-[10px] font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    {language === 'ar' ? 'إلغاء الصورة المستوردة' : 'Clear Imported Image'}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {language === 'ar' ? `القوالب المتاحة (${allTemplates.length})` : `Templates (${allTemplates.length})`}
              </h3>
              <div className="max-h-[340px] space-y-1.5 overflow-y-auto pe-1">
                {allTemplates.map((tpl) => {
                  const active = selectedTpl.id === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        active
                          ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTemplate(tpl)}
                        className="flex flex-1 items-center gap-2 text-start cursor-pointer"
                      >
                        <span
                          style={{ backgroundColor: tpl.appearance.outfitPrimary }}
                          className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900 dark:text-slate-100">
                            {language === 'ar' ? tpl.nameAr : tpl.nameEn}
                          </div>
                          <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {tpl.isBuiltIn ? (language === 'ar' ? 'قالب أساسي' : 'Built-in') : (language === 'ar' ? 'مخصص' : 'Custom')}
                          </div>
                        </div>
                      </button>
                      {!tpl.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(tpl.id)}
                          className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          title={language === 'ar' ? 'حذف' : 'Delete'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Column 2: Live Rig Preview & Action Tester */}
          <div className="space-y-3">
            <canvas
              ref={previewCanvasRef}
              width={280}
              height={320}
              className="w-full rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'تجربة الحركة' : 'Test Action'}
                </label>
                <select
                  value={testAction}
                  onChange={(e) => setTestAction(e.target.value as CharacterActionId)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {CHARACTER_ACTION_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {language === 'ar' ? a.ar : a.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'تعبير الوجه' : 'Expression'}
                </label>
                <select
                  value={testExpression}
                  onChange={(e) => setTestExpression(e.target.value as FacialExpressionId)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {EXPRESSION_OPTIONS.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {language === 'ar' ? ex.ar : ex.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800/70 cursor-pointer">
              <span>{language === 'ar' ? 'تفعيل تحريك الفم (Lip-Sync)' : 'Enable Lip-Sync'}</span>
              <input
                type="checkbox"
                checked={lipSyncTest}
                onChange={(e) => setLipSyncTest(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
          </div>

          {/* Column 3: Appearance Customizer */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {language === 'ar' ? 'اسم الشخصية' : 'Character Name'}
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'الشعر / الحجاب' : 'Hair / Hijab'}
                </label>
                <select
                  value={appearance.hairStyle}
                  onChange={(e) =>
                    setAppearance({ ...appearance, hairStyle: e.target.value as HairStyleId })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {HAIR_OPTIONS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {language === 'ar' ? h.ar : h.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'الزي / الملابس' : 'Outfit Style'}
                </label>
                <select
                  value={appearance.outfitStyle}
                  onChange={(e) =>
                    setAppearance({ ...appearance, outfitStyle: e.target.value as OutfitStyleId })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {OUTFIT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {language === 'ar' ? o.ar : o.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'الإكسسوار' : 'Accessory'}
                </label>
                <select
                  value={appearance.accessory}
                  onChange={(e) =>
                    setAppearance({ ...appearance, accessory: e.target.value as AccessoryId })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {ACCESSORY_OPTIONS.map((ac) => (
                    <option key={ac.id} value={ac.id}>
                      {language === 'ar' ? ac.ar : ac.en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {language === 'ar' ? 'الفئة العمرية' : 'Age Scale'}
                </label>
                <select
                  value={appearance.ageGroup}
                  onChange={(e) => {
                    const age = e.target.value as CharacterAppearance['ageGroup'];
                    setAppearance({
                      ...appearance,
                      ageGroup: age,
                      heightScale: age === 'child' ? 0.83 : age === 'teen' ? 0.92 : 1.02,
                    });
                  }}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="child">{language === 'ar' ? 'طفل' : 'Child'}</option>
                  <option value="teen">{language === 'ar' ? 'ناشئ' : 'Teen'}</option>
                  <option value="adult">{language === 'ar' ? 'بالغ' : 'Adult'}</option>
                </select>
              </div>
            </div>

            {/* Color Customization */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                {language === 'ar' ? 'البشرة' : 'Skin'}
                <input
                  type="color"
                  value={appearance.skinColor}
                  onChange={(e) => setAppearance({ ...appearance, skinColor: e.target.value })}
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300"
                />
              </label>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                {language === 'ar' ? 'الشعر' : 'Hair'}
                <input
                  type="color"
                  value={appearance.hairColor}
                  onChange={(e) => setAppearance({ ...appearance, hairColor: e.target.value })}
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300"
                />
              </label>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                {language === 'ar' ? 'الزي' : 'Outfit'}
                <input
                  type="color"
                  value={appearance.outfitPrimary}
                  onChange={(e) => setAppearance({ ...appearance, outfitPrimary: e.target.value })}
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300"
                />
              </label>
              <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                {language === 'ar' ? 'ثانوي' : 'Accent'}
                <input
                  type="color"
                  value={appearance.outfitSecondary}
                  onChange={(e) => setAppearance({ ...appearance, outfitSecondary: e.target.value })}
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300"
                />
              </label>
            </div>

            {statusMsg && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                {statusMsg}
              </p>
            )}
            {errorMsg && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSaveCustom}
                disabled={saveBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{language === 'ar' ? 'حفظ في المكتبة' : 'Save to Library'}</span>
              </button>
              {hasActiveScene && (
                <button
                  type="button"
                  onClick={handleAddToScene}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{language === 'ar' ? 'إدراج في المشهد الحالي' : 'Add to Current Scene'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
