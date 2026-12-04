import type {
  AppLanguage,
  InteractiveActivity,
  InteractiveActivityKind,
  InteractiveDragPair,
} from '../types/studio';
import { generateId } from './studioLogic';

export function createDefaultInteractiveActivity(
  kind: InteractiveActivityKind,
  language: AppLanguage = 'ar'
): InteractiveActivity {
  const isAr = language === 'ar';
  if (kind === 'drag_drop') {
    return {
      id: generateId('act'),
      kind: 'drag_drop',
      title: isAr ? 'نشاط مطابقة بالسحب والإفلات' : 'Drag & Drop Matching Activity',
      reusable: true,
      dragPairs: [
        { id: generateId('dp'), left: isAr ? 'الخلية النباتية' : 'Plant Cell', right: isAr ? 'تحتوي جدارًا خلويًا' : 'Has a cell wall' },
        { id: generateId('dp'), left: isAr ? 'الميتوكوندريا' : 'Mitochondria', right: isAr ? 'إنتاج الطاقة ATP' : 'ATP energy production' },
      ],
    };
  }
  if (kind === 'mind_map') {
    const rootId = generateId('mm');
    return {
      id: generateId('act'),
      kind: 'mind_map',
      title: isAr ? 'خريطة ذهنية تفاعلية' : 'Interactive Mind Map',
      reusable: true,
      mindMapNodes: [
        { id: rootId, label: isAr ? 'المفهوم الرئيسي' : 'Core Concept', color: '#2563EB' },
        { id: generateId('mm'), parentId: rootId, label: isAr ? 'الفرع الأول' : 'Branch 1', color: '#059669' },
        { id: generateId('mm'), parentId: rootId, label: isAr ? 'الفرع الثاني' : 'Branch 2', color: '#7C3AED' },
      ],
    };
  }
  return {
    id: generateId('act'),
    kind: 'hotspot_pause',
    title: isAr ? 'نقطة توقف تفاعلية أثناء الفيديو' : 'Interactive Video Pause Checkpoint',
    pauseAtSec: 5,
    questionPrompt: isAr ? 'ما الخطوة التالية في هذا الشرح؟' : 'What is the next step in this explanation?',
    options: isAr ? ['الخطوة أ', 'الخطوة ب', 'الخطوة ج'] : ['Step A', 'Step B', 'Step C'],
    correctOptionIndex: 0,
    reusable: true,
  };
}

export function evaluateDragDropMatches(
  pairs: InteractiveDragPair[],
  selectedRightByLeftId: Record<string, string>
): { correct: number; total: number; percent: number } {
  if (!pairs.length) return { correct: 0, total: 0, percent: 0 };
  let correct = 0;
  for (const pair of pairs) {
    if ((selectedRightByLeftId[pair.id] || '').trim() === pair.right.trim()) {
      correct += 1;
    }
  }
  return {
    correct,
    total: pairs.length,
    percent: Math.round((correct / pairs.length) * 100),
  };
}
