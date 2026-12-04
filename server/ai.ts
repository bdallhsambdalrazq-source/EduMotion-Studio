import { Type } from '@google/genai';
import { createRoutedClient } from './providers/bridge';
import { resolveChain, runTts } from './providers/registry';
import { ProviderError, type ProviderTask } from './providers/types';
import type {
  AppLanguage,
  AspectRatio,
  CharacterActionId,
  CharacterTemplate,
  EnvironmentPresetId,
  FacialExpressionId,
  QuizItem,
  ThreePresetId,
} from '../src/types/studio';

function getAiClient(task: ProviderTask) {
  if (resolveChain(task).length === 0) {
    throw new AiServiceError(
      'AI_NOT_CONFIGURED',
      'لا يوجد مزود ذكاء اصطناعي مفعّل. أضف مفتاح API من «مزودو الذكاء الاصطناعي» في الإعدادات.',
      503
    );
  }
  return createRoutedClient(task);
}

export class AiServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number = 500) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function isAiConfigured(): boolean {
  return resolveChain('lesson').length > 0;
}

async function withBackoffRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (err instanceof ProviderError) {
        break; // إعادة المحاولة تتم داخل طبقة المزودين نفسها
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /503|500|429|RESOURCE_EXHAUSTED|UNAVAILABLE|fetch/i.test(msg);
      if (!isTransient || attempt === retries) {
        break;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw mapGeminiError(lastError);
}

function mapGeminiError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;
  if (err instanceof ProviderError) {
    return new AiServiceError(
      err.code === 'NOT_CONFIGURED' ? 'AI_NOT_CONFIGURED' : err.code,
      err.message,
      err.status
    );
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|API_KEY_INVALID|401|403/i.test(msg)) {
    return new AiServiceError(
      'INVALID_API_KEY',
      'مفتاح Gemini API غير صالح أو مرفوض الصلاحيات. يرجى التحقق من GEMINI_API_KEY في Settings > Secrets.',
      403
    );
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return new AiServiceError(
      'QUOTA_EXCEEDED',
      'تم تجاوز حد الاستخدام المؤقت لخدمة Gemini API. يرجى المحاولة بعد قليل أو الترقية لباقة أعلى.',
      429
    );
  }
  return new AiServiceError(
    'AI_REQUEST_FAILED',
    `تعذّر إتمام الطلب عبر Gemini API: ${msg}`,
    502
  );
}

export interface GeneratedSceneDraft {
  title: string;
  narrationText: string;
  durationSec: number;
  backgroundColor: string;
  notes: string;
  visualSuggestion: string;
  suggested3dPreset: ThreePresetId;
  keyPointText: string;
}

export interface GeneratedLessonDraft {
  projectTitle: string;
  projectDescription: string;
  scenes: GeneratedSceneDraft[];
}

export async function generateEducationalStoryboard(input: {
  topic: string;
  language: AppLanguage;
  sceneCount: number;
  gradeLevel?: string;
  sourceText?: string;
}): Promise<GeneratedLessonDraft> {
  const ai = getAiClient('lesson');
  const safeCount = Math.max(2, Math.min(8, Math.round(input.sceneCount || 4)));
  const langLabel = input.language === 'ar' ? 'Arabic (العربية الفصحى المبسطة)' : 'English';

  const promptParts = [
    `Create a structured educational video lesson storyboard in ${langLabel}.`,
    `Topic: "${input.topic}".`,
    input.gradeLevel ? `Target audience / grade: "${input.gradeLevel}".` : '',
    `Number of scenes: ${safeCount}.`,
    input.sourceText
      ? `Reference material excerpt:\n"""\n${input.sourceText.slice(0, 6000)}\n"""`
      : '',
    `For each scene provide: title, narrationText (25-45 words), durationSec (6-15), backgroundColor (hex from '#0F172A','#1E3A8A','#065F46','#7C2D12','#312E81','#FEF3C7'), notes, visualSuggestion, suggested3dPreset, keyPointText.`,
  ]
    .filter(Boolean)
    .join('\n');

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptParts,
      config: {
        systemInstruction:
          'You are an instructional designer and educational motion director. Output accurate, pedagogical, classroom-ready content strictly following the requested JSON schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  backgroundColor: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  visualSuggestion: { type: Type.STRING },
                  suggested3dPreset: { type: Type.STRING },
                  keyPointText: { type: Type.STRING },
                },
                required: [
                  'title',
                  'narrationText',
                  'durationSec',
                  'backgroundColor',
                  'notes',
                  'visualSuggestion',
                  'suggested3dPreset',
                  'keyPointText',
                ],
              },
            },
          },
          required: ['projectTitle', 'projectDescription', 'scenes'],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    if (!raw) {
      throw new AiServiceError('EMPTY_AI_RESPONSE', 'لم يُرجع الذكاء الاصطناعي محتوى.', 502);
    }
    return JSON.parse(raw) as GeneratedLessonDraft;
  });
}

export interface DirectorPlanScene {
  title: string;
  narrationText: string;
  durationSec: number;
  environmentPreset: EnvironmentPresetId;
  useCharacter?: boolean;
  recommendedVisualMode?:
    | 'chalkboard'
    | 'chart'
    | 'map'
    | 'simulation'
    | 'code_steps'
    | '3d'
    | 'text'
    | 'character';
  characterTemplateId: string;
  characterAction: CharacterActionId;
  characterExpression: FacialExpressionId;
  chalkboardEquations: string[];
  enable3D: boolean;
  preset3D: ThreePresetId;
  keyPointText: string;
  visualChart?: {
    title: string;
    chartType: 'bar' | 'line' | 'pie' | 'comparison_table';
    categories: string[];
    values: number[];
    seriesName: string;
  };
  visualMap?: {
    title: string;
    region: 'world' | 'arab_world' | 'egypt_nile' | 'gulf' | 'europe';
    markerLabels: string[];
  };
  visualSimulation?: {
    title: string;
    simType:
      | 'electric_circuit'
      | 'pendulum_gravity'
      | 'optics_refraction'
      | 'states_of_matter'
      | 'photosynthesis'
      | 'accounting_balance';
  };
  visualSteps?: {
    title: string;
    style: 'steps' | 'timeline' | 'code_walkthrough';
    items: Array<{ title: string; detail: string; codeLine?: string }>;
  };
}

export interface DirectorProductionPlan {
  projectTitle: string;
  projectDescription: string;
  visualStyleSummary: string;
  recommendedMusicId: 'pad_calm' | 'pad_science' | 'upbeat_kids';
  learningObjectives: string[];
  scenes: DirectorPlanScene[];
}

export async function generateDirectorProductionPlan(input: {
  idea: string;
  language: AppLanguage;
  gradeLevel?: string;
  subject?: string;
  aspectRatio?: AspectRatio;
  sceneCount?: number;
}): Promise<DirectorProductionPlan> {
  const ai = getAiClient('script');
  const safeCount = Math.max(2, Math.min(8, Math.round(input.sceneCount || 4)));
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Design an educational lesson production draft in ${langLabel} for user review before applying.`,
        `Idea: "${input.idea}"`,
        input.subject ? `Subject: "${input.subject}"` : '',
        input.gradeLevel ? `Grade: "${input.gradeLevel}"` : '',
        `Aspect Ratio: ${input.aspectRatio || '16:9'}`,
        `Scenes count: ${safeCount}`,
        `Choose the most pedagogically appropriate visual mode per scene (recommendedVisualMode: chalkboard, chart, map, simulation, code_steps, 3d, text, character). Do NOT force cartoon characters unless useful for explanation (set useCharacter=false when clean charts/maps/diagrams/chalkboards are clearer).`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`,
      ]
        .filter(Boolean)
        .join('\n'),
      config: {
        systemInstruction:
          'You are an expert educational instructional designer assisting a teacher or trainer. Propose clear, accurate educational scenes using chalkboards, charts/comparison tables, maps, science simulations, step-by-step walkthroughs, 3D models, or optional characters only where appropriate.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            visualStyleSummary: { type: Type.STRING },
            recommendedMusicId: { type: Type.STRING },
            learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  environmentPreset: { type: Type.STRING },
                  useCharacter: { type: Type.BOOLEAN },
                  recommendedVisualMode: { type: Type.STRING },
                  characterTemplateId: { type: Type.STRING },
                  characterAction: { type: Type.STRING },
                  characterExpression: { type: Type.STRING },
                  chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  enable3D: { type: Type.BOOLEAN },
                  preset3D: { type: Type.STRING },
                  keyPointText: { type: Type.STRING },
                },
                required: [
                  'title',
                  'narrationText',
                  'durationSec',
                  'environmentPreset',
                  'useCharacter',
                  'recommendedVisualMode',
                  'characterTemplateId',
                  'characterAction',
                  'characterExpression',
                  'chalkboardEquations',
                  'enable3D',
                  'preset3D',
                  'keyPointText',
                ],
              },
            },
          },
          required: [
            'projectTitle',
            'projectDescription',
            'visualStyleSummary',
            'recommendedMusicId',
            'learningObjectives',
            'scenes',
          ],
        },
      },
    });

    return JSON.parse((response.text ?? '').trim()) as DirectorProductionPlan;
  });
}

export async function convertScriptToAnimation(input: {
  script: string;
  language: AppLanguage;
}): Promise<DirectorProductionPlan> {
  const ai = getAiClient('script');
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Convert the following action/dialogue script into a scene-by-scene 2D/3D animation choreography JSON in ${langLabel}.`,
        `Script:\n"""\n${input.script.slice(0, 7000)}\n"""`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`,
      ].join('\n'),
      config: {
        systemInstruction:
          'You parse descriptive scripts into explicit animated scenes, choosing the closest matching environment, character rig, joint action, facial expression, narration, and chalkboard points.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            visualStyleSummary: { type: Type.STRING },
            recommendedMusicId: { type: Type.STRING },
            learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  environmentPreset: { type: Type.STRING },
                  characterTemplateId: { type: Type.STRING },
                  characterAction: { type: Type.STRING },
                  characterExpression: { type: Type.STRING },
                  chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  enable3D: { type: Type.BOOLEAN },
                  preset3D: { type: Type.STRING },
                  keyPointText: { type: Type.STRING },
                },
                required: [
                  'title',
                  'narrationText',
                  'durationSec',
                  'environmentPreset',
                  'characterTemplateId',
                  'characterAction',
                  'characterExpression',
                  'chalkboardEquations',
                  'enable3D',
                  'preset3D',
                  'keyPointText',
                ],
              },
            },
          },
          required: [
            'projectTitle',
            'projectDescription',
            'visualStyleSummary',
            'recommendedMusicId',
            'learningObjectives',
            'scenes',
          ],
        },
      },
    });

    return JSON.parse((response.text ?? '').trim()) as DirectorProductionPlan;
  });
}

export async function generateCharacterBlueprint(input: {
  prompt: string;
  language: AppLanguage;
}): Promise<Omit<CharacterTemplate, 'id'>> {
  const ai = getAiClient('script');

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Create a customizable 2D cartoon character rig configuration matching this description: "${input.prompt}"`,
        `Allowed role: student_boy, student_girl, teacher_male, teacher_female, scientist, doctor, engineer, robot, owl_mascot, custom`,
        `Allowed gender: male, female, neutral`,
        `Allowed ageGroup: child, teen, adult`,
        `Allowed hairStyle: short, curly, bun, hijab, long, spiky, bob, bald`,
        `Allowed outfitStyle: casual, suit, lab_coat, doctor_coat, overalls, school_uniform, robot_chassis, feathers`,
        `Allowed accessory: none, glasses, graduation_cap, headphones, hardhat, stethoscope, bow`,
        `Allowed defaultExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Return valid hex colors (#RRGGBB) for skinColor, hairColor, eyeColor, outfitPrimary, outfitSecondary.`,
      ].join('\n'),
      config: {
        systemInstruction: 'Design clean appealing cartoon character palettes and traits in strict JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nameAr: { type: Type.STRING },
            nameEn: { type: Type.STRING },
            descriptionAr: { type: Type.STRING },
            descriptionEn: { type: Type.STRING },
            defaultExpression: { type: Type.STRING },
            role: { type: Type.STRING },
            gender: { type: Type.STRING },
            ageGroup: { type: Type.STRING },
            skinColor: { type: Type.STRING },
            hairStyle: { type: Type.STRING },
            hairColor: { type: Type.STRING },
            eyeColor: { type: Type.STRING },
            outfitStyle: { type: Type.STRING },
            outfitPrimary: { type: Type.STRING },
            outfitSecondary: { type: Type.STRING },
            accessory: { type: Type.STRING },
          },
          required: [
            'nameAr',
            'nameEn',
            'descriptionAr',
            'descriptionEn',
            'defaultExpression',
            'role',
            'gender',
            'ageGroup',
            'skinColor',
            'hairStyle',
            'hairColor',
            'eyeColor',
            'outfitStyle',
            'outfitPrimary',
            'outfitSecondary',
            'accessory',
          ],
        },
      },
    });

    const p = JSON.parse((response.text ?? '').trim());
    return {
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      descriptionAr: p.descriptionAr,
      descriptionEn: p.descriptionEn,
      defaultExpression: p.defaultExpression || 'happy',
      appearance: {
        role: p.role || 'custom',
        gender: p.gender || 'neutral',
        ageGroup: p.ageGroup || 'adult',
        skinColor: p.skinColor || '#E5B28A',
        hairStyle: p.hairStyle || 'short',
        hairColor: p.hairColor || '#1E293B',
        eyeColor: p.eyeColor || '#1E293B',
        outfitStyle: p.outfitStyle || 'casual',
        outfitPrimary: p.outfitPrimary || '#2563EB',
        outfitSecondary: p.outfitSecondary || '#F59E0B',
        accessory: p.accessory || 'none',
        heightScale: 1,
        widthScale: 1,
      },
    };
  });
}

export async function generateEducationalQuiz(input: {
  topic: string;
  lessonText: string;
  questionCount: number;
  language: AppLanguage;
}): Promise<QuizItem[]> {
  const ai = getAiClient('quiz');
  const safeCount = Math.max(2, Math.min(10, Math.round(input.questionCount || 4)));
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Generate ${safeCount} educational assessment questions in ${langLabel}.`,
        `Topic: "${input.topic}"`,
        input.lessonText ? `Lesson content:\n"""\n${input.lessonText.slice(0, 5000)}\n"""` : '',
        `Include a mix of type: 'mcq', 'true_false', and 'short_answer'. For mcq provide 4 options. Provide exact correctAnswer and concise explanation.`,
      ]
        .filter(Boolean)
        .join('\n'),
      config: {
        systemInstruction: 'Create clear, unambiguous student assessment questions strictly grounded in educational accuracy.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['type', 'question', 'options', 'correctAnswer', 'explanation'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '').trim()) as { items: Array<Omit<QuizItem, 'id'>> };
    return (parsed.items ?? []).map((item, idx) => ({
      id: `quiz_${Date.now().toString(36)}_${idx}`,
      type:
        item.type === 'true_false' || item.type === 'short_answer' ? item.type : 'mcq',
      question: item.question,
      options: item.options ?? [],
      correctAnswer: item.correctAnswer,
      explanation: item.explanation,
      timeLimitSec: 12,
    }));
  });
}

export async function enhanceSceneContent(input: {
  sceneTitle: string;
  narrationText: string;
  language: AppLanguage;
}): Promise<{
  improvedTitle: string;
  improvedNarration: string;
  visualSuggestion: string;
  keyPointText: string;
}> {
  const ai = getAiClient('lesson');
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Improve and clarify this educational scene in ${langLabel}.\nTitle: "${input.sceneTitle}"\nNarration: "${input.narrationText}"`,
      config: {
        systemInstruction:
          'Refine educational scripts for clarity, spoken cadence, and visual storytelling.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            improvedTitle: { type: Type.STRING },
            improvedNarration: { type: Type.STRING },
            visualSuggestion: { type: Type.STRING },
            keyPointText: { type: Type.STRING },
          },
          required: ['improvedTitle', 'improvedNarration', 'visualSuggestion', 'keyPointText'],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    return JSON.parse(raw);
  });
}

export async function regenerateSingleScene(input: {
  projectTitle: string;
  sceneTitle: string;
  narrationText: string;
  instruction: string;
  language: AppLanguage;
}): Promise<DirectorPlanScene> {
  const ai = getAiClient('script');
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Regenerate and strengthen this single educational scene in ${langLabel} for project "${input.projectTitle}".`,
        `Current Title: "${input.sceneTitle}"`,
        `Current Narration: "${input.narrationText}"`,
        `User Improvement Request: "${input.instruction || 'Make explanation clearer, richer visually, and engaging'}"`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`,
      ].join('\n'),
      config: {
        systemInstruction: 'Output a single upgraded animated educational scene in strict JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            narrationText: { type: Type.STRING },
            durationSec: { type: Type.INTEGER },
            environmentPreset: { type: Type.STRING },
            useCharacter: { type: Type.BOOLEAN },
            recommendedVisualMode: { type: Type.STRING },
            characterTemplateId: { type: Type.STRING },
            characterAction: { type: Type.STRING },
            characterExpression: { type: Type.STRING },
            chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
            enable3D: { type: Type.BOOLEAN },
            preset3D: { type: Type.STRING },
            keyPointText: { type: Type.STRING },
          },
          required: [
            'title',
            'narrationText',
            'durationSec',
            'environmentPreset',
            'useCharacter',
            'recommendedVisualMode',
            'characterTemplateId',
            'characterAction',
            'characterExpression',
            'chalkboardEquations',
            'enable3D',
            'preset3D',
            'keyPointText',
          ],
        },
      },
    });

    return JSON.parse((response.text ?? '').trim()) as DirectorPlanScene;
  });
}

export async function reviewLessonQualityAi(input: {
  projectTitle: string;
  scenesSummary: Array<{ title: string; narrationText: string }>;
  language: AppLanguage;
}): Promise<{
  linguisticSuggestions: string[];
  pedagogicalAdvice: string[];
  factCheckFlags: Array<{ sceneIndex: number; claim: string; note: string }>;
}> {
  const ai = getAiClient('lesson');
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Audit this educational lesson script in ${langLabel} for grammar, spelling, clarity, and scientific/historical claims that the educator should verify.`,
        `Title: "${input.projectTitle}"`,
        `Scenes:\n${input.scenesSummary
          .map((s, i) => `Scene ${i + 1} (${s.title}): ${s.narrationText}`)
          .join('\n')}`,
        `IMPORTANT: Do not invent external citations. Only flag claims in the script that need human/curriculum verification or correction.`,
      ].join('\n'),
      config: {
        systemInstruction:
          'You are a careful educational editor and fact-checking assistant. Flag potential spelling/grammar errors and any factual statements requiring verification.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            linguisticSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            pedagogicalAdvice: { type: Type.ARRAY, items: { type: Type.STRING } },
            factCheckFlags: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneIndex: { type: Type.INTEGER },
                  claim: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['sceneIndex', 'claim', 'note'],
              },
            },
          },
          required: ['linguisticSuggestions', 'pedagogicalAdvice', 'factCheckFlags'],
        },
      },
    });

    return JSON.parse((response.text ?? '').trim());
  });
}

export async function generateSpeechVoiceover(input: {
  text: string;
  language: AppLanguage;
  voiceName?: string;
}): Promise<{ buffer: Buffer; mimeType: string; provider: string }> {
  const cleanText = input.text.trim();
  if (!cleanText) {
    throw new AiServiceError('EMPTY_TTS_TEXT', 'يرجى إدخال نص الشرح أولًا قبل توليد الصوت.', 400);
  }
  if (cleanText.length > 8000) {
    throw new AiServiceError('TTS_TEXT_TOO_LONG', 'النص طويل جدًا لمقطع صوتي واحد. قسّمه إلى مشاهد أقصر.', 400);
  }
  try {
    const r = await runTts({ text: cleanText, language: input.language, voice: input.voiceName });
    return { buffer: r.buffer, mimeType: r.mimeType, provider: r.provider };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export interface OcrExtractResponse {
  extractedText: string;
  equations: string[];
  tables: Array<{ headers: string[]; rows: string[][] }>;
  confidenceLevel: 'high' | 'medium' | 'low';
  uncertainSpans: Array<{ line: string; reason: string }>;
}

export async function extractOcrFromImage(input: {
  imageBase64: string;
  mimeType: string;
  language: AppLanguage;
}): Promise<OcrExtractResponse> {
  const ai = getAiClient('ocr');
  const cleanBase64 = input.imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    throw new AiServiceError('EMPTY_IMAGE', 'بيانات الصورة فارغة ولا يمكن إجراء OCR.', 400);
  }
  const safeMime =
    input.mimeType === 'image/jpeg' ||
    input.mimeType === 'image/webp' ||
    input.mimeType === 'image/png'
      ? input.mimeType
      : 'image/png';

  const langHint =
    input.language === 'ar'
      ? 'Arabic and English mixed educational workbook page'
      : 'Educational workbook page';

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: safeMime,
              },
            },
            {
              text: [
                `Perform careful OCR transcription on this ${langHint}.`,
                `1. Preserve exact wording, punctuation, numbering, headings, and paragraph structure in extractedText.`,
                `2. List mathematical/scientific formulas separately in equations.`,
                `3. Extract any printed tables cleanly into tables (headers + rows).`,
                `4. Flag any blurry, handwritten, cropped, or ambiguous words in uncertainSpans with reason; do NOT guess silently.`,
              ].join('\n'),
            },
          ],
        },
      ],
      config: {
        systemInstruction:
          'You are an accurate bilingual Arabic/English academic OCR transcription engine. Never invent missing text; mark unreadable parts in uncertainSpans.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: { type: Type.STRING },
            equations: { type: Type.ARRAY, items: { type: Type.STRING } },
            tables: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  rows: {
                    type: Type.ARRAY,
                    items: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
                required: ['headers', 'rows'],
              },
            },
            confidenceLevel: { type: Type.STRING },
            uncertainSpans: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  line: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['line', 'reason'],
              },
            },
          },
          required: ['extractedText', 'equations', 'tables', 'confidenceLevel', 'uncertainSpans'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '').trim()) as OcrExtractResponse;
    const conf =
      parsed.confidenceLevel === 'low' || parsed.confidenceLevel === 'medium'
        ? parsed.confidenceLevel
        : 'high';
    return {
      extractedText: parsed.extractedText ?? '',
      equations: Array.isArray(parsed.equations) ? parsed.equations : [],
      tables: Array.isArray(parsed.tables) ? parsed.tables : [],
      confidenceLevel: conf,
      uncertainSpans: Array.isArray(parsed.uncertainSpans) ? parsed.uncertainSpans : [],
    };
  });
}

export interface WorkbookTutorResponse {
  answer: string;
  sourceFacts: string[];
  additionalNotes: string[];
  citedPage: number;
  generatedQuestions?: Array<{
    type: 'mcq' | 'true_false' | 'short_answer';
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
  }>;
}

export async function runWorkbookStudyTutor(input: {
  action: 'explain' | 'summarize' | 'solve_steps' | 'generate_questions' | 'compare_attempt';
  pageNumber: number;
  sourceExcerpt: string;
  userAttempt?: string;
  language: AppLanguage;
}): Promise<WorkbookTutorResponse> {
  const ai = getAiClient('tutor');
  const excerpt = input.sourceExcerpt.trim().slice(0, 6000);
  if (!excerpt) {
    throw new AiServiceError(
      'EMPTY_PAGE_TEXT',
      'الصفحة المحددة لا تحتوي على نص لتحليله. قم باستخراج النص أو تحريره أولًا.',
      400
    );
  }
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';
  const taskMap = {
    explain: 'Explain the concepts on this page clearly with step-by-step clarity.',
    summarize: 'Produce a concise structured summary separating definitions, rules, and examples.',
    solve_steps: 'Solve or walk through the problems/exercises found on this page step by step.',
    generate_questions: 'Generate 3 practice questions grounded in this page (in generatedQuestions).',
    compare_attempt: `Compare the student's attempt strictly against this page and give constructive feedback. Student attempt: "${(input.userAttempt || '').slice(0, 1500)}"`,
  };

  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Respond in ${langLabel}.`,
        `Page Number: ${input.pageNumber}`,
        `Source Page Text:\n"""\n${excerpt}\n"""`,
        `Task: ${taskMap[input.action]}`,
        `CRITICAL RULE: Strictly separate facts directly stated on page ${input.pageNumber} (sourceFacts) from external explanatory clarifications or examples you add (additionalNotes). Always cite page ${input.pageNumber}.`,
      ].join('\n'),
      config: {
        systemInstruction:
          'You are a rigorous bilingual academic study tutor tied to an open textbook page. Ground answers in the page text and clearly separate source facts from extra explanations.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            sourceFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
            additionalNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            citedPage: { type: Type.INTEGER },
            generatedQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['type', 'question', 'options', 'correctAnswer', 'explanation'],
              },
            },
          },
          required: ['answer', 'sourceFacts', 'additionalNotes', 'citedPage'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '').trim()) as WorkbookTutorResponse;
    return {
      answer: parsed.answer ?? '',
      sourceFacts: Array.isArray(parsed.sourceFacts) ? parsed.sourceFacts : [],
      additionalNotes: Array.isArray(parsed.additionalNotes) ? parsed.additionalNotes : [],
      citedPage: Number(parsed.citedPage) || input.pageNumber,
      generatedQuestions: Array.isArray(parsed.generatedQuestions)
        ? parsed.generatedQuestions
        : undefined,
    };
  });
}

