import type {
  BuiltInAudioId,
  EnvironmentPresetId,
  ParticleType,
  Project,
  ProjectTemplate,
  QuizItem,
  ShapeKind,
} from '../types/studio';
import {
  createDefaultCamera,
  createDefaultChalkboard,
  createDefaultChart,
  createDefaultElement,
  createDefaultEnvironment,
  createDefaultMap,
  createDefaultProcessDiagram,
  createDefaultScene3D,
  createDefaultSimulation,
  generateId,
} from './studioLogic';
import {
  BUILT_IN_CHARACTER_TEMPLATES,
  instantiateCharacterFromTemplate,
} from './characterLibrary';

export interface BuiltInEnvironmentMeta {
  id: EnvironmentPresetId;
  nameAr: string;
  nameEn: string;
  baseColor: string;
}

export const BUILT_IN_ENVIRONMENTS: BuiltInEnvironmentMeta[] = [
  { id: 'solid', nameAr: 'لون سادة', nameEn: 'Solid Color', baseColor: '#0F172A' },
  { id: 'classroom', nameAr: 'فصل دراسي', nameEn: 'Classroom', baseColor: '#1E293B' },
  { id: 'science_lab', nameAr: 'مختبر علوم', nameEn: 'Science Lab', baseColor: '#0F172A' },
  { id: 'home', nameAr: 'غرفة منزلية', nameEn: 'Home Study', baseColor: '#312E81' },
  { id: 'park', nameAr: 'حديقة عامة', nameEn: 'Park', baseColor: '#065F46' },
  { id: 'forest', nameAr: 'غابة طبيعية', nameEn: 'Forest', baseColor: '#064E3B' },
  { id: 'street', nameAr: 'شارع ومدينة', nameEn: 'City Street', baseColor: '#1E293B' },
  { id: 'city', nameAr: 'أفق مدينة', nameEn: 'City Skyline', baseColor: '#0F172A' },
  { id: 'space', nameAr: 'الفضاء والكواكب', nameEn: 'Outer Space', baseColor: '#020617' },
  { id: 'ocean', nameAr: 'أعماق المحيط', nameEn: 'Deep Ocean', baseColor: '#0C4A6E' },
  { id: 'hospital', nameAr: 'عيادة / مستشفى', nameEn: 'Clinic / Hospital', baseColor: '#F1F5F9' },
];

export const BUILT_IN_PARTICLES: Array<{ id: ParticleType; ar: string; en: string }> = [
  { id: 'none', ar: 'بدون مؤثرات', en: 'None' },
  { id: 'rain', ar: 'مطر', en: 'Rain' },
  { id: 'snow', ar: 'ثلج متساقط', en: 'Snow' },
  { id: 'stars', ar: 'نجوم متلألئة', en: 'Twinkling Stars' },
  { id: 'sparks', ar: 'شرارات طاقة', en: 'Energy Sparks' },
  { id: 'smoke', ar: 'سحب وبخار', en: 'Soft Steam / Smoke' },
  { id: 'bubbles', ar: 'فقاعات ماء', en: 'Water Bubbles' },
  { id: 'fireflies', ar: 'يراع مضيء', en: 'Fireflies' },
];

export interface BuiltInAudioMeta {
  id: BuiltInAudioId;
  kind: 'music' | 'sfx';
  nameAr: string;
  nameEn: string;
  durationSec: number;
  attribution: string;
}

export const BUILT_IN_AUDIO_CATALOG: BuiltInAudioMeta[] = [
  {
    id: 'pad_calm',
    kind: 'music',
    nameAr: 'خلفية هادئة للشرح',
    nameEn: 'Calm Study Ambient Pad',
    durationSec: 10,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'pad_science',
    kind: 'music',
    nameAr: 'موسيقى علمية مستكشفة',
    nameEn: 'Science Discovery Pulse',
    durationSec: 10,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'upbeat_kids',
    kind: 'music',
    nameAr: 'إيقاع كرتوني مرح للأطفال',
    nameEn: 'Playful Cartoon Marimba Loop',
    durationSec: 8,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'sfx_chime',
    kind: 'sfx',
    nameAr: 'نغمة تنبيه معلومة مهمة',
    nameEn: 'Key Point Chime',
    durationSec: 1.4,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'sfx_success',
    kind: 'sfx',
    nameAr: 'نغمة إجابة صحيحة',
    nameEn: 'Quiz Correct Fanfare',
    durationSec: 1.6,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'sfx_pop',
    kind: 'sfx',
    nameAr: 'ظهور عنصر (Pop)',
    nameEn: 'Element Pop',
    durationSec: 0.5,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'sfx_chalk',
    kind: 'sfx',
    nameAr: 'كتابة على السبورة',
    nameEn: 'Chalkboard Stroke',
    durationSec: 0.9,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
  {
    id: 'sfx_whoosh',
    kind: 'sfx',
    nameAr: 'انتقال سريع (Whoosh)',
    nameEn: 'Transition Whoosh',
    durationSec: 0.8,
    attribution: 'EduMotion Built-In Procedural Audio (CC0)',
  },
];

export const BUILT_IN_VECTOR_ITEMS: Array<{
  id: string;
  labelAr: string;
  labelEn: string;
  shapeKind: ShapeKind;
  defaultText: string;
  bgColor: string;
  textColor: string;
}> = [
  {
    id: 'vec_speech',
    labelAr: 'فقاعة حوار',
    labelEn: 'Speech Bubble',
    shapeKind: 'speech_bubble',
    defaultText: 'مرحبًا بكم في الدرس!',
    bgColor: '#FFFFFF',
    textColor: '#0F172A',
  },
  {
    id: 'vec_thought',
    labelAr: 'فقاعة تفكير',
    labelEn: 'Thought Bubble',
    shapeKind: 'thought_bubble',
    defaultText: 'ماذا يحدث لو...؟',
    bgColor: '#E0F2FE',
    textColor: '#0C4A6E',
  },
  {
    id: 'vec_arrow',
    labelAr: 'سهم توضيحي',
    labelEn: 'Pointer Arrow',
    shapeKind: 'arrow',
    defaultText: 'النتيجة',
    bgColor: '#F59E0B',
    textColor: '#0F172A',
  },
  {
    id: 'vec_callout',
    labelAr: 'بطاقة قاعدة ذهبية',
    labelEn: 'Concept Callout',
    shapeKind: 'callout',
    defaultText: 'قانون حفظ الطاقة',
    bgColor: '#1E40AF',
    textColor: '#FFFFFF',
  },
  {
    id: 'vec_star',
    labelAr: 'شارة تميّز / نجمة',
    labelEn: 'Star Badge',
    shapeKind: 'star',
    defaultText: 'أحسنت!',
    bgColor: '#EAB308',
    textColor: '#0F172A',
  },
];

export const EDUCATIONAL_FONT_OPTIONS = [
  { id: 'Cairo', label: 'Cairo (عربي عصري)' },
  { id: 'Segoe UI', label: 'Segoe UI (قياسي)' },
  { id: 'IBM Plex Mono', label: 'IBM Plex Mono (معادلات ورموز)' },
  { id: 'Georgia', label: 'Georgia (عناوين كلاسيكية)' },
];

export const BUILT_IN_PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl_math_chalkboard',
    nameAr: 'درس رياضيات بالسبورة التفاعلية',
    nameEn: 'Interactive Math Chalkboard Lesson',
    subjectAr: 'الرياضيات',
    subjectEn: 'Mathematics',
    aspectRatio: '16:9',
    descriptionAr: 'معلم يشرح المعادلة خطوة بخطوة على السبورة مع فقاعات حوار.',
    descriptionEn: 'Cartoon teacher explaining equations step-by-step on an animated chalkboard.',
    isBuiltIn: true,
    project: {
      title: 'حل المعادلات الخطية بسهولة',
      description: 'شرح بصري متدرج لحل المعادلات من الدرجة الأولى.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'الرياضيات',
      gradeLevel: 'الأول الإعدادي',
      learningObjectives: ['فهم طرفي المعادلة', 'إيجاد قيمة المجهول س خطوة بخطوة'],
      scenes: [
        {
          id: generateId('scn'),
          title: 'مقدمة: ما هي المعادلة؟',
          narrationText: 'أهلًا بكم! المعادلة تشبه كفتي الميزان؛ ما نضيفه أو نطرحه في طرف نفعله في الطرف الآخر.',
          durationSec: 9,
          backgroundColor: '#1E293B',
          notes: 'الأستاذ كريم يشير إلى السبورة.',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'classroom' },
          camera: createDefaultCamera(),
          particles: { type: 'none', intensity: 0.3 },
          characters: [
            instantiateCharacterFromTemplate(BUILT_IN_CHARACTER_TEMPLATES[0], {
              x: 24,
              y: 86,
              action: 'point',
            }),
          ],
          chalkboards: [
            createDefaultChalkboard(9, {
              x: 63,
              y: 48,
              width: 54,
              height: 50,
              title: 'معادلة الدرجة الأولى',
              equations: [
                { id: generateId('eq'), text: '2x + 4 = 10', color: '#FEF08A', fontSize: 30, revealSec: 0.6 },
                { id: generateId('eq'), text: '2x = 10 - 4  →  2x = 6', color: '#93C5FD', fontSize: 26, revealSec: 3.0 },
                { id: generateId('eq'), text: 'x = 3  ✓', color: '#86EFAC', fontSize: 30, revealSec: 5.5 },
              ],
            }),
          ],
          elements: [],
          scene3d: createDefaultScene3D('geometric_prism'),
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_science_lab',
    nameAr: 'تجربة علوم ومجسم 3D',
    nameEn: 'Science Lab + 3D Molecule',
    subjectAr: 'العلوم',
    subjectEn: 'Science',
    aspectRatio: '16:9',
    descriptionAr: 'د. نورة تشرح تركيب المادة في المختبر مع نموذج ذرة ثلاثي الأبعاد.',
    descriptionEn: 'Scientist exploring molecular structure inside a virtual lab with 3D models.',
    isBuiltIn: true,
    project: {
      title: 'استكشاف تركيب الذرة والماء',
      description: 'رحلة كرتونية داخل المختبر لفهم الذرات والجزيئات.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'العلوم',
      gradeLevel: 'الخامس الابتدائي',
      scenes: [
        {
          id: generateId('scn'),
          title: 'داخل مختبر العلوم',
          narrationText: 'تتكون كل مادة من جسيمات متناهية الصغر تسمى الذرات، وتتحد لتكوين الجزيئات.',
          durationSec: 9,
          backgroundColor: '#0F172A',
          notes: '',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'science_lab' },
          camera: createDefaultCamera(),
          particles: { type: 'sparks', intensity: 0.45 },
          characters: [
            instantiateCharacterFromTemplate(BUILT_IN_CHARACTER_TEMPLATES[4], {
              x: 22,
              y: 72,
              action: 'explain',
            }),
          ],
          chalkboards: [],
          elements: [
            createDefaultElement('shape', 9, {
              shapeKind: 'callout',
              text: 'H₂O = ذرتا هيدروجين + ذرة أكسجين',
              x: 68,
              y: 82,
              width: 48,
              height: 12,
              backgroundColor: '#0284C7',
            }),
          ],
          scene3d: {
            ...createDefaultScene3D('water_molecule'),
            enabled: true,
            offsetX: 1.2,
            offsetY: 0.2,
          },
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_shorts_9_16',
    nameAr: 'فيديو عمودي سريع (9:16 Reels / Shorts)',
    nameEn: 'Vertical Short (9:16 Reels / Shorts)',
    subjectAr: 'معلومات سريعة',
    subjectEn: 'Micro-Learning',
    aspectRatio: '9:16',
    descriptionAr: 'قالب عمودي جاهز ليوتيوب شورتس وتيك توك مع شخصية البومة الحكيمة.',
    descriptionEn: 'Vertical 9:16 micro-lesson ready for YouTube Shorts, Reels, and TikTok.',
    isBuiltIn: true,
    project: {
      title: 'معلومة فضائية في 15 ثانية',
      description: 'فيديو عمودي قصير لوسائل التواصل الاجتماعي.',
      language: 'ar',
      aspectRatio: '9:16',
      subject: 'الفلك والفضاء',
      gradeLevel: 'عام',
      scenes: [
        {
          id: generateId('scn'),
          title: 'لماذا السماء زرقاء؟',
          narrationText: 'يتشتت الضوء الأزرق من أشعة الشمس عبر جزيئات الغلاف الجوي أكثر من الألوان الأخرى!',
          durationSec: 8,
          backgroundColor: '#020617',
          notes: '',
          audio: null,
          transition: 'zoom',
          transitionDurationSec: 0.4,
          environment: { ...createDefaultEnvironment(), preset: 'space' },
          camera: createDefaultCamera(),
          particles: { type: 'stars', intensity: 0.7 },
          characters: [
            instantiateCharacterFromTemplate(BUILT_IN_CHARACTER_TEMPLATES[8], {
              x: 50,
              y: 74,
              action: 'wave',
              scale: 1.15,
            }),
          ],
          chalkboards: [],
          elements: [],
          scene3d: { ...createDefaultScene3D('solar_system'), enabled: true, scale: 0.85, offsetY: 0.5 },
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_language_story',
    nameAr: 'قصة لغوية وحوار بين شخصيتين',
    nameEn: 'Language Dialogue & Story',
    subjectAr: 'اللغة العربية والإنجليزية',
    subjectEn: 'Languages',
    aspectRatio: '16:9',
    descriptionAr: 'حوار كرتوني تفاعلي بين طالب ومعلمة في الحديقة مع فقاعات كلام.',
    descriptionEn: 'Two cartoon characters conversing in a scenic park with speech bubbles.',
    isBuiltIn: true,
    project: {
      title: 'آداب الحوار والاستماع',
      description: 'مشهد حواري لتعليم مهارات التواصل واللغة.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'اللغة العربية',
      gradeLevel: 'الثالث الابتدائي',
      scenes: [
        {
          id: generateId('scn'),
          title: 'حوار في الحديقة',
          narrationText: 'نستمع للآخرين باهتمام، وننتظر دورنا في الحديث بأسلوب مهذب ولطيف.',
          durationSec: 9,
          backgroundColor: '#065F46',
          notes: '',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'park' },
          camera: createDefaultCamera(),
          particles: { type: 'fireflies', intensity: 0.4 },
          characters: [
            instantiateCharacterFromTemplate(BUILT_IN_CHARACTER_TEMPLATES[1], {
              x: 24,
              y: 72,
              action: 'explain',
            }),
            instantiateCharacterFromTemplate(BUILT_IN_CHARACTER_TEMPLATES[2], {
              x: 74,
              y: 74,
              flipX: true,
              action: 'wave',
            }),
          ],
          chalkboards: [],
          elements: [
            createDefaultElement('shape', 9, {
              shapeKind: 'speech_bubble',
              text: 'كيف نصبح مستمعين جيدين؟',
              x: 42,
              y: 36,
              width: 34,
              height: 16,
              backgroundColor: '#FFFFFF',
              color: '#0F172A',
            }),
          ],
          scene3d: createDefaultScene3D('atom'),
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_physics_ohms_lab',
    nameAr: 'مختبر الفيزياء: محاكاة قانون أوم والدائرة',
    nameEn: 'Physics Lab: Ohm’s Law Circuit Simulation',
    subjectAr: 'الفيزياء والعلوم',
    subjectEn: 'Physics & Science',
    aspectRatio: '16:9',
    descriptionAr: 'محاكاة عملية لتدفق الإلكترونات والعلاقة بين الجهد والتيار والمقاومة دون تشتيت.',
    descriptionEn: 'Interactive Ohm’s law electrical circuit simulation showing live current and formula.',
    isBuiltIn: true,
    project: {
      title: 'فهم قانون أوم والدوائر الكهربائية',
      description: 'شرح تفاعلي للعلاقة الطردية بين الجهد والتيار والعكسية مع المقاومة.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'الفيزياء',
      gradeLevel: 'الثالث الإعدادي / الثانوي',
      learningObjectives: ['حساب شدة التيار باستخدام I = V / R', 'تفسير تأثير المقاومة على سطوع المصباح'],
      quizzes: [
        {
          id: generateId('qz'),
          type: 'mcq',
          question: 'إذا كان الجهد 12 فولت والمقاومة 4 أوم، فما شدة التيار الكهربائي؟',
          options: ['2 أمبير', '3 أمبير', '48 أمبير', '8 أمبير'],
          correctAnswer: '3 أمبير',
          explanation: 'بقسمة الجهد على المقاومة: 12 ÷ 4 = 3 أمبير.',
          stepByStepSolution: ['نحدد المعطيات: V = 12V و R = 4Ω', 'نطبق القانون: I = V / R', 'إذن I = 12 / 4 = 3 A'],
        },
      ],
      scenes: [
        {
          id: generateId('scn'),
          title: 'تجربة الدائرة الكهربائية المباشرة',
          narrationText: 'عند زيادة الجهد الكهربائي أو تقليل المقاومة، يزداد تدفق الإلكترونات ويرتفع سطوع المصباح وفق العلاقة I = V / R.',
          durationSec: 10,
          backgroundColor: '#0F172A',
          notes: 'يمكن تعديل الجهد والمقاومة من أدوات المحاكاة.',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'science_lab' },
          camera: createDefaultCamera(),
          particles: { type: 'none', intensity: 0.2 },
          characters: [],
          chalkboards: [],
          simulations: [
            createDefaultSimulation(10, {
              x: 50,
              y: 54,
              width: 72,
              height: 62,
              simType: 'electric_circuit',
              title: 'الدائرة الكهربائية وقانون أوم',
              paramALabel: 'الجهد (V)',
              paramAValue: 12,
              paramBLabel: 'المقاومة (Ω)',
              paramBValue: 4,
              showFormulas: true,
            }),
          ],
          elements: [],
          scene3d: createDefaultScene3D('atom'),
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_geography_arab_map',
    nameAr: 'الجغرافيا والتاريخ: خريطة الوطن العربي التفاعلية',
    nameEn: 'Geography & History: Interactive Regional Map',
    subjectAr: 'الجغرافيا والتاريخ',
    subjectEn: 'Geography & History',
    aspectRatio: '16:9',
    descriptionAr: 'خريطة مسارات وموانئ وطرق تجارية متحركة للشرح الجغرافي والتاريخي.',
    descriptionEn: 'Interactive vector map with sequenced route arcs and historical city pins.',
    isBuiltIn: true,
    project: {
      title: 'طرق التجارة التاريخية في العالم العربي',
      description: 'استعراض جغرافي متدرج لأهم المراكز الحضارية والمسارات البحرية والبرية.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'الجغرافيا والتاريخ',
      gradeLevel: 'الثاني الإعدادي',
      learningObjectives: ['تحديد المواقع الاستراتيجية على الخريطة', 'ربط طرق التجارة التاريخية بالمدن الكبرى'],
      scenes: [
        {
          id: generateId('scn'),
          title: 'مسارات التجارة بين المشرق والمغرب',
          narrationText: 'تظهر الخريطة الترابط الجغرافي الفريد بين قلب الجزيرة العربية ووادي النيل والمغرب العربي.',
          durationSec: 10,
          backgroundColor: '#0F172A',
          notes: '',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'solid' },
          camera: createDefaultCamera(),
          particles: { type: 'none', intensity: 0.2 },
          characters: [],
          maps: [
            createDefaultMap(10, {
              x: 50,
              y: 54,
              width: 74,
              height: 64,
              region: 'arab_world',
              title: 'خريطة الوطن العربي ومسارات التجارة',
            }),
          ],
          elements: [],
          scene3d: createDefaultScene3D('terrain_grid'),
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_programming_code',
    nameAr: 'البرمجة والتكنولوجيا: تتبع الكود خطوة بخطوة',
    nameEn: 'Programming & Tech: Code Walkthrough',
    subjectAr: 'البرمجة وعلوم الحاسب',
    subjectEn: 'Computer Science',
    aspectRatio: '16:9',
    descriptionAr: 'شرح الشيفرة البرمجية سطرًا بسطر مع تمييز السطر النشط وتوضيح المخرجات.',
    descriptionEn: 'Animated IDE-style Python walkthrough highlighting each line with explanation.',
    isBuiltIn: true,
    project: {
      title: 'مقدمة إلى الحلقات التكرارية في Python',
      description: 'تعلم كيف تتكرر التعليمات لحساب المتوسط الحسابي لدرجات الطلاب.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'البرمجة والتكنولوجيا',
      gradeLevel: 'التدريب التقني / الثانوي',
      learningObjectives: ['كتابة حلقة for بلغة بايثون', 'تتبع قيمة المتغير التراكمي خطوة بخطوة'],
      scenes: [
        {
          id: generateId('scn'),
          title: 'تتبع حلقة التكرار لحساب المتوسط',
          narrationText: 'في كل دورة من الحلقة يضيف البرنامج الدرجة التالية إلى المجموع، ثم يقسم الناتج على عدد المواد.',
          durationSec: 10,
          backgroundColor: '#0F172A',
          notes: '',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'solid' },
          camera: createDefaultCamera(),
          particles: { type: 'none', intensity: 0.2 },
          characters: [],
          processSteps: [
            createDefaultProcessDiagram(10, {
              x: 50,
              y: 54,
              width: 74,
              height: 62,
              style: 'code_walkthrough',
              codeLanguage: 'python',
              title: 'برنامج حساب معدل الدرجات (Python)',
            }),
          ],
          elements: [],
          scene3d: createDefaultScene3D('geometric_prism'),
          subtitles: [],
        },
      ],
    },
  },
  {
    id: 'tpl_accounting_chart',
    nameAr: 'المحاسبة والاقتصاد: الرسوم البيانية والميزانية',
    nameEn: 'Accounting & Economics: Growth Chart',
    subjectAr: 'المحاسبة والاقتصاد والإدارة',
    subjectEn: 'Economics & Accounting',
    aspectRatio: '16:9',
    descriptionAr: 'تحليل الإيرادات والتكاليف والميزانية العمومية عبر أعمدة ومقارنات متحركة.',
    descriptionEn: 'Animated bar chart comparing quarterly revenue and cost for finance courses.',
    isBuiltIn: true,
    project: {
      title: 'تحليل الإيرادات والتكاليف التشغيلية',
      description: 'درس تدريبي في أساسيات قراءة القوائم المالية ومؤشرات الربحية.',
      language: 'ar',
      aspectRatio: '16:9',
      subject: 'المحاسبة والاقتصاد',
      gradeLevel: 'جامعي / تدريب مهني',
      learningObjectives: ['التمييز بين الإيراد الإجمالي والتكلفة التشغيلية', 'قراءة اتجاه النمو الربعي'],
      scenes: [
        {
          id: generateId('scn'),
          title: 'مقارنة الأداء المالي الفصلي',
          narrationText: 'نلاحظ تصاعد الإيرادات من الربع الأول حتى الربع الرابع مع استقرار نسبي في التكاليف التشغيلية.',
          durationSec: 9,
          backgroundColor: '#0F172A',
          notes: '',
          audio: null,
          transition: 'fade',
          transitionDurationSec: 0.5,
          environment: { ...createDefaultEnvironment(), preset: 'solid' },
          camera: createDefaultCamera(),
          particles: { type: 'none', intensity: 0.2 },
          characters: [],
          charts: [
            createDefaultChart(9, {
              x: 50,
              y: 54,
              width: 72,
              height: 60,
              chartType: 'bar',
              title: 'مؤشر الإيرادات مقابل التكاليف (ألف دولار)',
              unit: 'K$',
            }),
          ],
          elements: [],
          scene3d: createDefaultScene3D('geometric_prism'),
          subtitles: [],
        },
      ],
    },
  },
];

export function instantiateProjectFromTemplate(template: ProjectTemplate): Omit<Project, 'id' | 'createdAt' | 'updatedAt'> {
  return JSON.parse(JSON.stringify(template.project));
}

export function generateInteractiveQuizHtml(
  projectTitle: string,
  quizzes: QuizItem[],
  lang: 'ar' | 'en'
): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const safeJson = JSON.stringify(quizzes).replace(/</g, '\\u003c');
  const titleSafe = projectTitle.replace(/</g, '&lt;');

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${titleSafe} - ${lang === 'ar' ? 'اختبار تفاعلي' : 'Interactive Quiz'}</title>
  <style>
    body { font-family: Cairo, Segoe UI, sans-serif; background:#f8fafc; color:#0f172a; margin:0; padding:24px; }
    .card { max-width:720px; margin:0 auto; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:24px; }
    h1 { margin-top:0; font-size:22px; }
    .q { margin:20px 0; padding:16px; border:1px solid #e2e8f0; border-radius:12px; }
    .opt { display:block; width:100%; text-align:start; margin:8px 0; padding:10px 14px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; cursor:pointer; font-size:15px; }
    .opt:hover { background:#eff6ff; border-color:#2563eb; }
    .opt.ok { background:#dcfce7; border-color:#16a34a; color:#14532d; font-weight:700; }
    .opt.bad { background:#fee2e2; border-color:#dc2626; color:#7f1d1d; }
    .exp { margin-top:8px; font-size:13px; color:#334155; display:none; }
    .score { font-size:18px; font-weight:700; color:#1d4ed8; margin-top:16px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${titleSafe}</h1>
    <div id="quiz-root"></div>
    <div id="score" class="score"></div>
  </div>
  <script>
    const items = ${safeJson};
    let correct = 0; let answered = 0;
    const root = document.getElementById('quiz-root');
    const scoreEl = document.getElementById('score');
    items.forEach((item, idx) => {
      const box = document.createElement('div'); box.className = 'q';
      const h = document.createElement('div'); h.style.fontWeight = '700'; h.textContent = (idx+1) + '. ' + item.question;
      box.appendChild(h);
      const exp = document.createElement('div'); exp.className = 'exp'; exp.textContent = item.explanation || '';
      const opts = item.options && item.options.length ? item.options : (item.type === 'true_false' ? ['${lang === 'ar' ? 'صح' : 'True'}', '${lang === 'ar' ? 'خطأ' : 'False'}'] : []);
      if (opts.length) {
        opts.forEach((o) => {
          const btn = document.createElement('button'); btn.className = 'opt'; btn.textContent = o;
          btn.onclick = () => {
            if (box.dataset.done) return; box.dataset.done = '1'; answered++;
            if (o.trim() === (item.correctAnswer || '').trim()) { btn.classList.add('ok'); correct++; }
            else { btn.classList.add('bad'); }
            exp.style.display = 'block';
            scoreEl.textContent = '${lang === 'ar' ? 'النتيجة:' : 'Score:'} ' + correct + ' / ' + items.length;
          };
          box.appendChild(btn);
        });
      } else {
        const inp = document.createElement('input'); inp.placeholder = '${lang === 'ar' ? 'اكتب إجابتك ثم اضغط تحقق' : 'Type answer'}';
        inp.style.padding = '8px'; inp.style.marginTop = '8px'; inp.style.width = '70%';
        const chk = document.createElement('button'); chk.textContent = '${lang === 'ar' ? 'تحقق' : 'Check'}'; chk.className = 'opt'; chk.style.width = 'auto';
        chk.onclick = () => {
          if (box.dataset.done) return; box.dataset.done = '1';
          if (inp.value.trim().toLowerCase() === (item.correctAnswer || '').trim().toLowerCase()) { correct++; chk.classList.add('ok'); }
          else { chk.classList.add('bad'); }
          exp.style.display = 'block';
          scoreEl.textContent = '${lang === 'ar' ? 'النتيجة:' : 'Score:'} ' + correct + ' / ' + items.length;
        };
        box.appendChild(inp); box.appendChild(chk);
      }
      if (item.stepByStepSolution && item.stepByStepSolution.length) {
        let sIdx = 0;
        const hBtn = document.createElement('button'); hBtn.className = 'opt'; hBtn.style.width = 'auto'; hBtn.style.background = '#fef3c7';
        hBtn.textContent = '${lang === 'ar' ? 'إظهار خطوة حل مساعدة' : 'Reveal Solution Step'}';
        const hBox = document.createElement('div'); hBox.className = 'exp';
        hBtn.onclick = () => {
          if (sIdx < item.stepByStepSolution.length) {
            const p = document.createElement('div');
            p.textContent = '• ' + item.stepByStepSolution[sIdx++];
            hBox.appendChild(p); hBox.style.display = 'block';
          }
        };
        box.appendChild(hBtn); box.appendChild(hBox);
      }
      box.appendChild(exp); root.appendChild(box);
    });
  </script>
</body>
</html>`;
}
