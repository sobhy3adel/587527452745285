import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Compass,
  FileText,
  LayoutTemplate,
  LifeBuoy,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { SubscriberPermissions } from '../types/admin';
import {
  EditionMode,
  GRADE_CONFIGS,
  SceneId,
  UiLang,
  UserSession,
  isPrepGrade,
} from '../types/exam';
import { soundFx } from '../utils/soundFx';
import { SmartHelperDemo } from './SmartHelperDemo';

export interface SmartHelperProps {
  lang: UiLang;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uiMode: 'modern' | 'classic';
  onToggleUiMode?: () => void;
  screenContext: 'login' | 'grade' | 'workspace';
  user?: UserSession | null;
  activeScene?: SceneId;
  canNavigateTo?: Record<SceneId, boolean>;
  onNavigate?: (scene: SceneId) => void;
  selectedUnitsCount?: number;
  selectedConceptsCount?: number;
  selectedLessonsCount?: number;
  totalAvailableCount?: number;
  totalSelectedCount?: number;
  generatedCount?: number;
  editionMode?: EditionMode;
  modelsCount?: number;
  maxQuestions?: number | null;
  permissions?: SubscriberPermissions;
  onOpenPlans?: () => void;
  showFloatingTrigger?: boolean;
}

type HelpCategory = 'all' | 'workflow' | 'export' | 'account';

interface HelpArticle {
  id: string;
  category: Exclude<HelpCategory, 'all'>;
  titleAr: string;
  titleEn: string;
  keywords: string[];
  hintsAr: string[];
  hintsEn: string[];
  action?: {
    labelAr: string;
    labelEn: string;
    type: 'scene' | 'ui_mode' | 'plans';
    targetScene?: SceneId;
  };
}

const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'fast-exam',
    category: 'workflow',
    titleAr: 'إعداد امتحان كامل بسرعة',
    titleEn: 'Build an exam in 3 quick steps',
    keywords: ['سريع', 'امتحان', 'خطوات', 'ابدأ', 'quick', 'start', 'exam'],
    hintsAr: [
      'اختر الوحدات ثم الدروس، واضغط التالي.',
      'اختر قالباً جاهزاً ثم اضغط «إنشاء الامتحان».',
    ],
    hintsEn: [
      'Pick Units & Lessons, then press Next.',
      'Choose a Quick Preset and click Generate.',
    ],
    action: { labelAr: 'الانتقال للوحدات', labelEn: 'Go to Units', type: 'scene', targetScene: 'units' },
  },
  {
    id: 'exam-vs-revision',
    category: 'workflow',
    titleAr: 'الفرق بين الامتحان وشيت المراجعة',
    titleEn: 'Exam Mode vs. Revision Sheet',
    keywords: ['مراجعة', 'شيت', 'امتحان', 'وضع', 'revision', 'sheet', 'exam'],
    hintsAr: [
      '«امتحان»: يظهر ترويسة بيانات الطالب.',
      '«مراجعة»: يطبق حد أسئلة المراجعة ويغير العنوان تلقائياً.',
    ],
    hintsEn: [
      'Exam Mode includes the student info header.',
      'Revision Mode updates title & revision limit.',
    ],
    action: { labelAr: 'افتح الإعدادات', labelEn: 'Open Configure', type: 'scene', targetScene: 'counts' },
  },
  {
    id: 'multi-models',
    category: 'workflow',
    titleAr: 'إنشاء عدة نماذج (A / B / C)',
    titleEn: 'Generate multiple shuffled models',
    keywords: ['نموذج', 'نماذج', 'ترتيب', 'model', 'shuffle', 'a', 'b', 'c'],
    hintsAr: [
      'اختر عدد النماذج من خطوة الأعداد.',
      'يتغير الترتيب وتُجهز إجابة مستقلة لكل نموذج.',
    ],
    hintsEn: [
      'Pick 1–4 models in Step 4 Configure.',
      'Each model gets a shuffled order & matching key.',
    ],
    action: { labelAr: 'ضبط النماذج', labelEn: 'Set Models', type: 'scene', targetScene: 'counts' },
  },
  {
    id: 'no-questions-stuck',
    category: 'workflow',
    titleAr: 'زر «إنشاء الامتحان» مغلق أو صفر',
    titleEn: 'Generate button is locked or 0 questions',
    keywords: ['فاضي', 'صفر', 'مش شغال', 'مقفول', 'disabled', 'empty', 'zero'],
    hintsAr: [
      'تأكد من تحديد درس واحد على الأقل.',
      'ارفع عداد الأسئلة أو استخدم قالباً سريعاً.',
    ],
    hintsEn: [
      'Select at least 1 Lesson first.',
      'Increase any question count or tap a Preset.',
    ],
    action: { labelAr: 'راجع الدروس', labelEn: 'Check Lessons', type: 'scene', targetScene: 'lessons' },
  },
  {
    id: 'pdf-word-pptx',
    category: 'export',
    titleAr: 'التصدير إلى PDF أو Word أو PowerPoint',
    titleEn: 'Export PDF, Word (DOCX) & PowerPoint',
    keywords: ['pdf', 'word', 'docx', 'pptx', 'powerpoint', 'تحميل', 'تصدير', 'طباعة'],
    hintsAr: [
      'عاين صفحات A4 واختر عموداً أو عمودين.',
      'حمّل النسخة المطلوبة من أزرار التصدير بالأسفل.',
    ],
    hintsEn: [
      'Preview A4 pagination and choose 1 or 2 columns.',
      'Download PDF, Word DOCX, or PPTX slides below.',
    ],
    action: { labelAr: 'اذهب للتصدير', labelEn: 'Go to Export', type: 'scene', targetScene: 'preview' },
  },
  {
    id: 'branding-watermark',
    category: 'export',
    titleAr: 'إضافة اللوجو واسم المدرس والعلامة المائية',
    titleEn: 'Add Logo, Teacher Name & Watermark',
    keywords: ['لوجو', 'شعار', 'علامة مائية', 'اسم المدرس', 'مدرسة', 'logo', 'watermark', 'header'],
    hintsAr: [
      'عدّل الاسم واللوجو من إعدادات الهيدر في المعاينة.',
      'البيانات والعلامة المائية تُحفظ تلقائياً في جهازك.',
    ],
    hintsEn: [
      'Set Logo & Teacher Name in Preview Header settings.',
      'Branding & Watermark auto-save on your device.',
    ],
    action: { labelAr: 'تعديل في المعاينة', labelEn: 'Open Preview', type: 'scene', targetScene: 'preview' },
  },
  {
    id: 'manual-choose-edit',
    category: 'export',
    titleAr: 'تعديل الإجابة أو اختيار الأسئلة يدوياً',
    titleEn: 'Edit answers or pick questions manually',
    keywords: ['تعديل', 'يدوي', 'اختيار يدوي', 'اجابة', 'manual', 'edit', 'swap'],
    hintsAr: [
      'اضغط «تعديل» أسفل أي سؤال لتغيير إجابته.',
      'استخدم «اختيار يدوي» لاستبدال أي سؤال من نفس الدروس.',
    ],
    hintsEn: [
      'Click Edit under any item to update its answer.',
      'Use Manual Choose to hand-pick questions.',
    ],
    action: { labelAr: 'افتح المعاينة', labelEn: 'Open Preview', type: 'scene', targetScene: 'preview' },
  },
  {
    id: 'custom-questions',
    category: 'workflow',
    titleAr: 'إضافة أسئلتك الخاصة (أسئلتي)',
    titleEn: 'Add & include your Custom Questions',
    keywords: ['سؤال جديد', 'اسئلتي', 'اضافة', 'تحتها خط', 'custom', 'my qs', 'underline'],
    hintsAr: [
      'لأسئلة Correct ضع الكلمة الخطأ بين <u>...</u>.',
      'فعّل «دمج أسئلتي» في خطوة الأعداد.',
    ],
    hintsEn: [
      'Wrap wrong words inside <u>...</u> for Correct.',
      'Toggle Include Custom Questions in Step 4.',
    ],
    action: { labelAr: 'افتح أسئلتي', labelEn: 'Open My Qs', type: 'scene', targetScene: 'custom' },
  },
  {
    id: 'ui-switch-classic',
    category: 'workflow',
    titleAr: 'التبديل بين الواجهة الحديثة والكلاسيكية',
    titleEn: 'Switch between Modern & Classic UI',
    keywords: ['كلاسيك', 'قديم', 'حديثة', 'واجهة', 'classic', 'modern', 'ui'],
    hintsAr: [
      'تستطيع التحويل في أي لحظة من الزر بالأعلى بدون فقد بياناتك.',
    ],
    hintsEn: [
      'Switch anytime from the top bar without losing selections.',
    ],
    action: { labelAr: 'تبديل الواجهة الآن', labelEn: 'Switch UI Now', type: 'ui_mode' },
  },
  {
    id: 'grade-switch',
    category: 'account',
    titleAr: 'تغيير المرحلة الدراسية',
    titleEn: 'Switch active grade level',
    keywords: ['مرحلة', 'صف', 'رابعة', 'خامسة', 'اعدادي', 'grade', 'prep'],
    hintsAr: [
      'اختر المرحلة من القائمة بالأعلى إذا كان اشتراكك يشمل أكثر من صف.',
    ],
    hintsEn: [
      'Pick any subscribed grade from the top bar dropdown.',
    ],
  },
  {
    id: 'plans-limits',
    category: 'account',
    titleAr: 'الباقات وصلاحيات التصدير',
    titleEn: 'Subscription Plans & Limits',
    keywords: ['باقة', 'باقات', 'حد', 'ايكو', 'الترا', 'plan', 'eco', 'basic', 'plus', 'ultra'],
    hintsAr: [
      'باقة Eco تصدّر PDF الامتحان فقط.',
      'الباقات الأعلى تفتح نموذج الإجابة وWord وPPTX وتعدد النماذج.',
    ],
    hintsEn: [
      'Eco exports Exam PDF only.',
      'Higher plans unlock Answer Key, DOCX, PPTX & multi-models.',
    ],
    action: { labelAr: 'مقارنة الباقات', labelEn: 'Compare Plans', type: 'plans' },
  },
  {
    id: 'device-lock-trouble',
    category: 'account',
    titleAr: 'مشكلة حد الأجهزة أو تسجيل الدخول',
    titleEn: 'Device limit reached help',
    keywords: ['جهاز', 'اجهزة', 'دخول', 'مفتاح', 'device', 'limit', 'login'],
    hintsAr: [
      'اضغط «تسجيل خروج» من الجهاز القديم أولاً لفتح مقعد للجهاز الجديد.',
    ],
    hintsEn: [
      'Sign out from the previous device first to free a slot.',
    ],
  },
];

const COMPACT_STEPS: { id: SceneId; shortAr: string; shortEn: string }[] = [
  { id: 'units', shortAr: 'الوحدات', shortEn: 'Units' },
  { id: 'concepts', shortAr: 'المفاهيم', shortEn: 'Chapters' },
  { id: 'lessons', shortAr: 'الدروس', shortEn: 'Lessons' },
  { id: 'counts', shortAr: 'الأعداد', shortEn: 'Counts' },
  { id: 'preview', shortAr: 'التصدير', shortEn: 'Export' },
];

export const SmartHelper: React.FC<SmartHelperProps> = ({
  lang,
  open,
  onOpenChange,
  uiMode,
  onToggleUiMode,
  screenContext,
  user,
  activeScene = 'units',
  canNavigateTo,
  onNavigate,
  selectedUnitsCount = 0,
  selectedConceptsCount = 0,
  selectedLessonsCount = 0,
  totalAvailableCount = 0,
  totalSelectedCount = 0,
  generatedCount = 0,
  maxQuestions = null,
  permissions,
  onOpenPlans,
  showFloatingTrigger = true,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategory>('all');
  const [expandedId, setExpandedId] = useState<string>('fast-exam');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const statusLine = useMemo(() => {
    const ArrowNext = isAr ? ArrowLeft : ArrowRight;

    if (screenContext === 'login') {
      return {
        text: isAr ? 'أدخل بياناتك أو جرّب «الوضع التجريبي».' : 'Sign in or try Demo Mode.',
        actionLabel: onToggleUiMode
          ? uiMode === 'classic'
            ? isAr
              ? 'الحديثة'
              : 'Modern UI'
            : isAr
            ? 'كلاسيك'
            : 'Classic UI'
          : undefined,
        onAction: onToggleUiMode,
        ArrowNext,
      };
    }

    if (screenContext === 'grade') {
      return {
        text: isAr ? 'اختر المرحلة الدراسية للبدء.' : 'Pick your grade to begin.',
        ArrowNext,
      };
    }

    const isPrep = isPrepGrade(user?.activeGrade);
    const gradeMeta = user ? GRADE_CONFIGS[user.activeGrade] : GRADE_CONFIGS.g4;

    if (activeScene === 'units') {
      return selectedUnitsCount === 0
        ? {
            text: isAr
              ? `اختر وحدة واحدة على الأقل (${gradeMeta.labelAr}).`
              : `Select at least 1 unit (${gradeMeta.labelEn}).`,
            ArrowNext,
          }
        : {
            text: isAr ? `تم اختيار ${selectedUnitsCount} وحدة.` : `${selectedUnitsCount} unit(s) selected.`,
            actionLabel: isAr ? 'التالي' : 'Next',
            onAction: () => {
              onNavigate?.('concepts');
              onOpenChange(false);
            },
            ArrowNext,
          };
    }

    if (activeScene === 'concepts') {
      return selectedConceptsCount === 0
        ? {
            text: isAr
              ? isPrep
                ? 'اختر يونتاً واحداً على الأقل.'
                : 'اختر مفهوماً واحداً على الأقل.'
              : 'Select at least 1 chapter.',
            ArrowNext,
          }
        : {
            text: isAr ? `تم اختيار ${selectedConceptsCount} عنصر.` : `${selectedConceptsCount} selected.`,
            actionLabel: isAr ? 'الدروس' : 'Lessons',
            onAction: () => {
              onNavigate?.('lessons');
              onOpenChange(false);
            },
            ArrowNext,
          };
    }

    if (activeScene === 'lessons') {
      return selectedLessonsCount === 0
        ? {
            text: isAr ? 'اختر درساً واحداً على الأقل.' : 'Select at least 1 lesson.',
            ArrowNext,
          }
        : {
            text: isAr
              ? `${selectedLessonsCount} درس · ${totalAvailableCount} سؤال متاح.`
              : `${selectedLessonsCount} lesson(s) · ${totalAvailableCount} available.`,
            actionLabel: isAr ? 'الأعداد' : 'Configure',
            onAction: () => {
              onNavigate?.('counts');
              onOpenChange(false);
            },
            ArrowNext,
          };
    }

    if (activeScene === 'counts') {
      return {
        text:
          totalSelectedCount === 0
            ? isAr
              ? 'اختر قالباً سريعاً ثم اضغط «إنشاء الامتحان».'
              : 'Pick a preset, then click Generate.'
            : isAr
            ? `محدد ${totalSelectedCount} سؤال${maxQuestions !== null ? ` (الحد ${maxQuestions})` : ''}.`
            : `${totalSelectedCount} selected${maxQuestions !== null ? ` (max ${maxQuestions})` : ''}.`,
        ArrowNext,
      };
    }

    if (activeScene === 'preview') {
      return {
        text: isAr
          ? `الورقة جاهزة (${generatedCount} سؤال) — عاين PDF أو صدّر.`
          : `Ready (${generatedCount} Qs) — preview or export.`,
        ArrowNext,
      };
    }

    return {
      text: isAr ? 'أضف أسئلتك الخاصة أو تصفح السجل.' : 'Manage custom questions or history.',
      ArrowNext,
    };
  }, [
    isAr,
    screenContext,
    user,
    activeScene,
    selectedUnitsCount,
    selectedConceptsCount,
    selectedLessonsCount,
    totalAvailableCount,
    totalSelectedCount,
    generatedCount,
    maxQuestions,
    uiMode,
    onToggleUiMode,
    onNavigate,
    onOpenChange,
  ]);

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HELP_ARTICLES.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      const haystack = [
        item.titleAr,
        item.titleEn,
        ...item.keywords,
        ...item.hintsAr,
        ...item.hintsEn,
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((w) => haystack.includes(w));
    });
  }, [query, category]);

  const handleArticleAction = (action: NonNullable<HelpArticle['action']>) => {
    soundFx.playSelect();
    if (action.type === 'scene' && action.targetScene && onNavigate) {
      if (canNavigateTo && !canNavigateTo[action.targetScene]) {
        if (!canNavigateTo.concepts) onNavigate('units');
        else if (!canNavigateTo.lessons) onNavigate('concepts');
        else if (!canNavigateTo.counts) onNavigate('lessons');
        else onNavigate('counts');
      } else {
        onNavigate(action.targetScene);
      }
      onOpenChange(false);
    } else if (action.type === 'ui_mode' && onToggleUiMode) {
      onToggleUiMode();
      onOpenChange(false);
    } else if (action.type === 'plans' && onOpenPlans) {
      onOpenChange(false);
      onOpenPlans();
    }
  };

  return (
    <>
      {showFloatingTrigger && !open && (
        <button
          type="button"
          onClick={() => {
            soundFx.playTap();
            onOpenChange(true);
          }}
          aria-label={isAr ? 'فتح دليل المساعدة المصور' : 'Open Visual Guide'}
          className="fixed bottom-4 start-4 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-slate-900 dark:bg-[#0D1322] text-white border border-slate-700/80 dark:border-sky-400/35 shadow-xl hover:bg-[#0070D1] dark:hover:bg-[#0070D1] transition text-xs font-bold cursor-pointer min-h-[42px]"
        >
          <LifeBuoy className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="hidden sm:inline">
            {isAr ? 'مساعدة سريعة' : 'Quick Guide'}
          </span>
        </button>
      )}

      {open && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
          onClick={() => onOpenChange(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'الدليل المصور السريع' : 'Visual Quick Guide'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-white dark:bg-[#0D1322] text-slate-900 dark:text-slate-100 border-s border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#0070D1]/12 dark:bg-[#0070D1]/20 text-[#0070D1] dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-extrabold truncate">
                    {isAr ? 'الدليل السريع المصور' : 'Visual Quick Guide'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {isAr ? 'شروحات حية مختصرة بدون إطالة' : 'Short visual demos for every step'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* Compact Live Guidance & Horizontal 5-Step Strip */}
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                    {statusLine.text}
                  </p>
                  {statusLine.actionLabel && statusLine.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        statusLine.onAction?.();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0070D1] hover:bg-[#0080EE] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
                    >
                      <span>{statusLine.actionLabel}</span>
                      <statusLine.ArrowNext className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {screenContext === 'workspace' && onNavigate && canNavigateTo && (
                  <div className="grid grid-cols-5 gap-1 pt-2 border-t border-slate-200/80 dark:border-white/10">
                    {COMPACT_STEPS.map((st, idx) => {
                      const active = activeScene === st.id;
                      const unlocked = canNavigateTo[st.id];
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            soundFx.playTap();
                            onNavigate(st.id);
                            onOpenChange(false);
                          }}
                          className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold text-center truncate transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-[#0070D1] text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                          }`}
                        >
                          {idx + 1}. {isAr ? st.shortAr : st.shortEn}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Search & Segmented Filter */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={isAr ? 'ابحث: PDF، نماذج، لوجو...' : 'Search: PDF, models, logo...'}
                    className="w-full ps-9 pe-8 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0070D1]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label={isAr ? 'مسح' : 'Clear'}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                  {(
                    [
                      { id: 'all', ar: 'الكل', en: 'All' },
                      { id: 'workflow', ar: 'الخطوات', en: 'Steps' },
                      { id: 'export', ar: 'التصدير', en: 'Export' },
                      { id: 'account', ar: 'الحساب', en: 'Account' },
                    ] as { id: HelpCategory; ar: string; en: string }[]
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        category === cat.id
                          ? 'bg-white dark:bg-[#172138] text-[#0070D1] dark:text-sky-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isAr ? cat.ar : cat.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Visual Guide List */}
              <div className="divide-y divide-slate-200 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
                {filteredArticles.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'لا توجد نتائج مطابقة.' : 'No matching guide found.'}
                  </div>
                ) : (
                  filteredArticles.map((art) => {
                    const isExpanded = expandedId === art.id || query.trim().length > 0;
                    return (
                      <div key={art.id} className="bg-white dark:bg-[#0D1322]">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId((prev) => (prev === art.id ? '' : art.id))
                          }
                          className="w-full px-3.5 py-3 text-start flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {isAr ? art.titleAr : art.titleEn}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                              isExpanded ? 'rotate-180 text-[#0070D1]' : ''
                            }`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="px-3.5 pb-4 pt-1 space-y-2.5">
                            <SmartHelperDemo
                              articleId={art.id}
                              lang={lang}
                              uiMode={uiMode}
                            />

                            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {(isAr ? art.hintsAr : art.hintsEn).map((hint, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-[#0070D1] font-bold">·</span>
                                  <span>{hint}</span>
                                </li>
                              ))}
                            </ul>

                            {art.action && (
                              (art.action.type === 'scene' && onNavigate && screenContext === 'workspace') ||
                              (art.action.type === 'ui_mode' && onToggleUiMode) ||
                              (art.action.type === 'plans' && onOpenPlans)
                            ) && (
                              <button
                                type="button"
                                onClick={() => handleArticleAction(art.action!)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0070D1]/10 hover:bg-[#0070D1] text-[#0070D1] dark:text-sky-300 hover:text-white text-xs font-bold transition cursor-pointer"
                              >
                                {art.action.type === 'ui_mode' &&
                                  (uiMode === 'classic' ? (
                                    <Sparkles className="w-3.5 h-3.5" />
                                  ) : (
                                    <LayoutTemplate className="w-3.5 h-3.5" />
                                  ))}
                                <span>{isAr ? art.action.labelAr : art.action.labelEn}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Minimal Footer Tools */}
              {(onToggleUiMode || onOpenPlans) && (
                <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2.5">
                  <div className="flex gap-2">
                    {onToggleUiMode && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          onToggleUiMode();
                          onOpenChange(false);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:border-[#0070D1] border border-transparent text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <LayoutTemplate className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
                        <span>
                          {uiMode === 'classic'
                            ? isAr
                              ? 'الحديثة'
                              : 'Modern'
                            : isAr
                            ? 'كلاسيك'
                            : 'Classic'}
                        </span>
                      </button>
                    )}
                    {onOpenPlans && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playTap();
                          onOpenChange(false);
                          onOpenPlans();
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:border-[#0070D1] border border-transparent text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
                        <span>{isAr ? 'الباقات' : 'Plans'}</span>
                      </button>
                    )}
                  </div>

                  {permissions && !user?.isDemo && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                      {isAr ? 'الباقة:' : 'Plan:'}{' '}
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {permissions.planTier.toUpperCase()}
                      </span>
                      {user?.username ? ` · ${user.username}` : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
