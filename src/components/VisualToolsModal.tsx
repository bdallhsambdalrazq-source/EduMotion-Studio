import { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Code2,
  FlaskConical,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnimatedChartConfig,
  AppLanguage,
  ChartVisualType,
  InteractiveMapConfig,
  MapRegionId,
  ProcessDiagramConfig,
  ProcessDiagramStyle,
  ScienceSimulationConfig,
  SimulationPresetId,
} from '../types/studio';
import {
  createDefaultChart,
  createDefaultMap,
  createDefaultProcessDiagram,
  createDefaultSimulation,
  generateId,
} from '../utils/studioLogic';

export type VisualToolTab = 'chart' | 'map' | 'simulation' | 'process';

interface VisualToolsModalProps {
  isOpen: boolean;
  language: AppLanguage;
  sceneDurationSec: number;
  initialTab?: VisualToolTab;
  editingChart?: AnimatedChartConfig | null;
  editingMap?: InteractiveMapConfig | null;
  editingSimulation?: ScienceSimulationConfig | null;
  editingProcess?: ProcessDiagramConfig | null;
  onClose: () => void;
  onSaveChart: (chart: AnimatedChartConfig) => void;
  onSaveMap: (map: InteractiveMapConfig) => void;
  onSaveSimulation: (sim: ScienceSimulationConfig) => void;
  onSaveProcess: (proc: ProcessDiagramConfig) => void;
}

const SIM_PRESETS: Array<{
  id: SimulationPresetId;
  labelAr: string;
  labelEn: string;
  paramA: string;
  defaultA: number;
  paramB: string;
  defaultB: number;
}> = [
  {
    id: 'electric_circuit',
    labelAr: 'الدائرة الكهربائية وقانون أوم',
    labelEn: 'Electric Circuit & Ohm Law',
    paramA: 'الجهد (V)',
    defaultA: 12,
    paramB: 'المقاومة (Ω)',
    defaultB: 4,
  },
  {
    id: 'pendulum_gravity',
    labelAr: 'البندول البسيط والجاذبية',
    labelEn: 'Simple Pendulum & Gravity',
    paramA: 'الطول النسبي (%)',
    defaultA: 65,
    paramB: 'الجاذبية (m/s²)',
    defaultB: 9.8,
  },
  {
    id: 'optics_refraction',
    labelAr: 'انكسار الضوء وقانون سنيل',
    labelEn: 'Optics & Refraction',
    paramA: 'زاوية السقوط (°)',
    defaultA: 42,
    paramB: 'معامل الانكسار ×10',
    defaultB: 15,
  },
  {
    id: 'states_of_matter',
    labelAr: 'حالات المادة الثلاث والحرارة',
    labelEn: 'States of Matter',
    paramA: 'درجة الحرارة (%)',
    defaultA: 55,
    paramB: 'الضغط (atm)',
    defaultB: 1,
  },
  {
    id: 'photosynthesis',
    labelAr: 'البناء الضوئي في النبات',
    labelEn: 'Photosynthesis',
    paramA: 'شدة الضوء (%)',
    defaultA: 75,
    paramB: 'نسبة CO₂',
    defaultB: 40,
  },
  {
    id: 'accounting_balance',
    labelAr: 'ميزان المعادلة المحاسبية',
    labelEn: 'Accounting Balance Scale',
    paramA: 'الأصول',
    defaultA: 120,
    paramB: 'الخصوم + الملكية',
    defaultB: 120,
  },
];

export function VisualToolsModal({
  isOpen,
  language,
  sceneDurationSec,
  initialTab = 'chart',
  editingChart,
  editingMap,
  editingSimulation,
  editingProcess,
  onClose,
  onSaveChart,
  onSaveMap,
  onSaveSimulation,
  onSaveProcess,
}: VisualToolsModalProps) {
  const isAr = language === 'ar';
  const [activeTab, setActiveTab] = useState<VisualToolTab>(initialTab);

  const [chart, setChart] = useState<AnimatedChartConfig>(() =>
    createDefaultChart(sceneDurationSec)
  );
  const [map, setMap] = useState<InteractiveMapConfig>(() =>
    createDefaultMap(sceneDurationSec)
  );
  const [sim, setSim] = useState<ScienceSimulationConfig>(() =>
    createDefaultSimulation(sceneDurationSec)
  );
  const [proc, setProc] = useState<ProcessDiagramConfig>(() =>
    createDefaultProcessDiagram(sceneDurationSec)
  );

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setChart(
      editingChart
        ? JSON.parse(JSON.stringify(editingChart))
        : createDefaultChart(sceneDurationSec)
    );
    setMap(
      editingMap
        ? JSON.parse(JSON.stringify(editingMap))
        : createDefaultMap(sceneDurationSec)
    );
    setSim(
      editingSimulation
        ? JSON.parse(JSON.stringify(editingSimulation))
        : createDefaultSimulation(sceneDurationSec)
    );
    setProc(
      editingProcess
        ? JSON.parse(JSON.stringify(editingProcess))
        : createDefaultProcessDiagram(sceneDurationSec)
    );
  }, [
    isOpen,
    initialTab,
    editingChart,
    editingMap,
    editingSimulation,
    editingProcess,
    sceneDurationSec,
  ]);

  if (!isOpen) return null;

  const handleSaveCurrent = () => {
    if (activeTab === 'chart') {
      onSaveChart(chart);
    } else if (activeTab === 'map') {
      onSaveMap(map);
    } else if (activeTab === 'simulation') {
      onSaveSimulation(sim);
    } else {
      onSaveProcess(proc);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-tools-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="visual-tools-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {isAr
                ? 'أدوات التصميم التعليمي اليدوي (رسوم بيانية، خرائط، مختبر، خطوات)'
                : 'Manual Educational Visual Builder'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? 'صمّم الجداول والرسوم والخرائط والمحاكاة يدويًا بالكامل وتحكم في توقيتها.'
                : 'Manually build charts, tables, maps, labs, and code/step walkthroughs offline.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 bg-slate-50 px-6 py-2.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
          {(
            [
              { id: 'chart', icon: BarChart3, labelAr: 'رسم بياني / جدول', labelEn: 'Chart / Table' },
              { id: 'map', icon: MapPin, labelAr: 'خريطة تفاعلية', labelEn: 'Interactive Map' },
              { id: 'simulation', icon: FlaskConical, labelAr: 'محاكاة وتجارب', labelEn: 'Lab Simulation' },
              { id: 'process', icon: Code2, labelAr: 'خطوات / كود', labelEn: 'Steps / Code' },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{isAr ? t.labelAr : t.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeTab === 'chart' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'عنوان الرسم أو الجدول' : 'Chart / Table Title'}
                  </label>
                  <input
                    type="text"
                    value={chart.title}
                    onChange={(e) => setChart({ ...chart, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'النوع' : 'Chart Style'}
                  </label>
                  <select
                    value={chart.chartType}
                    onChange={(e) =>
                      setChart({ ...chart, chartType: e.target.value as ChartVisualType })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="bar">{isAr ? 'أعمدة بيانية' : 'Bar Chart'}</option>
                    <option value="line">{isAr ? 'منحنى خطي' : 'Line Chart'}</option>
                    <option value="pie">{isAr ? 'توزيع دائري' : 'Pie Chart'}</option>
                    <option value="comparison_table">{isAr ? 'جدول مقارنة' : 'Comparison Table'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'الفئات / المحور الأفقي (مفصولة بفاصلة ,)' : 'Categories (comma separated)'}
                  </label>
                  <input
                    type="text"
                    value={chart.categories.join(', ')}
                    onChange={(e) =>
                      setChart({
                        ...chart,
                        categories: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'الوحدة (مثال % أو kg)' : 'Unit'}
                  </label>
                  <input
                    type="text"
                    value={chart.unit ?? ''}
                    onChange={(e) => setChart({ ...chart, unit: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'سلاسل القيم' : 'Data Series'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChart({
                        ...chart,
                        series: [
                          ...chart.series,
                          {
                            id: generateId('ser'),
                            name: isAr ? `مجموعة ${chart.series.length + 1}` : `Series ${chart.series.length + 1}`,
                            color: '#22C55E',
                            values: chart.categories.map(() => 50),
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة سلسلة' : 'Add Series'}</span>
                  </button>
                </div>

                {chart.series.map((ser, idx) => (
                  <div
                    key={ser.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_64px_1.5fr_36px] dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <input
                      type="text"
                      value={ser.name}
                      onChange={(e) => {
                        const next = [...chart.series];
                        next[idx] = { ...ser, name: e.target.value };
                        setChart({ ...chart, series: next });
                      }}
                      placeholder={isAr ? 'اسم السلسلة' : 'Series name'}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="color"
                      value={ser.color}
                      onChange={(e) => {
                        const next = [...chart.series];
                        next[idx] = { ...ser, color: e.target.value };
                        setChart({ ...chart, series: next });
                      }}
                      className="h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={ser.values.join(', ')}
                      onChange={(e) => {
                        const nums = e.target.value
                          .split(',')
                          .map((n) => Number(n.trim()))
                          .map((n) => (Number.isFinite(n) ? n : 0));
                        const next = [...chart.series];
                        next[idx] = { ...ser, values: nums };
                        setChart({ ...chart, series: next });
                      }}
                      placeholder="42, 68, 84, 96"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={chart.series.length <= 1}
                      onClick={() =>
                        setChart({
                          ...chart,
                          series: chart.series.filter((s) => s.id !== ser.id),
                        })
                      }
                      className="flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'map' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'عنوان الخريطة' : 'Map Title'}
                  </label>
                  <input
                    type="text"
                    value={map.title}
                    onChange={(e) => setMap({ ...map, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'النطاق الجغرافي' : 'Region'}
                  </label>
                  <select
                    value={map.region}
                    onChange={(e) =>
                      setMap({ ...map, region: e.target.value as MapRegionId })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="arab_world">{isAr ? 'الوطن العربي' : 'Arab World'}</option>
                    <option value="egypt_nile">{isAr ? 'مصر ووادي النيل' : 'Egypt & Nile'}</option>
                    <option value="gulf">{isAr ? 'الخليج العربي' : 'Arabian Gulf'}</option>
                    <option value="europe">{isAr ? 'أوروبا والمتوسط' : 'Europe'}</option>
                    <option value="world">{isAr ? 'خريطة العالم' : 'World Map'}</option>
                    <option value="custom_grid">{isAr ? 'شبكة جغرافية حرة' : 'Custom Grid'}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'النقاط والعلامات على الخريطة' : 'Map Pins / Markers'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMap({
                        ...map,
                        markers: [
                          ...map.markers,
                          {
                            id: generateId('pin'),
                            label: isAr ? `نقطة ${map.markers.length + 1}` : `Point ${map.markers.length + 1}`,
                            x: 50,
                            y: 50,
                            color: '#38BDF8',
                            stepOrder: map.markers.length + 1,
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة علامة' : 'Add Pin'}</span>
                  </button>
                </div>
                {map.markers.map((pin, idx) => (
                  <div
                    key={pin.id}
                    className="grid grid-cols-[1fr_70px_70px_54px_32px] gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <input
                      type="text"
                      value={pin.label}
                      onChange={(e) => {
                        const next = [...map.markers];
                        next[idx] = { ...pin, label: e.target.value };
                        setMap({ ...map, markers: next });
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={5}
                      max={95}
                      value={pin.x}
                      onChange={(e) => {
                        const next = [...map.markers];
                        next[idx] = { ...pin, x: Number(e.target.value) };
                        setMap({ ...map, markers: next });
                      }}
                      title="X %"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={5}
                      max={95}
                      value={pin.y}
                      onChange={(e) => {
                        const next = [...map.markers];
                        next[idx] = { ...pin, y: Number(e.target.value) };
                        setMap({ ...map, markers: next });
                      }}
                      title="Y %"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="color"
                      value={pin.color}
                      onChange={(e) => {
                        const next = [...map.markers];
                        next[idx] = { ...pin, color: e.target.value };
                        setMap({ ...map, markers: next });
                      }}
                      className="h-7 w-full rounded border border-slate-300 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMap({
                          ...map,
                          markers: map.markers.filter((m) => m.id !== pin.id),
                          routes: map.routes.filter(
                            (r) => r.fromMarkerId !== pin.id && r.toMarkerId !== pin.id
                          ),
                        })
                      }
                      className="flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'simulation' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'نوع المختبر والمحاكاة' : 'Simulation Preset'}
                  </label>
                  <select
                    value={sim.simType}
                    onChange={(e) => {
                      const preset = SIM_PRESETS.find((p) => p.id === e.target.value);
                      if (!preset) return;
                      setSim({
                        ...sim,
                        simType: preset.id,
                        title: isAr ? preset.labelAr : preset.labelEn,
                        paramALabel: preset.paramA,
                        paramAValue: preset.defaultA,
                        paramBLabel: preset.paramB,
                        paramBValue: preset.defaultB,
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {SIM_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr ? p.labelAr : p.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'عنوان بطاقة التجربة' : 'Lab Card Title'}
                  </label>
                  <input
                    type="text"
                    value={sim.title}
                    onChange={(e) => setSim({ ...sim, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isAr ? 'المعامل الأول (Param A)' : 'Parameter A'}
                  </label>
                  <input
                    type="text"
                    value={sim.paramALabel}
                    onChange={(e) => setSim({ ...sim, paramALabel: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                  />
                  <input
                    type="number"
                    step={0.5}
                    value={sim.paramAValue}
                    onChange={(e) => setSim({ ...sim, paramAValue: Number(e.target.value) })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono-tabular text-xs dark:border-slate-600 dark:bg-slate-900"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isAr ? 'المعامل الثاني (Param B)' : 'Parameter B'}
                  </label>
                  <input
                    type="text"
                    value={sim.paramBLabel}
                    onChange={(e) => setSim({ ...sim, paramBLabel: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                  />
                  <input
                    type="number"
                    step={0.5}
                    value={sim.paramBValue}
                    onChange={(e) => setSim({ ...sim, paramBValue: Number(e.target.value) })}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono-tabular text-xs dark:border-slate-600 dark:bg-slate-900"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sim.showFormulas}
                  onChange={(e) => setSim({ ...sim, showFormulas: e.target.checked })}
                  className="h-4 w-4 accent-purple-600 cursor-pointer"
                />
                <span>{isAr ? 'إظهار المعادلة الرياضية أسفل التجربة' : 'Show formula overlay'}</span>
              </label>
            </div>
          )}

          {activeTab === 'process' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'العنوان' : 'Title'}
                  </label>
                  <input
                    type="text"
                    value={proc.title}
                    onChange={(e) => setProc({ ...proc, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'نمط العرض' : 'Style'}
                  </label>
                  <select
                    value={proc.style}
                    onChange={(e) =>
                      setProc({ ...proc, style: e.target.value as ProcessDiagramStyle })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="steps">{isAr ? 'خطوات مرقمة' : 'Numbered Steps'}</option>
                    <option value="timeline">{isAr ? 'خط زمني' : 'Timeline'}</option>
                    <option value="code_walkthrough">{isAr ? 'تتبع الكود البرمجي' : 'Code Walkthrough'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'لغة البرمجة (للكود)' : 'Code Language'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={proc.codeLanguage ?? 'python'}
                    onChange={(e) => setProc({ ...proc, codeLanguage: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'عناصر التسلسل وتوقيت ظهورها' : 'Sequence Items'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setProc({
                        ...proc,
                        items: [
                          ...proc.items,
                          {
                            id: generateId('stp'),
                            title: isAr ? `خطوة ${proc.items.length + 1}` : `Step ${proc.items.length + 1}`,
                            detail: isAr ? 'شرح الخطوة للطلاب' : 'Step explanation',
                            codeLine: 'result = step()',
                            revealSec: Math.min(sceneDurationSec - 0.5, proc.items.length * 1.5 + 0.4),
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة خطوة' : 'Add Step'}</span>
                  </button>
                </div>

                {proc.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1.2fr_1fr_70px_32px] dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...proc.items];
                        next[idx] = { ...item, title: e.target.value };
                        setProc({ ...proc, items: next });
                      }}
                      placeholder={isAr ? 'عنوان الخطوة' : 'Step title'}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      value={item.detail}
                      onChange={(e) => {
                        const next = [...proc.items];
                        next[idx] = { ...item, detail: e.target.value };
                        setProc({ ...proc, items: next });
                      }}
                      placeholder={isAr ? 'التفصيل' : 'Detail'}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={item.codeLine ?? ''}
                      onChange={(e) => {
                        const next = [...proc.items];
                        next[idx] = { ...item, codeLine: e.target.value };
                        setProc({ ...proc, items: next });
                      }}
                      placeholder="code()"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      step={0.2}
                      min={0}
                      max={sceneDurationSec}
                      value={item.revealSec}
                      onChange={(e) => {
                        const next = [...proc.items];
                        next[idx] = { ...item, revealSec: Number(e.target.value) };
                        setProc({ ...proc, items: next });
                      }}
                      title="Reveal (sec)"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-600 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={proc.items.length <= 1}
                      onClick={() =>
                        setProc({
                          ...proc,
                          items: proc.items.filter((i) => i.id !== item.id),
                        })
                      }
                      className="flex items-center justify-center text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleSaveCurrent}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{isAr ? 'حفظ وإدراج في المشهد' : 'Save & Insert into Scene'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
