import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  Check,
  Columns2,
  Download,
  Edit3,
  FileText,
  Laptop,
  Lock,
  Pause,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { UiLang } from '../types/exam';

interface SmartHelperDemoProps {
  articleId: string;
  lang: UiLang;
  uiMode?: 'modern' | 'classic';
}

interface DemoCaptions {
  ar: [string, string, string];
  en: [string, string, string];
}

const DEMO_CAPTIONS: Record<string, DemoCaptions> = {
  'fast-exam': {
    ar: [
      'اضغط على الوحدة لفتح المفاهيم والدروس',
      'اختر قالباً جاهزاً (مثل اختبار شهري)',
      'اضغط «إنشاء الامتحان» للمعاينة والتصدير',
    ],
    en: [
      'Select a Unit to unlock chapters & lessons',
      'Pick a ready preset (e.g. Monthly Test)',
      'Click Generate Exam to preview & export',
    ],
  },
  'exam-vs-revision': {
    ar: [
      'الوضع الحالي «امتحان» مع بيانات الطالب',
      'اضغط «مراجعة» لتحويل الورقة لشيت مراجعة',
      'تتغير الترويسة وحد الأسئلة تلقائياً',
    ],
    en: [
      'Current mode is Exam with student header',
      'Tap Revision to switch into a revision sheet',
      'Paper title & limits update automatically',
    ],
  },
  'multi-models': {
    ar: [
      'الوضع الافتراضي نموذج واحد (A)',
      'اختر 3 نماذج لترتيب الأسئلة عشوائياً',
      'يتم توليد نموذج إجابة منفصل لكل نموذج',
    ],
    en: [
      'Default starts at 1 model (Model A)',
      'Select 3 to shuffle questions per model',
      'Separate Answer Keys sync per model',
    ],
  },
  'no-questions-stuck': {
    ar: [
      'زر الإنشاء مغلق لأن عدد الأسئلة = 0',
      'اختر قالباً جاهزاً أو حرّك العداد',
      'يُفتح زر «إنشاء الامتحان» فوراً',
    ],
    en: [
      'Generate stays locked while count is 0',
      'Tap a Quick Preset or adjust counters',
      'Generate button unlocks immediately',
    ],
  },
  'pdf-word-pptx': {
    ar: [
      'اضغط «معاينة PDF» لمراجعة صفحات A4',
      'بدّل بسهولة إلى عمودين لتوفير الورق',
      'حمّل PDF أو Word أو شرائح PowerPoint',
    ],
    en: [
      'Open Preview PDF to verify A4 layout',
      'Switch to 2 Columns to save pages',
      'Download PDF, editable Word, or PPTX',
    ],
  },
  'branding-watermark': {
    ar: [
      'أضف اسم المدرس واللوجو في أعلى الورقة',
      'اكتب نص العلامة المائية أو ارفع صورتها',
      'تظهر العلامة واللوجو تلقائياً بكل الصفحات',
    ],
    en: [
      'Set Teacher Name & Logo in header fields',
      'Enter Watermark text or upload an image',
      'Branding & watermark appear on every page',
    ],
  },
  'manual-choose-edit': {
    ar: [
      'اضغط «تعديل» لتصحيح الإجابة مباشرة',
      'أو اضغط «اختيار يدوي» لانتقاء أسئلة بعينها',
      'تُحفظ التعديلات على الورقة فوراً',
    ],
    en: [
      'Click Edit to refine any answer inline',
      'Or open Manual Choose to hand-pick items',
      'Exam updates immediately before export',
    ],
  },
  'custom-questions': {
    ar: [
      'افتح «أسئلتي» واختر نوع السؤال',
      'ضع الكلمة الخطأ بين <u>...</u> في Correct',
      'فعّل «دمج أسئلتي» قبل إنشاء الامتحان',
    ],
    en: [
      'Open My Qs and pick a question type',
      'Wrap underlined word in <u>...</u> tags',
      'Enable Include Custom in Step 4',
    ],
  },
  'ui-switch-classic': {
    ar: [
      'اضغط زر التبديل في الشريط العلوي',
      'تتحول البطاقات للواجهة الكلاسيكية فوراً',
      'اختياراتك وأسئلتك تظل محفوظة كما هي',
    ],
    en: [
      'Click the UI toggle button in the top bar',
      'Cards switch cleanly to Classic view',
      'All selections stay preserved without reload',
    ],
  },
  'grade-switch': {
    ar: [
      'افتح قائمة المرحلة في الشريط العلوي',
      'اختر المرحلة المطلوبة من القائمة',
      'يتم تحميل بنك الأسئلة الخاص بها فوراً',
    ],
    en: [
      'Open the Grade dropdown in the top bar',
      'Pick any subscribed grade from the list',
      'Its question bank & history load instantly',
    ],
  },
  'plans-limits': {
    ar: [
      'اضغط على شارة باقتك في الشريط العلوي',
      'قارن حدود الأسئلة والنماذج والتصدير',
      'تعرف على مميزات كل باقة بوضوح',
    ],
    en: [
      'Tap your active Plan badge at the top',
      'Compare question, model, and export limits',
      'Inspect tier capabilities side by side',
    ],
  },
  'device-lock-trouble': {
    ar: [
      'سجّل خروجاً من الجهاز القديم أولاً',
      'يتحرر مقعد الجهاز تلقائياً في حسابك',
      'سجّل دخولك على الجهاز الجديد بدون مشاكل',
    ],
    en: [
      'Click Sign Out on the old browser first',
      'Your device slot frees up immediately',
      'Sign in cleanly on the new device',
    ],
  },
};

export const SmartHelperDemo: React.FC<SmartHelperDemoProps> = ({
  articleId,
  lang,
}) => {
  const isAr = lang === 'ar';
  const prefersReduced = useReducedMotion();

  const [targetStep, setTargetStep] = useState<0 | 1 | 2>(0);
  const [appliedStep, setAppliedStep] = useState<-1 | 0 | 1 | 2>(0);
  const [clicking, setClicking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number; visible: boolean }>({
    x: 40,
    y: 40,
    visible: false,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const targetRefs = useRef<[HTMLElement | null, HTMLElement | null, HTMLElement | null]>([
    null,
    null,
    null,
  ]);

  const setTargetRef = useCallback(
    (idx: 0 | 1 | 2) => (el: HTMLElement | null) => {
      targetRefs.current[idx] = el;
    },
    []
  );

  const measurePointer = useCallback(() => {
    const stage = stageRef.current;
    const target = targetRefs.current[targetStep];
    if (!stage || !target) return;
    const sRect = stage.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    if (sRect.width === 0 || tRect.width === 0) return;

    const rawX = tRect.left - sRect.left + tRect.width * 0.56;
    const rawY = tRect.top - sRect.top + tRect.height * 0.62;
    const x = Math.max(12, Math.min(sRect.width - 18, rawX));
    const y = Math.max(12, Math.min(sRect.height - 18, rawY));
    setCoords({ x, y, visible: true });
  }, [targetStep]);

  // Reset cleanly on article change
  useEffect(() => {
    setTargetStep(0);
    setAppliedStep(prefersReduced ? 2 : -1);
    setClicking(false);
  }, [articleId, prefersReduced]);

  // Measure target button bounding box synchronously after layout & on resize
  useLayoutEffect(() => {
    const raf = requestAnimationFrame(measurePointer);
    const ro = new ResizeObserver(measurePointer);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [measurePointer, articleId, appliedStep, lang]);

  // Synchronized arrival -> press -> UI state reaction
  useEffect(() => {
    if (prefersReduced) {
      setAppliedStep(targetStep);
      setClicking(false);
      return;
    }

    if (targetStep === 0) {
      setAppliedStep(-1);
    }

    const pressTimer = window.setTimeout(() => {
      setClicking(true);
      setAppliedStep(targetStep);
    }, 460);

    const releaseTimer = window.setTimeout(() => {
      setClicking(false);
    }, 780);

    return () => {
      window.clearTimeout(pressTimer);
      window.clearTimeout(releaseTimer);
    };
  }, [targetStep, articleId, prefersReduced]);

  // Auto-advance loop
  useEffect(() => {
    if (prefersReduced || paused) return;
    const timer = window.setInterval(() => {
      setTargetStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 2250);
    return () => window.clearInterval(timer);
  }, [prefersReduced, paused]);

  const captions = DEMO_CAPTIONS[articleId] || DEMO_CAPTIONS['fast-exam'];
  const caption = isAr ? captions.ar[targetStep] : captions.en[targetStep];

  const activeHighlight = (idx: 0 | 1 | 2) =>
    targetStep === idx
      ? 'ring-2 ring-[#0070D1]/70 ring-offset-1 ring-offset-white dark:ring-offset-[#0A101E]'
      : '';

  const renderScene = () => {
    switch (articleId) {
      case 'fast-exam':
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2.5">
            <div dir="ltr" className="grid grid-cols-3 gap-2">
              {[
                { label: isAr ? 'الوحدة 1' : 'Unit 1', isTarget: true },
                { label: isAr ? 'الوحدة 2' : 'Unit 2', isTarget: false },
                { label: isAr ? 'الوحدة 3' : 'Unit 3', isTarget: false },
              ].map((u, i) => {
                const checked = i === 0 ? appliedStep >= 0 : appliedStep >= 1;
                return (
                  <div
                    key={u.label}
                    ref={u.isTarget ? setTargetRef(0) : undefined}
                    className={`rounded-lg px-2 py-2 border text-[11px] font-bold flex items-center justify-between transition-all ${
                      checked
                        ? 'bg-[#0070D1]/12 border-[#0070D1] text-[#0070D1] dark:text-sky-300'
                        : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-500'
                    } ${u.isTarget ? activeHighlight(0) : ''}`}
                  >
                    <span className="truncate">{u.label}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                ref={setTargetRef(1)}
                className={`rounded-lg px-2.5 py-2 border text-[11px] font-bold flex items-center justify-between transition-all ${
                  appliedStep >= 1
                    ? 'bg-emerald-500/12 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                } ${activeHighlight(1)}`}
              >
                <span>{isAr ? 'اختبار شهري' : 'Monthly Test'}</span>
                <span className="font-mono text-[10px]">15 Qs</span>
              </div>
              <div className="rounded-lg px-2.5 py-2 border bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
                <span>{isAr ? 'نصف الترم' : 'Midterm'}</span>
                <span className="font-mono text-[10px]">25 Qs</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {appliedStep >= 2
                  ? 'PDF · Word · PPTX'
                  : isAr
                  ? 'اختر الخطوات ثم اضغط إنشاء'
                  : 'Ready to build'}
              </span>
              <div
                ref={setTargetRef(2)}
                className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                  appliedStep >= 2
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-[#0070D1] text-white'
                } ${activeHighlight(2)}`}
              >
                {appliedStep >= 2 && <Check className="w-3.5 h-3.5" />}
                <span>
                  {appliedStep >= 2
                    ? isAr
                      ? 'جاهز للتصدير'
                      : 'Ready to Export'
                    : isAr
                    ? 'إنشاء الامتحان'
                    : 'Generate Exam'}
                </span>
              </div>
            </div>
          </div>
        );

      case 'exam-vs-revision': {
        const isRev = appliedStep >= 1;
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10">
              <div
                ref={setTargetRef(0)}
                className={`py-1.5 px-2 rounded-lg text-center text-[11px] font-bold transition-all ${
                  !isRev
                    ? 'bg-[#0070D1] text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                } ${activeHighlight(0)}`}
              >
                {isAr ? 'وضع الامتحان' : 'Exam Mode'}
              </div>
              <div
                ref={setTargetRef(1)}
                className={`py-1.5 px-2 rounded-lg text-center text-[11px] font-bold transition-all ${
                  isRev
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                } ${activeHighlight(1)}`}
              >
                {isAr ? 'شيت مراجعة' : 'Revision Sheet'}
              </div>
            </div>

            <div
              ref={setTargetRef(2)}
              className={`flex-1 rounded-xl border p-3 flex flex-col justify-center items-center text-center transition-all ${
                appliedStep === 2
                  ? 'border-emerald-500/60 bg-emerald-500/8'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]'
              } ${activeHighlight(2)}`}
            >
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                {isRev
                  ? isAr
                    ? 'شيت مراجعة عامة — Grade 4'
                    : 'Revision Sheet — Grade 4'
                  : isAr
                  ? 'اختبار رسمي — Grade 4'
                  : 'Official Examination — Grade 4'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {isRev
                  ? isAr
                    ? 'ترويسة مراجعة · تطبيق حد أسئلة المراجعة'
                    : 'Practice Header · Revision Cap Applied'
                  : isAr
                  ? 'الاسم: ________ · الفصل: ____'
                  : 'Student Name: ________ · Class: ____'}
              </div>
            </div>
          </div>
        );
      }

      case 'multi-models': {
        const count = appliedStep >= 1 ? 3 : 1;
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'عدد النماذج:' : 'Models Count:'}
              </span>
              <div dir="ltr" className="flex gap-1.5">
                {[1, 2, 3, 4].map((num) => {
                  const selected = num === count;
                  const refProp =
                    num === 1 ? setTargetRef(0) : num === 3 ? setTargetRef(1) : undefined;
                  return (
                    <div
                      key={num}
                      ref={refProp}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold transition-all ${
                        selected
                          ? 'bg-[#0070D1] text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-500'
                      } ${num === 1 ? activeHighlight(0) : num === 3 ? activeHighlight(1) : ''}`}
                    >
                      {num}
                    </div>
                  );
                })}
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-3 gap-2 flex-1">
              {[
                { label: 'Model A', order: 'Q1 · Q2 · Q3' },
                { label: 'Model B', order: 'Q3 · Q1 · Q2' },
                { label: 'Model C', order: 'Q2 · Q3 · Q1' },
              ].map((m, idx) => {
                const visible = idx === 0 || count >= 3;
                return (
                  <div
                    key={m.label}
                    ref={idx === 1 ? setTargetRef(2) : undefined}
                    className={`rounded-xl border p-2 flex flex-col justify-between transition-all duration-300 ${
                      visible
                        ? 'bg-[#0070D1]/8 border-[#0070D1]/45 opacity-100'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 opacity-35'
                    } ${idx === 1 ? activeHighlight(2) : ''}`}
                  >
                    <div className="text-[11px] font-extrabold text-[#0070D1] dark:text-sky-300">
                      {m.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {m.order}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      {appliedStep === 2 ? `Key ${m.label.slice(-1)} ✓` : isAr ? 'مُرتب' : 'Shuffled'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case 'no-questions-stuck': {
        const hasQuestions = appliedStep >= 1;
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div
                ref={setTargetRef(0)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all ${
                  hasQuestions
                    ? 'bg-emerald-500/12 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 border-amber-500 text-amber-700 dark:text-amber-300'
                } ${activeHighlight(0)}`}
              >
                {hasQuestions
                  ? isAr
                    ? '15 سؤال محدد'
                    : '15 Questions Selected'
                  : isAr
                  ? 'المجموع الحالي: 0 سؤال'
                  : 'Current Total: 0 Qs'}
              </div>

              <div
                ref={setTargetRef(1)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all ${
                  hasQuestions
                    ? 'bg-[#0070D1] border-[#0070D1] text-white'
                    : 'bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                } ${activeHighlight(1)}`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{isAr ? 'اختبار شهري' : 'Monthly'}</span>
              </div>
            </div>

            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  hasQuestions ? 'w-2/3 bg-[#0070D1]' : 'w-1 bg-amber-500'
                }`}
              />
            </div>

            <div className="flex justify-end">
              <div
                ref={setTargetRef(2)}
                className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                  !hasQuestions
                    ? 'bg-slate-200 dark:bg-white/10 text-slate-400'
                    : appliedStep === 2
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-[#0070D1] text-white'
                } ${activeHighlight(2)}`}
              >
                {!hasQuestions ? <Lock className="w-3 h-3" /> : <Check className="w-3.5 h-3.5" />}
                <span>
                  {!hasQuestions
                    ? isAr
                      ? 'إنشاء الامتحان (مغلق)'
                      : 'Generate (Locked)'
                    : appliedStep === 2
                    ? isAr
                      ? 'تم التوليد'
                      : 'Generated'
                    : isAr
                    ? 'إنشاء الامتحان'
                    : 'Generate Exam'}
                </span>
              </div>
            </div>
          </div>
        );
      }

      case 'pdf-word-pptx': {
        const twoCol = appliedStep >= 1;
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2">
            <div className="flex items-center justify-between gap-2">
              <div
                ref={setTargetRef(0)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                  appliedStep === 0
                    ? 'bg-[#0070D1] text-white'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                } ${activeHighlight(0)}`}
              >
                <FileText className="w-3 h-3" />
                <span>{isAr ? 'معاينة PDF' : 'Preview PDF'}</span>
              </div>

              <div
                ref={setTargetRef(1)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                  twoCol
                    ? 'bg-[#0070D1] text-white'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                } ${activeHighlight(1)}`}
              >
                <Columns2 className="w-3 h-3" />
                <span>{isAr ? 'عمودان A4' : '2 Columns'}</span>
              </div>
            </div>

            <div
              dir="ltr"
              className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-2 grid gap-2 transition-all"
              style={{ gridTemplateColumns: twoCol ? '1fr 1fr' : '1fr' }}
            >
              <div className="rounded bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 p-1.5 text-[10px] text-slate-500">
                1. Choose the correct answer...
              </div>
              {twoCol && (
                <div className="rounded bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/10 p-1.5 text-[10px] text-slate-500">
                  2. Write the scientific term...
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <div
                ref={setTargetRef(2)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                  appliedStep === 2
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 dark:bg-white/15 text-white'
                } ${activeHighlight(2)}`}
              >
                <Download className="w-3 h-3" />
                <span>{isAr ? 'تصدير PDF / Word / PPTX' : 'Export PDF / DOCX / PPTX'}</span>
              </div>
            </div>
          </div>
        );
      }

      case 'branding-watermark':
        return (
          <div className="h-full grid grid-cols-2 gap-2.5 p-3">
            <div className="flex flex-col justify-between gap-2">
              <div
                ref={setTargetRef(0)}
                className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition-all ${
                  appliedStep >= 0
                    ? 'border-[#0070D1] bg-[#0070D1]/10 text-[#0070D1] dark:text-sky-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-500'
                } ${activeHighlight(0)}`}
              >
                {isAr ? 'أ/ أحمد · اللوجو' : 'Mr. Ahmed · Logo'}
              </div>

              <div
                ref={setTargetRef(1)}
                className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition-all ${
                  appliedStep >= 1
                    ? 'border-[#0070D1] bg-[#0070D1]/10 text-[#0070D1] dark:text-sky-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-500'
                } ${activeHighlight(1)}`}
              >
                {isAr ? 'العلامة المائية: 14%' : 'Watermark: 14%'}
              </div>
            </div>

            <div
              ref={setTargetRef(2)}
              dir="ltr"
              className={`relative rounded-xl border bg-white text-slate-800 p-2.5 overflow-hidden flex flex-col justify-between transition-all ${
                appliedStep >= 2 ? 'border-emerald-500' : 'border-slate-300 dark:border-white/15'
              } ${activeHighlight(2)}`}
            >
              <div className="flex items-center justify-between text-[9.5px] font-bold border-b border-slate-200 pb-1">
                <span>{appliedStep >= 0 ? 'Mr. Ahmed' : 'Header'}</span>
                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-[#0070D1]">LOGO</span>
              </div>
              <div
                className={`absolute inset-0 flex items-center justify-center pointer-events-none font-extrabold text-xs -rotate-12 text-[#0070D1] transition-opacity duration-300 ${
                  appliedStep >= 1 ? 'opacity-25' : 'opacity-0'
                }`}
              >
                MR. AHMED
              </div>
              <div className="text-[9px] text-slate-400 space-y-1">
                <div>1. Choose: __________</div>
                <div>2. Complete: ________</div>
              </div>
            </div>
          </div>
        );

      case 'manual-choose-edit':
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Q1 · Correct
              </span>
              <div
                ref={setTargetRef(1)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  appliedStep === 1
                    ? 'bg-[#0070D1] text-white'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                } ${activeHighlight(1)}`}
              >
                {isAr ? 'اختيار يدوي' : 'Manual Choose'}
              </div>
            </div>

            <div
              ref={setTargetRef(2)}
              dir="ltr"
              className={`rounded-xl border p-2.5 space-y-2 transition-all ${
                appliedStep >= 2
                  ? 'border-emerald-500 bg-emerald-500/8'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04]'
              } ${activeHighlight(2)}`}
            >
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                Water freezes at <u className="decoration-[#0070D1]">100°C</u>.
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  {appliedStep >= 0 ? 'Answer: 0°C ✓' : 'Answer: Zero °C'}
                </span>
                <div
                  ref={setTargetRef(0)}
                  className={`px-2.5 py-1 rounded-md border text-[10.5px] font-bold flex items-center gap-1 transition-all ${
                    appliedStep === 0
                      ? 'bg-[#0070D1] border-[#0070D1] text-white'
                      : 'bg-white dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200'
                  } ${activeHighlight(0)}`}
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isAr ? 'تعديل' : 'Edit'}</span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'custom-questions':
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2">
            <div className="flex items-center justify-between">
              <div
                ref={setTargetRef(0)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  appliedStep === 0
                    ? 'bg-[#0070D1] text-white'
                    : 'bg-[#0070D1]/12 text-[#0070D1] dark:text-sky-300'
                } ${activeHighlight(0)}`}
              >
                {isAr ? 'أسئلتي · Correct' : 'My Qs · Correct'}
              </div>
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {appliedStep === 2 ? (isAr ? 'مُدمج ✓' : 'Included ✓') : isAr ? 'محفوظ' : 'Saved'}
              </span>
            </div>

            <div
              dir="ltr"
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-2.5 text-[11px] font-mono flex items-center gap-1.5"
            >
              <span>Mass unit is</span>
              <span
                ref={setTargetRef(1)}
                className={`px-1.5 py-0.5 rounded transition-all ${
                  appliedStep >= 1
                    ? 'bg-amber-300/40 text-amber-900 dark:text-amber-200 font-bold'
                    : 'bg-slate-200 dark:bg-white/10'
                } ${activeHighlight(1)}`}
              >
                &lt;u&gt;meter&lt;/u&gt;
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {isAr ? 'دمج أسئلتي الخاصة' : 'Include Custom Questions'}
              </span>
              <div
                ref={setTargetRef(2)}
                dir="ltr"
                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-all ${
                  appliedStep >= 2 ? 'bg-emerald-500 justify-end' : 'bg-slate-300 dark:bg-white/20 justify-start'
                } ${activeHighlight(2)}`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </div>
            </div>
          </div>
        );

      case 'ui-switch-classic': {
        const isClassic = appliedStep >= 1;
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2.5">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05]">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {isClassic
                  ? isAr
                    ? 'الواجهة الكلاسيكية'
                    : 'Classic UI'
                  : isAr
                  ? 'الواجهة الحديثة'
                  : 'Modern UI'}
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  ref={setTargetRef(0)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all ${
                    isClassic
                      ? 'bg-[#007aff] text-white'
                      : 'bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/15'
                  } ${activeHighlight(0)}`}
                >
                  {isAr ? 'كلاسيك' : 'Classic'}
                </span>
                <span
                  ref={setTargetRef(2)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1322] ${activeHighlight(
                    2
                  )}`}
                >
                  {isAr ? 'حديثة' : 'Modern'}
                </span>
              </div>
            </div>

            <div
              ref={setTargetRef(1)}
              dir="ltr"
              className={`grid grid-cols-3 gap-2 flex-1 ${activeHighlight(1)} rounded-xl p-1`}
            >
              {['Unit 1 ✓', 'Unit 2', 'Unit 3'].map((item, idx) => (
                <div
                  key={item}
                  className={`p-2 flex items-center justify-center text-[11px] font-bold transition-all duration-300 ${
                    isClassic
                      ? 'rounded-2xl bg-[#007aff]/12 border-2 border-[#007aff]/45'
                      : 'rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10'
                  } ${idx === 0 ? 'text-[#0070D1] dark:text-sky-300' : 'text-slate-500'}`}
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'grade-switch':
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2">
            <div className="flex items-center justify-between">
              <div
                ref={setTargetRef(0)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                  appliedStep >= 0
                    ? 'border-[#0070D1] bg-[#0070D1]/12 text-[#0070D1] dark:text-sky-300'
                    : 'border-slate-200 dark:border-white/10 text-slate-600'
                } ${activeHighlight(0)}`}
              >
                {appliedStep >= 1 ? 'Prep 3 ▾' : 'Grade 4 ▾'}
              </div>
              <span className="text-[10.5px] text-slate-400">
                {isAr ? 'الشريط العلوي' : 'Top Bar'}
              </span>
            </div>

            <div dir="ltr" className="grid grid-cols-3 gap-2">
              {[
                { label: 'Grade 4', isTarget: false },
                { label: 'Prep 1', isTarget: false },
                { label: 'Prep 3', isTarget: true },
              ].map((g, i) => {
                const active = (appliedStep <= 0 && i === 0) || (appliedStep >= 1 && i === 2);
                return (
                  <div
                    key={g.label}
                    ref={g.isTarget ? setTargetRef(1) : undefined}
                    className={`py-2 px-2 rounded-lg border text-center text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-[#0070D1] border-[#0070D1] text-white'
                        : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-500'
                    } ${g.isTarget ? activeHighlight(1) : ''}`}
                  >
                    {g.label}
                  </div>
                );
              })}
            </div>

            <div
              ref={setTargetRef(2)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                appliedStep >= 2
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-500'
              } ${activeHighlight(2)}`}
            >
              {appliedStep >= 2
                ? isAr
                  ? 'تم تحميل بنك أسئلة Prep 3 ✓'
                  : 'Prep 3 Bank & History Loaded ✓'
                : isAr
                ? 'اختر أي مرحلة مفعلة باشتراكك'
                : 'Pick any subscribed grade'}
            </div>
          </div>
        );

      case 'plans-limits':
        return (
          <div className="h-full flex flex-col justify-between p-3 gap-2">
            <div dir="ltr" className="grid grid-cols-4 gap-1.5 text-center">
              {['Eco', 'Basic', 'Plus', 'Ultra'].map((tier, idx) => {
                const refProp =
                  idx === 0 ? setTargetRef(0) : idx === 3 ? setTargetRef(1) : undefined;
                return (
                  <div
                    key={tier}
                    ref={refProp}
                    className={`py-1.5 rounded-lg text-[11px] font-extrabold transition-all ${
                      appliedStep >= 1 && idx === 3
                        ? 'bg-[#0070D1] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    } ${idx === 0 ? activeHighlight(0) : idx === 3 ? activeHighlight(1) : ''}`}
                  >
                    {tier}
                  </div>
                );
              })}
            </div>

            <div
              ref={setTargetRef(2)}
              className={`rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-2.5 space-y-1.5 text-[11px] ${activeHighlight(
                2
              )}`}
            >
              <div className="flex justify-between">
                <span className="text-slate-500">{isAr ? 'Word وملف الإجابة' : 'Word & Answer Key'}</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  Basic · Plus · Ultra
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isAr ? 'النماذج و PowerPoint' : 'Models & PPTX'}</span>
                <span className="font-bold text-[#0070D1] dark:text-sky-300">
                  {isAr ? 'حتى 4 نماذج' : 'Up to 4 Models'}
                </span>
              </div>
            </div>
          </div>
        );

      case 'device-lock-trouble':
      default:
        return (
          <div className="h-full grid grid-cols-2 gap-2.5 p-3 items-center">
            <div
              ref={setTargetRef(1)}
              className={`rounded-xl border p-2.5 space-y-2 transition-all ${
                appliedStep >= 1
                  ? 'border-emerald-500/50 bg-emerald-500/8'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04]'
              } ${activeHighlight(1)}`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Laptop className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'الجهاز القديم' : 'Old Device'}</span>
              </div>
              <div
                ref={setTargetRef(0)}
                className={`px-2 py-1 rounded-md text-center text-[10.5px] font-bold transition-all ${
                  appliedStep >= 1
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                } ${activeHighlight(0)}`}
              >
                {appliedStep >= 1
                  ? isAr
                    ? 'تم فك الربط ✓'
                    : 'Signed Out ✓'
                  : isAr
                  ? 'تسجيل خروج'
                  : 'Sign Out'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Laptop className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'الجهاز الجديد' : 'New Device'}</span>
              </div>
              <div
                ref={setTargetRef(2)}
                className={`px-2 py-1 rounded-md text-center text-[10.5px] font-bold transition-all ${
                  appliedStep === 2
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0070D1] text-white opacity-75'
                } ${activeHighlight(2)}`}
              >
                {appliedStep === 2
                  ? isAr
                    ? 'متصل الآن ✓'
                    : 'Active Now ✓'
                  : isAr
                  ? 'دخول'
                  : 'Sign In'}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#060913] overflow-hidden">
      {/* Clean Controls Bar */}
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="px-3 py-2 bg-slate-100/90 dark:bg-white/[0.04] border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1">
          {([0, 1, 2] as const).map((idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setPaused(true);
                setTargetStep(idx);
              }}
              aria-label={isAr ? `الخطوة ${idx + 1}` : `Step ${idx + 1}`}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                targetStep === idx
                  ? 'bg-[#0070D1] text-white'
                  : 'bg-white dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-[#0070D1]'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? (isAr ? 'تشغيل العرض' : 'Play') : isAr ? 'إيقاف مؤقت' : 'Pause'}
          className="w-7 h-7 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 flex items-center justify-center text-slate-600 dark:text-slate-200 hover:border-[#0070D1] cursor-pointer"
        >
          {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Interactive Miniature Stage */}
      <div
        ref={stageRef}
        className="relative h-[168px] bg-white dark:bg-[#0A101E] overflow-hidden select-none"
      >
        {renderScene()}

        {/* DOM-Locked Pointer Cursor */}
        {coords.visible && (
          <div
            aria-hidden="true"
            style={{
              left: `${coords.x}px`,
              top: `${coords.y}px`,
              transition: prefersReduced
                ? 'none'
                : 'left 460ms cubic-bezier(0.22, 1, 0.36, 1), top 460ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="pointer-events-none absolute -translate-x-[3px] -translate-y-[2px] z-20"
          >
            {clicking && !prefersReduced && (
              <span className="absolute -left-2.5 -top-2.5 w-7 h-7 rounded-full border-2 border-[#0070D1] animate-ping opacity-75" />
            )}
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              className={`drop-shadow-md transition-transform duration-150 ${
                clicking ? 'scale-75' : 'scale-100'
              }`}
            >
              <path
                d="M4 3L11.2 20.5L13.8 13.8L20.5 11.2L4 3Z"
                fill="#0070D1"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Concise 1-Line Caption */}
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="px-3 py-2 bg-[#0070D1]/8 dark:bg-[#0070D1]/15 border-t border-slate-200 dark:border-white/10 text-xs font-bold text-[#0070D1] dark:text-sky-300"
      >
        {caption}
      </div>
    </div>
  );
};
