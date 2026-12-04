import type { Project, QualityIssue } from '../types/studio';
import { estimateNarrationDurationSec, checkArabicTextTypography } from './arabicTextTools';
import { generateId, getContrastTextStyle, sanitizeDuration } from './studioLogic';
import { generateSubtitlesFromNarration } from './subtitleUtils';

function hexLuminance(hex: string): number {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex.trim()) ? hex.trim().slice(1) : '0F172A';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function analyzeProjectQuality(project: Project): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const mediaFilenames = new Set((project.mediaAssets ?? []).map((a) => a.fileName));

  const titleCounts = new Map<string, number>();
  for (const s of project.scenes) {
    const k = s.title.trim().toLowerCase();
    if (k) titleCounts.set(k, (titleCounts.get(k) ?? 0) + 1);
  }

  project.scenes.forEach((scene, sceneIndex) => {
    const dur = sanitizeDuration(scene.durationSec);
    const hasVisuals =
      (scene.elements?.length ?? 0) > 0 ||
      (scene.characters?.length ?? 0) > 0 ||
      (scene.chalkboards?.length ?? 0) > 0 ||
      (scene.charts?.length ?? 0) > 0 ||
      (scene.maps?.length ?? 0) > 0 ||
      (scene.simulations?.length ?? 0) > 0 ||
      (scene.processSteps?.length ?? 0) > 0 ||
      Boolean(scene.scene3d?.enabled);

    // 1. Empty scene check
    if (!scene.narrationText.trim() && !hasVisuals && !scene.audio) {
      issues.push({
        id: generateId('qa'),
        severity: 'warning',
        category: 'content',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `المشهد ${sceneIndex + 1} «${scene.title || 'بدون عنوان'}» شبه فارغ دون نص شرح أو عناصر بصرية.`,
        messageEn: `Scene ${sceneIndex + 1} "${scene.title || 'Untitled'}" is nearly empty with no narration or visuals.`,
        autoFixType: project.scenes.length > 1 ? 'remove_empty_scene' : undefined,
      });
    }

    // 2. Duplicate scene title
    const normalizedTitle = scene.title.trim().toLowerCase();
    if (normalizedTitle && (titleCounts.get(normalizedTitle) ?? 0) > 1) {
      issues.push({
        id: generateId('qa'),
        severity: 'info',
        category: 'content',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `عنوان المشهد «${scene.title}» مكرر في أكثر من مشهد.`,
        messageEn: `Scene title "${scene.title}" is duplicated across multiple scenes.`,
      });
    }

    // 3. Narration vs scene duration mismatch
    const estimatedSec = estimateNarrationDurationSec(scene.narrationText);
    if (estimatedSec > dur + 1) {
      issues.push({
        id: generateId('qa'),
        severity: 'warning',
        category: 'timing',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `مدة المشهد ${sceneIndex + 1} (${dur}ث) أقصر من مدة القراءة المتوقعة للنص (~${estimatedSec}ث).`,
        messageEn: `Scene ${sceneIndex + 1} duration (${dur}s) is shorter than estimated reading time (~${estimatedSec}s).`,
        autoFixType: 'extend_scene_duration',
      });
    }

    // 4. Audio duration vs scene duration mismatch
    if (scene.audio && scene.audio.durationSec > dur + 0.8) {
      issues.push({
        id: generateId('qa'),
        severity: 'error',
        category: 'timing',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `التسجيل الصوتي للمشهد ${sceneIndex + 1} (${scene.audio.durationSec.toFixed(1)}ث) أطول من مدة المشهد (${dur}ث) وسيُقتطع عند التصدير.`,
        messageEn: `Scene ${sceneIndex + 1} audio (${scene.audio.durationSec.toFixed(1)}s) exceeds scene duration (${dur}s).`,
        autoFixType: 'extend_scene_duration',
      });
    }

    // 5. Subtitle overlap or out-of-range check
    const subs = [...(scene.subtitles ?? [])].sort((a, b) => a.startSec - b.startSec);
    if (scene.narrationText.trim() && subs.length === 0) {
      issues.push({
        id: generateId('qa'),
        severity: 'info',
        category: 'subtitles',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `المشهد ${sceneIndex + 1} يحتوي على نص شرح دون ترجمات زمنية متولدة.`,
        messageEn: `Scene ${sceneIndex + 1} has narration text but no timed subtitles.`,
        autoFixType: 'regenerate_subtitles',
      });
    }
    for (let i = 0; i < subs.length; i += 1) {
      if (subs[i].endSec > dur + 0.5 || (i < subs.length - 1 && subs[i].endSec > subs[i + 1].startSec + 0.05)) {
        issues.push({
          id: generateId('qa'),
          severity: 'warning',
          category: 'subtitles',
          sceneId: scene.id,
          sceneIndex,
          messageAr: `تداخل أو تجاوز زمني في ترجمات المشهد ${sceneIndex + 1}.`,
          messageEn: `Subtitle cues overlap or exceed scene duration in scene ${sceneIndex + 1}.`,
          autoFixType: 'regenerate_subtitles',
        });
        break;
      }
    }

    // 6. Elements bounds, font size, contrast, missing media
    for (const el of scene.elements ?? []) {
      if (el.x < 3 || el.x > 97 || el.y < 3 || el.y > 97) {
        issues.push({
          id: generateId('qa'),
          severity: 'warning',
          category: 'bounds',
          sceneId: scene.id,
          sceneIndex,
          elementId: el.id,
          messageAr: `العنصر «${el.label}» في المشهد ${sceneIndex + 1} قريب من حافة الإطار أو خارجها.`,
          messageEn: `Element "${el.label}" in scene ${sceneIndex + 1} is outside safe screen bounds.`,
          autoFixType: 'clamp_bounds',
        });
      }
      if (el.type === 'text' && el.fontSize < 14) {
        issues.push({
          id: generateId('qa'),
          severity: 'warning',
          category: 'contrast',
          sceneId: scene.id,
          sceneIndex,
          elementId: el.id,
          messageAr: `حجم خط العنصر «${el.label}» صغير جدًا (${el.fontSize}px) وقد يصعب قراءته في الفيديو.`,
          messageEn: `Font size (${el.fontSize}px) on "${el.label}" is very small for video legibility.`,
          autoFixType: 'fix_contrast',
        });
      }
      if (
        el.type === 'text' &&
        (!el.backgroundColor || el.backgroundColor === 'transparent') &&
        /^#[0-9A-Fa-f]{6}$/.test(el.color) &&
        contrastRatio(el.color, scene.backgroundColor) < 3.0
      ) {
        issues.push({
          id: generateId('qa'),
          severity: 'warning',
          category: 'contrast',
          sceneId: scene.id,
          sceneIndex,
          elementId: el.id,
          messageAr: `تباين لون النص «${el.label}» منخفض مع خلفية المشهد ${sceneIndex + 1}.`,
          messageEn: `Low text contrast on "${el.label}" against scene ${sceneIndex + 1} background.`,
          autoFixType: 'fix_contrast',
        });
      }
      if (el.type === 'image' && el.assetFileName && !mediaFilenames.has(el.assetFileName)) {
        issues.push({
          id: generateId('qa'),
          severity: 'error',
          category: 'media',
          sceneId: scene.id,
          sceneIndex,
          elementId: el.id,
          messageAr: `الصورة المرتبطة بالعنصر «${el.label}» غير موجودة في قائمة أصول المشروع.`,
          messageEn: `Media asset "${el.assetFileName}" referenced by "${el.label}" is missing.`,
        });
      }
    }

    // 7. Character bounds check
    for (const ch of scene.characters ?? []) {
      if (ch.x < 4 || ch.x > 96 || ch.y < 10 || ch.y > 96) {
        issues.push({
          id: generateId('qa'),
          severity: 'warning',
          category: 'bounds',
          sceneId: scene.id,
          sceneIndex,
          elementId: ch.id,
          messageAr: `الشخصية «${ch.name}» في المشهد ${sceneIndex + 1} تقترب من خارج حدود المسرح.`,
          messageEn: `Character "${ch.name}" in scene ${sceneIndex + 1} is near or outside stage bounds.`,
          autoFixType: 'clamp_bounds',
        });
      }
    }

    // 8. Arabic typography check
    const typoWarnings = checkArabicTextTypography(scene.narrationText);
    if (typoWarnings.length > 0) {
      issues.push({
        id: generateId('qa'),
        severity: 'info',
        category: 'content',
        sceneId: scene.id,
        sceneIndex,
        messageAr: `تنسيق النص (المشهد ${sceneIndex + 1}): ${typoWarnings[0]}`,
        messageEn: `Typography notice (Scene ${sceneIndex + 1}): Mixed punctuation or spacing detected.`,
      });
    }
  });

  return issues;
}

export function applyQualityAutoFix(project: Project, issue: QualityIssue): Project {
  if (!issue.autoFixType) return project;

  if (issue.autoFixType === 'remove_empty_scene' && issue.sceneId && project.scenes.length > 1) {
    return {
      ...project,
      scenes: project.scenes.filter((s) => s.id !== issue.sceneId),
    };
  }

  return {
    ...project,
    scenes: project.scenes.map((scene) => {
      if (scene.id !== issue.sceneId) return scene;

      if (issue.autoFixType === 'extend_scene_duration') {
        const est = estimateNarrationDurationSec(scene.narrationText);
        const audioDur = scene.audio ? Math.ceil(scene.audio.durationSec) + 1 : 0;
        const targetDur = sanitizeDuration(Math.max(scene.durationSec, est, audioDur));
        return { ...scene, durationSec: targetDur };
      }

      if (issue.autoFixType === 'regenerate_subtitles') {
        return {
          ...scene,
          subtitles: generateSubtitlesFromNarration(scene.narrationText, scene.durationSec),
        };
      }

      if (issue.autoFixType === 'clamp_bounds') {
        return {
          ...scene,
          elements: (scene.elements ?? []).map((el) => ({
            ...el,
            x: Math.max(8, Math.min(92, el.x)),
            y: Math.max(8, Math.min(92, el.y)),
          })),
          characters: (scene.characters ?? []).map((ch) => ({
            ...ch,
            x: Math.max(10, Math.min(90, ch.x)),
            y: Math.max(20, Math.min(88, ch.y)),
          })),
        };
      }

      if (issue.autoFixType === 'fix_contrast') {
        const contrast = getContrastTextStyle(scene.backgroundColor);
        return {
          ...scene,
          elements: (scene.elements ?? []).map((el) => {
            if (issue.elementId && el.id !== issue.elementId) return el;
            return {
              ...el,
              fontSize: Math.max(18, el.fontSize),
              color: contrast.primaryText,
              backgroundColor:
                el.type === 'text' && (!el.backgroundColor || el.backgroundColor === 'transparent')
                  ? contrast.isDarkBackground
                    ? 'rgba(15, 23, 42, 0.72)'
                    : 'rgba(255, 255, 255, 0.85)'
                  : el.backgroundColor,
            };
          }),
        };
      }

      return scene;
    }),
  };
}
