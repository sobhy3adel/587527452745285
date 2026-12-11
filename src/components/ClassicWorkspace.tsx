import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  History as HistoryIcon,
  Key,
  Layers,
  Lock,
  LogOut,
  Moon,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_SUBSCRIBER_PERMISSIONS,
  SubscriberPermissions,
} from '../types/admin';
import {
  ExamModel,
  ExamSettings,
  GRADE_CONFIGS,
  GradeId,
  HistoryEntry,
  PPT_LOGO_URL,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_ORDER,
  Question,
  QuestionBank,
  QuestionType,
  SceneId,
  UiLang,
  UserSession,
  isPrepGrade,
} from '../types/exam';
import { getCorrectAnswersArray } from '../utils/examEngine';
import { DocxExportKind, estimateDocxPageCount, exportToDocx } from '../utils/exportDocx';
import {
  PDF_STYLE_OPTIONS,
  PdfExportKind,
  exportToPdf,
  generatePaginatedA4Html,
} from '../utils/exportPdf';
import { estimateSinglePptxSlideCount, exportToPptx } from '../utils/exportPptx';
import { parseRichText } from '../utils/richText';
import { soundFx } from '../utils/soundFx';
import { CompareAnswerTable, CompareTableEditor } from './CompareAnswerVisual';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PlanComparisonModal } from './PlanComparisonTable';

const ClassicRichText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {parseRichText(text).map((seg, i) => {
      let node: React.ReactNode = seg.text;
      if (seg.underline) {
        node = (
          <u className="underline decoration-2 underline-offset-4 decoration-[#007aff]">
            {node}
          </u>
        );
      }
      if (seg.bold) node = <strong>{node}</strong>;
      if (seg.italic) node = <em>{node}</em>;
      return <React.Fragment key={i}>{node}</React.Fragment>;
    })}
  </>
);

const TYPE_ICONS: Record<QuestionType, string> = {
  choose: '📝',
  'Choose all': '☑️',
  '√ or X': '✅',
  Complete: '✏️',
  Correct: '🖍️',
  'Give Reason': '🤔',
  'What Happens': '🌪️',
  'Scientific Term': '🔬',
  Define: '📖',
  'What is meant by': '💬',
  Compare: '⚖️',
  'Give an evidence': '🔎',
  'Practical experiment': '🧪',
  'Answer The Following': '✍️',
  Problems: '🧮',
  'Look and answer': '🖼️',
};

const UNIT_EMOJIS = ['📚', '🔬', '🌍', '📊', '🧪', '🌱', '⚛️', '🔭'];
const CHAPTER_EMOJIS = ['💡', '🧠', '📖', '🎯', '🔍', '📝', '🎓', '🧩'];
const LESSON_EMOJIS = ['📘', '📗', '📙', '📕', '📓', '📒', '📔', '📚'];

interface ClassicWorkspaceProps {
  lang: UiLang;
  onToggleLang: () => void;
  onSwitchToModern: () => void;
  onOpenHelp?: () => void;
  user: UserSession;
  activeScene: SceneId;
  onNavigate: (scene: SceneId) => void;
  canNavigateTo: Record<SceneId, boolean>;
  bank: QuestionBank;
  selectedUnits: Set<string>;
  selectedConcepts: Map<string, Set<string>>;
  selectedLessons: Map<string, Map<string, Set<string>>>;
  onToggleUnit: (unit: string) => void;
  onSelectAllUnits: (select: boolean) => void;
  onToggleConcept: (unit: string, concept: string) => void;
  onSelectAllConcepts: (select: boolean) => void;
  onToggleLesson: (unit: string, concept: string, lesson: string) => void;
  onSelectAllLessons: (select: boolean) => void;
  pool: Question[];
  counts: Record<QuestionType, number>;
  available: Record<QuestionType, number>;
  onChangeCount: (type: QuestionType, val: number) => void;
  onApplyPreset: (preset: 'quick' | 'monthly' | 'midterm' | 'final') => void;
  onResetCounts: () => void;
  includeCustom: boolean;
  onToggleCustom: (val: boolean) => void;
  customQuestions: Question[];
  onSaveCustomQuestion: (q: Question, editIndex: number | null) => Promise<void>;
  onDeleteCustomQuestion: (idx: number) => Promise<void>;
  history: HistoryEntry[];
  onLoadHistory: (entry: HistoryEntry) => void;
  onClearHistory: () => Promise<void>;
  settings: ExamSettings;
  onUpdateSettings: (patch: Partial<ExamSettings>) => void;
  models: ExamModel[];
  onUpdateBaseQuestions: (questions: Question[]) => void;
  onGenerate: () => void;
  onVerifyExport?: (
    format: 'pdf' | 'docx' | 'pptx',
    countValue: number,
    editionMode?: 'exam' | 'revision',
    questionCount?: number,
    exportKind?: 'exam' | 'answer' | 'combined'
  ) => Promise<boolean>;
  onSwitchGrade: (grade: GradeId) => void;
  switchingGrade?: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onLogout: () => void;
  permissions?: SubscriberPermissions;
  maxQuestions: number | null;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ClassicWorkspace: React.FC<ClassicWorkspaceProps> = ({
  lang,
  onToggleLang,
  onSwitchToModern,
  onOpenHelp,
  user,
  activeScene,
  onNavigate,
  canNavigateTo,
  bank,
  selectedUnits,
  selectedConcepts,
  selectedLessons,
  onToggleUnit,
  onSelectAllUnits,
  onToggleConcept,
  onSelectAllConcepts,
  onToggleLesson,
  onSelectAllLessons,
  pool,
  counts,
  available,
  onChangeCount,
  onApplyPreset,
  onResetCounts,
  includeCustom,
  onToggleCustom,
  customQuestions,
  onSaveCustomQuestion,
  onDeleteCustomQuestion,
  history,
  onLoadHistory,
  onClearHistory,
  settings,
  onUpdateSettings,
  models,
  onUpdateBaseQuestions,
  onGenerate,
  onVerifyExport,
  onSwitchGrade,
  switchingGrade = false,
  darkMode,
  onToggleTheme,
  muted,
  onToggleMute,
  onLogout,
  permissions = DEFAULT_SUBSCRIBER_PERMISSIONS,
  maxQuestions,
  onNotify,
}) => {
  const isAr = lang === 'ar';
  const isPrep = isPrepGrade(user.activeGrade);
  const activeGradeMeta = GRADE_CONFIGS[user.activeGrade] || GRADE_CONFIGS.g4;
  const allowedGrades = user.allowedGrades?.length ? user.allowedGrades : (['g4'] as GradeId[]);
  const isRevision = settings.editionMode === 'revision';

  const [logoFailed, setLogoFailed] = useState(false);
  const [showPlansModal, setShowPlansModal] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [activeModelIdx, setActiveModelIdx] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [islandToast, setIslandToast] = useState<{ text: string; isError?: boolean } | null>(null);

  // Selection scene search
  const [selectionFilter, setSelectionFilter] = useState('');

  // Manual Picker modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSearch, setManualSearch] = useState('');
  const [manualSelectedIds, setManualSelectedIds] = useState<Set<string>>(new Set());

  // Inline Answer Edit modal
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [editAnswerDraft, setEditAnswerDraft] = useState('');

  // Custom Questions Form state
  const [cqType, setCqType] = useState<QuestionType>('choose');
  const [cqDifficulty, setCqDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Easy');
  const [cqUnit, setCqUnit] = useState('');
  const [cqConcept, setCqConcept] = useState('');
  const [cqText, setCqText] = useState('');
  const [cqAnswer, setCqAnswer] = useState('');
  const [cqOptions, setCqOptions] = useState<string[]>(['', '']);
  const [cqSingleIdx, setCqSingleIdx] = useState(0);
  const [cqMultiIdxs, setCqMultiIdxs] = useState<number[]>([0]);
  const [cqImage, setCqImage] = useState('');
  const [cqEditIdx, setCqEditIdx] = useState<number | null>(null);

  const pushToast = (msg: string, isError = false) => {
    setIslandToast({ text: msg, isError });
    window.setTimeout(() => {
      setIslandToast((prev) => (prev?.text === msg ? null : prev));
    }, 3600);
    onNotify(msg, isError);
  };

  const safeModelIdx = Math.min(activeModelIdx, Math.max(0, models.length - 1));
  const currentModel = models[safeModelIdx] || { modelLabel: 'Standard Exam', questions: [] };
  const baseQuestions = models[0]?.questions || [];

  const pdfBlockedByPlan = !permissions.allowPdf;
  const wordBlockedByPlan = Boolean(user.isDemo) || !permissions.allowWord;
  const pptxBlockedByPlan = Boolean(user.isDemo) || !permissions.allowPptx;
  const answerKeyBlockedByPlan = !user.isDemo && permissions.allowAnswerKey === false;

  const totalSelected = useMemo(
    () => QUESTION_TYPE_ORDER.reduce((sum, t) => sum + (counts[t] || 0), 0),
    [counts]
  );
  const totalAvailable = useMemo(
    () => QUESTION_TYPE_ORDER.reduce((sum, t) => sum + (available[t] || 0), 0),
    [available]
  );

  const selectedCountsStats = useMemo(() => {
    let uCount = selectedUnits.size;
    let cCount = 0;
    selectedConcepts.forEach((s) => {
      cCount += s.size;
    });
    let lCount = 0;
    selectedLessons.forEach((cMap) => {
      cMap.forEach((lSet) => {
        lCount += lSet.size;
      });
    });
    return { uCount, cCount, lCount };
  }, [selectedUnits, selectedConcepts, selectedLessons]);

  const countQuestionsInUnit = (unit: string) => {
    let total = 0;
    const concepts = bank[unit] || {};
    Object.values(concepts).forEach((lessons) => {
      Object.values(lessons || {}).forEach((qs) => {
        total += qs.length;
      });
    });
    return total;
  };

  const countQuestionsInConcept = (unit: string, concept: string) => {
    let total = 0;
    const lessons = bank[unit]?.[concept] || {};
    Object.values(lessons).forEach((qs) => {
      total += qs.length;
    });
    return total;
  };

  const sceneHeaderMeta: Record<SceneId, { icon: string; title: string; sub: string }> = {
    units: {
      icon: '📚',
      title: isAr ? 'اختيار المصادر' : 'Select Sources',
      sub: isAr
        ? `اختر المصادر المطلوبة (${activeGradeMeta.shortLabel} · ${activeGradeMeta.labelAr})`
        : `Choose the sources for ${activeGradeMeta.labelEn}`,
    },
    concepts: {
      icon: '🧩',
      title: isPrep
        ? isAr
          ? 'اختيار اليونتات'
          : 'Select Units'
        : isAr
        ? 'اختيار الفصول / الشباتر'
        : 'Select Chapters',
      sub: isPrep
        ? isAr
          ? 'اختر اليونتات من المصادر المحددة'
          : 'Choose the units from the selected sources'
        : isAr
        ? 'اختر الفصول من المصادر المحددة'
        : 'Choose the chapters from the selected sources',
    },
    lessons: {
      icon: '📖',
      title: isAr ? 'اختيار الدروس' : 'Select Lessons',
      sub: isAr ? 'اختر الدروس المطلوبة للامتحان' : 'Choose the lessons from your selection',
    },
    counts: {
      icon: '📊',
      title: isAr ? 'تحديد أعداد الأسئلة' : 'Question Counts',
      sub: isAr ? 'حدد عدد الأسئلة وإعدادات الورقة' : 'Set the number of questions for each type',
    },
    preview: {
      icon: '👁️',
      title: isAr ? 'المعاينة والتصدير' : 'Preview & Export',
      sub: isAr ? 'راجع الامتحان وصدّره بصيغ متعددة' : 'Review your exam and export in multiple formats',
    },
    custom: {
      icon: '✏️',
      title: isAr ? 'أسئلتي المخصصة' : 'My Custom Questions',
      sub: isAr ? 'أضف وعدّل أسئلتك الخاصة' : 'Add and manage your own questions',
    },
    history: {
      icon: '📜',
      title: isAr ? 'سجل الامتحانات' : 'Exam History',
      sub: isAr ? 'الامتحانات التي تم إنشاؤها مؤخراً' : 'Your recently generated exams',
    },
  };

  const progressSteps: { id: SceneId; label: string }[] = [
    { id: 'units', label: isAr ? 'المصادر' : 'Sources' },
    {
      id: 'concepts',
      label: isPrep ? (isAr ? 'اليونتات' : 'Units') : isAr ? 'الفصول' : 'Chapters',
    },
    { id: 'lessons', label: isAr ? 'الدروس' : 'Lessons' },
    { id: 'counts', label: isAr ? 'الأعداد' : 'Counts' },
    { id: 'preview', label: isAr ? 'المعاينة' : 'Preview' },
  ];

  const groupedPreview = useMemo(() => {
    const map = new Map<QuestionType, Question[]>();
    QUESTION_TYPE_ORDER.forEach((t) => map.set(t, []));
    currentModel.questions.forEach((q) => {
      map.get(q.type)?.push(q);
    });
    return map;
  }, [currentModel.questions]);

  const handleSwapQuestion = (q: Question) => {
    const used = new Set(baseQuestions.map((x) => x.id));
    const candidates = pool.filter((p) => p.type === q.type && !used.has(p.id));
    if (candidates.length === 0) {
      pushToast(
        isAr
          ? `لا توجد أسئلة أخرى متاحة من نوع "${q.type}"`
          : `No unused "${q.type}" questions left.`,
        true
      );
      return;
    }
    const replacement = candidates[Math.floor(Math.random() * candidates.length)];
    onUpdateBaseQuestions(
      baseQuestions.map((x) =>
        x.id === q.id ? { ...replacement, points: q.points ?? replacement.points ?? 1 } : x
      )
    );
    soundFx.playSelect();
    pushToast(isAr ? 'تم استبدال السؤال.' : 'Question replaced.');
  };

  const handleDeleteQuestion = (qId: string) => {
    soundFx.playTap();
    onUpdateBaseQuestions(baseQuestions.filter((q) => q.id !== qId));
  };

  const handleSaveInlineAnswer = () => {
    if (!editingQ) return;
    const clean = editAnswerDraft.trim();
    const updated = baseQuestions.map((item) => {
      if (item.id !== editingQ.id) return item;
      if (item.type === 'Choose all') {
        const answers = clean
          .split('/')
          .map((s) => s.trim())
          .filter(Boolean);
        return { ...item, answer: answers.join(' / '), answers };
      }
      return { ...item, answer: clean };
    });
    onUpdateBaseQuestions(updated);
    setEditingQ(null);
    soundFx.playSuccess();
    pushToast(isAr ? 'تم تحديث الإجابة.' : 'Answer updated.');
  };

  const runClassicExport = async (key: string, fn: () => Promise<unknown>, label: string) => {
    if (user.isDemo && !key.startsWith('pdf_')) {
      pushToast(
        isAr
          ? 'تصدير Word و PowerPoint متاح في الحسابات المفعّلة فقط.'
          : 'Word and PowerPoint require an activated license.',
        true
      );
      return;
    }
    const exportKind: PdfExportKind = key.startsWith('pdf_')
      ? (key.slice(4) as PdfExportKind)
      : 'exam';

    if (key.startsWith('pdf_') && pdfBlockedByPlan) {
      pushToast(
        isAr ? 'تصدير PDF غير مفعل في باقتك الحالية.' : 'PDF export is disabled on your plan.',
        true
      );
      return;
    }
    if (answerKeyBlockedByPlan && key.startsWith('pdf_') && exportKind !== 'exam') {
      pushToast(
        isAr
          ? 'نموذج الإجابة غير متاح في باقة Eco.'
          : 'Answer Key export is not available on Eco plan.',
        true
      );
      return;
    }
    if (key.startsWith('docx_') && wordBlockedByPlan) {
      pushToast(
        isAr ? 'تصدير Word غير متاح في باقتك الحالية.' : 'Word export is disabled on your plan.',
        true
      );
      return;
    }
    if (key === 'pptx' && pptxBlockedByPlan) {
      pushToast(
        isAr ? 'تصدير PowerPoint غير متاح في باقتك الحالية.' : 'PPTX export is disabled on your plan.',
        true
      );
      return;
    }
    if (currentModel.questions.length === 0) {
      pushToast(
        isAr ? 'أضف سؤالاً واحداً على الأقل قبل التصدير.' : 'No questions to export!',
        true
      );
      return;
    }

    setBusyKey(key);
    try {
      if (onVerifyExport) {
        let fmt: 'pdf' | 'docx' | 'pptx' = 'pdf';
        let countValue = 1;
        if (key.startsWith('pdf_')) {
          fmt = 'pdf';
          const pages = await generatePaginatedA4Html(models, settings, exportKind);
          countValue = Math.max(1, pages.length);
        } else if (key.startsWith('docx_')) {
          fmt = 'docx';
          countValue = estimateDocxPageCount(models, settings, key.slice(5) as DocxExportKind);
        } else if (key === 'pptx') {
          fmt = 'pptx';
          countValue = estimateSinglePptxSlideCount(models, settings.pptAnswerPlacement);
        }
        const ok = await onVerifyExport(
          fmt,
          countValue,
          settings.editionMode,
          currentModel.questions.length,
          key.startsWith('pdf_') ? exportKind : 'exam'
        );
        if (!ok) return;
      }
      await fn();
      soundFx.playSuccess();
      pushToast(isAr ? `تم تصدير ${label} بنجاح!` : `${label} exported!`);
    } catch (err) {
      console.error(err);
      pushToast(isAr ? `فشل تصدير ${label}.` : `Failed to export ${label}.`, true);
    } finally {
      setBusyKey(null);
    }
  };

  const resetCustomForm = () => {
    setCqType('choose');
    setCqDifficulty('Easy');
    setCqUnit('');
    setCqConcept('');
    setCqText('');
    setCqAnswer('');
    setCqOptions(['', '']);
    setCqSingleIdx(0);
    setCqMultiIdxs([0]);
    setCqImage('');
    setCqEditIdx(null);
  };

  const handleLoadCustomEdit = (q: Question, idx: number) => {
    soundFx.playTap();
    setCqType(q.type);
    setCqDifficulty(q.difficulty || 'Easy');
    setCqUnit(q.unit || '');
    setCqConcept(q.concept || '');
    setCqText(q.question);
    setCqAnswer(q.answer || '');
    setCqImage(q.image || '');
    if (q.options && q.options.length > 0) {
      setCqOptions(q.options);
      if (q.type === 'Choose all') {
        const set = new Set(getCorrectAnswersArray(q));
        setCqMultiIdxs(q.options.map((o, i) => (set.has(o) ? i : -1)).filter((i) => i >= 0));
      } else {
        const found = q.options.findIndex((o) => o === q.answer);
        setCqSingleIdx(found >= 0 ? found : 0);
      }
    } else {
      setCqOptions(['', '']);
    }
    setCqEditIdx(idx);
  };

  const handleSaveCustom = async () => {
    if (!cqText.trim()) {
      pushToast(isAr ? 'اكتب نص السؤال أولاً.' : 'Please enter question text.', true);
      return;
    }
    let finalAnswer = cqAnswer.trim();
    let finalAnswers: string[] | undefined;
    let finalOptions: string[] | undefined;

    if (cqType === '√ or X') {
      if (finalAnswer !== '√' && finalAnswer !== 'X') {
        pushToast(isAr ? 'اختر صح (√) أو خطأ (X).' : 'Select True (√) or False (X).', true);
        return;
      }
    } else if (cqType === 'choose' || cqType === 'Choose all') {
      const cleaned = cqOptions.map((o) => o.trim()).filter(Boolean);
      if (cleaned.length < 2) {
        pushToast(isAr ? 'أضف اختيارين على الأقل.' : 'Add at least 2 options.', true);
        return;
      }
      finalOptions = cleaned;
      if (cqType === 'Choose all') {
        const picked = cqMultiIdxs
          .map((i) => cqOptions[i]?.trim())
          .filter((x): x is string => Boolean(x));
        if (picked.length === 0) {
          pushToast(isAr ? 'حدد إجابة صحيحة واحدة على الأقل.' : 'Mark at least one correct answer.', true);
          return;
        }
        finalAnswers = picked;
        finalAnswer = picked.join(' / ');
      } else {
        const picked = cqOptions[cqSingleIdx]?.trim();
        if (!picked) {
          pushToast(isAr ? 'حدد الإجابة الصحيحة.' : 'Mark the correct option.', true);
          return;
        }
        finalAnswer = picked;
      }
    } else if (!finalAnswer) {
      pushToast(isAr ? 'اكتب الإجابة الصحيحة.' : 'Enter the correct answer.', true);
      return;
    }

    const q: Question = {
      id:
        cqEditIdx !== null && customQuestions[cqEditIdx]
          ? customQuestions[cqEditIdx].id
          : `custom_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      type: cqType,
      difficulty: cqDifficulty,
      unit: cqUnit.trim() || undefined,
      concept: cqConcept.trim() || undefined,
      question: cqText.trim(),
      answer: finalAnswer,
      answers: finalAnswers,
      options: finalOptions,
      image: cqType === 'Look and answer' && cqImage.trim() ? cqImage.trim() : undefined,
      source: 'custom',
      createdAt:
        cqEditIdx !== null && customQuestions[cqEditIdx]?.createdAt
          ? customQuestions[cqEditIdx].createdAt
          : new Date().toISOString(),
      lastModified: new Date().toISOString(),
    };

    await onSaveCustomQuestion(q, cqEditIdx);
    pushToast(cqEditIdx !== null ? (isAr ? 'تم تحديث السؤال.' : 'Question updated.') : isAr ? 'تم حفظ السؤال.' : 'Question saved.');
    resetCustomForm();
  };

  const handleOpenManualPicker = () => {
    setManualSelectedIds(new Set(baseQuestions.map((q) => q.id)));
    setManualSearch('');
    setManualOpen(true);
  };

  const handleApplyManualPicker = () => {
    const picked = pool.filter((q) => manualSelectedIds.has(q.id));
    if (maxQuestions !== null && picked.length > maxQuestions) {
      pushToast(
        isAr
          ? `تجاوزت الحد المسموح (${maxQuestions} سؤال كحد أقصى).`
          : `Exceeded max allowed questions (${maxQuestions}).`,
        true
      );
      return;
    }
    onUpdateBaseQuestions(
      picked.map((q) => ({
        ...q,
        points: q.points ?? settings.defaultPointsByType[q.type] ?? 1,
      }))
    );
    setManualOpen(false);
    soundFx.playSuccess();
    pushToast(isAr ? `تم حفظ ${picked.length} سؤال.` : `Saved ${picked.length} questions.`);
  };

  const activeMeta = sceneHeaderMeta[activeScene];
  const progressPct =
    totalAvailable > 0 ? Math.min(100, Math.round((totalSelected / totalAvailable) * 100)) : 0;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#f5f7fa] dark:bg-[#0a0a0f] text-[#1c1c1e] dark:text-[#f5f5f7] transition-colors duration-300 pb-10"
    >
      {/* Classic Dynamic Island Floating Toast */}
      {islandToast && (
        <div
          role="status"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-[120] px-6 py-2.5 rounded-full shadow-2xl border border-white/15 backdrop-blur-xl text-white text-xs sm:text-sm font-semibold flex items-center gap-2.5 max-w-[92vw] ${
            islandToast.isError
              ? 'bg-[#ef476f]/95'
              : 'bg-black/88 dark:bg-[#1c1c24]/95'
          }`}
        >
          <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#007aff] to-[#5856d6] flex items-center justify-center text-xs font-bold shrink-0">
            {islandToast.isError ? '!' : '✓'}
          </span>
          <span className="truncate">{islandToast.text}</span>
        </div>
      )}

      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-5 space-y-6">
        {/* Classic Scene Header */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-black/8 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onNavigate('units');
              }}
              className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 shadow-md flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
            >
              {!logoFailed ? (
                <img
                  src={PPT_LOGO_URL}
                  alt="PPT Logo"
                  draggable={false}
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain p-1 select-none"
                />
              ) : (
                <span className="font-bold text-sm text-[#007aff]">PPT</span>
              )}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-[#007aff] to-[#5856d6] bg-clip-text text-transparent">
                  {activeMeta.icon} {activeMeta.title}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#007aff]/12 text-[#007aff] dark:text-sky-300">
                  {isAr ? 'الوضع الكلاسيكي' : 'Classic UI'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#6c6c70] dark:text-[#a1a1a6] truncate">{activeMeta.sub}</p>
            </div>
          </div>

          {/* Classic Actions Row + New Variables Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Switch Back to Modern UI Button */}
            <button
              type="button"
              onClick={() => {
                soundFx.playSelect();
                onSwitchToModern();
              }}
              className="px-3.5 py-2 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] hover:opacity-95 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAr ? 'الواجهة الحديثة' : 'Modern UI'}</span>
            </button>

            {/* Grade Switcher (all 7 grades supported!) */}
            {allowedGrades.length > 1 ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-bold text-[#007aff] dark:text-sky-300">
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                <select
                  value={user.activeGrade}
                  disabled={switchingGrade}
                  onChange={(e) => {
                    soundFx.playSelect();
                    onSwitchGrade(e.target.value as GradeId);
                  }}
                  aria-label={isAr ? 'تبديل المرحلة' : 'Switch Grade'}
                  className="bg-transparent focus:outline-none cursor-pointer"
                >
                  {allowedGrades.map((gId) => {
                    const meta = GRADE_CONFIGS[gId];
                    return (
                      <option key={gId} value={gId} className="bg-white dark:bg-[#1c1c24] text-[#1c1c1e] dark:text-white">
                        {meta.shortLabel} · {isAr ? meta.labelAr : meta.labelEn}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-bold text-[#007aff] dark:text-sky-300">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{activeGradeMeta.shortLabel}</span>
              </span>
            )}

            {/* Plans Modal Button */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                setShowPlansModal(true);
              }}
              className="px-3 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{user.isDemo ? (isAr ? 'الباقات' : 'Plans') : permissions.planTier.toUpperCase()}</span>
            </button>

            {/* My Qs */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onNavigate('custom');
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                activeScene === 'custom'
                  ? 'bg-[#007aff] text-white'
                  : 'bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white'
              } ${
                user.isDemo || !permissions.allowCustomQuestions ? 'opacity-50' : ''
              }`}
            >
              {user.isDemo || !permissions.allowCustomQuestions ? (
                <Lock className="w-3 h-3" />
              ) : (
                <Edit3 className="w-3.5 h-3.5" />
              )}
              <span>{isAr ? 'أسئلتي' : 'My Qs'}</span>
            </button>

            {/* History */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onNavigate('history');
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                activeScene === 'history'
                  ? 'bg-[#007aff] text-white'
                  : 'bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white'
              } ${user.isDemo || !permissions.allowHistory ? 'opacity-50' : ''}`}
            >
              {user.isDemo || !permissions.allowHistory ? (
                <Lock className="w-3 h-3" />
              ) : (
                <HistoryIcon className="w-3.5 h-3.5" />
              )}
              <span>{isAr ? 'السجل' : 'History'}</span>
            </button>

            {onOpenHelp && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playTap();
                  onOpenHelp();
                }}
                title={isAr ? 'دليل الاستخدام والمساعد الذكي' : 'Smart Usage Guide'}
                className="px-3 py-1.5 rounded-full bg-[#007aff]/12 text-[#007aff] dark:text-sky-300 hover:bg-[#007aff] hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{isAr ? 'المساعد' : 'Guide'}</span>
              </button>
            )}

            {/* Language */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onToggleLang();
              }}
              className="px-3 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isAr ? 'EN' : 'عربي'}</span>
            </button>

            {/* Sound */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onToggleMute();
              }}
              aria-label="Toggle sound"
              className="p-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white transition cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            {/* Theme */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onToggleTheme();
              }}
              aria-label="Toggle theme"
              className="p-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white transition cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* User Badge */}
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold">
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#007aff] to-[#5856d6] text-white flex items-center justify-center text-[10px] font-bold">
                {(user.username || 'U').slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[100px] truncate">{user.username}</span>
            </span>

            {/* Logout */}
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onLogout();
              }}
              title={isAr ? 'تسجيل خروج' : 'Logout'}
              className="p-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Classic 5-Step Progress Bar */}
        {activeScene !== 'custom' && activeScene !== 'history' && (
          <div className="flex items-center justify-center gap-2 sm:gap-3 py-2.5 px-4 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 shadow-sm flex-wrap">
            {progressSteps.map((step, idx) => {
              const isCurrent = activeScene === step.id;
              const unlocked = canNavigateTo[step.id];
              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      if (!unlocked) return;
                      soundFx.playTap();
                      setSelectionFilter('');
                      onNavigate(step.id);
                    }}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-2 py-1 rounded-full transition ${
                      isCurrent
                        ? 'text-[#007aff]'
                        : unlocked
                        ? 'text-[#6c6c70] dark:text-[#a1a1a6] hover:text-[#007aff] cursor-pointer'
                        : 'text-[#aeaeb2] dark:text-[#636366] cursor-not-allowed'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition ${
                        isCurrent
                          ? 'bg-[#007aff] ring-4 ring-[#007aff]/20'
                          : unlocked
                          ? 'bg-[#34c759]'
                          : 'bg-[#aeaeb2] dark:bg-[#636366]'
                      }`}
                    />
                    <span className="hidden sm:inline">{step.label}</span>
                  </button>
                  {idx < progressSteps.length - 1 && (
                    <span className="text-[10px] text-[#aeaeb2] opacity-50">
                      {isAr ? '‹' : '›'}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* ==================== SCENE 1: UNITS / SOURCES ==================== */}
        {activeScene === 'units' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-[#6c6c70] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={selectionFilter}
                  onChange={(e) => setSelectionFilter(e.target.value)}
                  placeholder={isAr ? 'بحث في المصادر...' : 'Filter sources...'}
                  className="w-full ps-9 pe-3 py-2 rounded-full bg-white dark:bg-[#1c1c24] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:border-[#007aff]"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectAllUnits(true)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAllUnits(false)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'إلغاء الكل' : 'Clear'}
                </button>
              </div>
            </div>

            {Object.keys(bank).length === 0 ? (
              <div className="p-10 rounded-[20px] bg-white dark:bg-[#1c1c24] border border-dashed border-black/15 dark:border-white/15 text-center text-sm text-[#6c6c70]">
                {isAr ? 'لا توجد مصادر متاحة حالياً.' : 'No sources available.'}
              </div>
            ) : (
              <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.keys(bank)
                  .filter((u) => u.toLowerCase().includes(selectionFilter.trim().toLowerCase()))
                  .map((unit, idx) => {
                    const selected = selectedUnits.has(unit);
                    const qCount = countQuestionsInUnit(unit);
                    const cCount = Object.keys(bank[unit] || {}).length;
                    return (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          onToggleUnit(unit);
                        }}
                        className={`text-left rounded-[20px] p-5 border-2 transition duration-200 flex flex-col gap-2 cursor-pointer shadow-sm hover:-translate-y-1 ${
                          selected
                            ? 'border-[#007aff] bg-gradient-to-br from-[#007aff]/8 to-[#5856d6]/5 dark:bg-[#007aff]/12 shadow-md'
                            : 'border-black/6 dark:border-white/10 bg-white dark:bg-[#1c1c24]'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <span
                            className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl ${
                              selected
                                ? 'bg-gradient-to-br from-[#007aff] to-[#5856d6] text-white'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38]'
                            }`}
                          >
                            {UNIT_EMOJIS[idx % UNIT_EMOJIS.length]}
                          </span>
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition ${
                              selected
                                ? 'bg-[#34c759] text-white scale-100 opacity-100'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38] opacity-0 scale-75'
                            }`}
                          >
                            ✓
                          </span>
                        </div>
                        <div className="text-lg font-bold leading-snug mt-1">{unit}</div>
                        <div dir="auto" className="text-xs text-[#6c6c70] dark:text-[#a1a1a6] flex-1">
                          {qCount} {isAr ? 'سؤال' : 'questions'} · {cCount}{' '}
                          {isPrep
                            ? isAr
                              ? 'يونتات'
                              : 'units'
                            : isAr
                            ? 'فصول'
                            : 'chapters'}
                        </div>
                        <div className="pt-2.5 border-t border-black/6 dark:border-white/10">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                              selected
                                ? 'bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38] text-[#6c6c70] dark:text-[#a1a1a6]'
                            }`}
                          >
                            {qCount} {isAr ? 'سؤال' : 'questions'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isAr ? 'تسجيل الخروج' : 'Logout'}</span>
              </button>
              <button
                type="button"
                disabled={selectedUnits.size === 0}
                onClick={() => {
                  setSelectionFilter('');
                  onNavigate('concepts');
                }}
                className="px-7 py-2.5 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-sm font-bold shadow-lg flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <span>{isAr ? 'التالي' : 'Continue'}</span>
                {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCENE 2: CHAPTERS / CONCEPTS ==================== */}
        {activeScene === 'concepts' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold shadow-2xs">
                <span>📌</span>
                <span>
                  {selectedCountsStats.uCount}{' '}
                  {isAr ? 'مصادر مختارة' : `source${selectedCountsStats.uCount > 1 ? 's' : ''} selected`}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectAllConcepts(true)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAllConcepts(false)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'إلغاء الكل' : 'Clear'}
                </button>
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.keys(bank || {})
                .filter((unit) => selectedUnits.has(unit))
                .flatMap((unit) =>
                  Object.keys(bank[unit] || {}).map((concept, idx) => {
                  const selected = selectedConcepts.get(unit)?.has(concept) || false;
                  const qCount = countQuestionsInConcept(unit, concept);
                  return (
                    <button
                      key={`${unit}::${concept}`}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        onToggleConcept(unit, concept);
                      }}
                      className={`text-left rounded-[20px] p-5 border-2 transition duration-200 flex flex-col gap-2 cursor-pointer shadow-sm hover:-translate-y-1 ${
                        selected
                          ? 'border-[#007aff] bg-gradient-to-br from-[#007aff]/8 to-[#5856d6]/5 dark:bg-[#007aff]/12 shadow-md'
                          : 'border-black/6 dark:border-white/10 bg-white dark:bg-[#1c1c24]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <span
                          className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl ${
                            selected
                              ? 'bg-gradient-to-br from-[#007aff] to-[#5856d6] text-white'
                              : 'bg-[#f0f2f6] dark:bg-[#2c2c38]'
                          }`}
                        >
                          {CHAPTER_EMOJIS[idx % CHAPTER_EMOJIS.length]}
                        </span>
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition ${
                            selected
                              ? 'bg-[#34c759] text-white scale-100 opacity-100'
                              : 'bg-[#f0f2f6] dark:bg-[#2c2c38] opacity-0 scale-75'
                          }`}
                        >
                          ✓
                        </span>
                      </div>
                      <div className="text-lg font-bold leading-snug mt-1">{concept}</div>
                      <div className="text-xs text-[#6c6c70] dark:text-[#a1a1a6] flex-1">{unit}</div>
                      <div className="pt-2.5 border-t border-black/6 dark:border-white/10">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                            selected
                              ? 'bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white'
                              : 'bg-[#f0f2f6] dark:bg-[#2c2c38] text-[#6c6c70] dark:text-[#a1a1a6]'
                          }`}
                        >
                          {qCount} {isAr ? 'سؤال' : 'questions'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate('units')}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isAr ? 'رجوع' : 'Back'}</span>
              </button>
              <button
                type="button"
                disabled={!canNavigateTo.lessons}
                onClick={() => onNavigate('lessons')}
                className="px-7 py-2.5 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-sm font-bold shadow-lg flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <span>{isAr ? 'التالي' : 'Continue'}</span>
                {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCENE 3: LESSONS ==================== */}
        {activeScene === 'lessons' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold shadow-2xs">
                  <span>📖</span>
                  <span>
                    {selectedCountsStats.uCount} {isAr ? 'مصادر' : 'sources'} ·{' '}
                    {selectedCountsStats.cCount} {isPrep ? (isAr ? 'يونتات' : 'units') : isAr ? 'فصول' : 'chapters'} ·{' '}
                    {selectedCountsStats.lCount} {isAr ? 'دروس' : 'lessons'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold shadow-2xs">
                  <span>📝</span>
                  <span>
                    {pool.length} {isAr ? 'سؤال متاح' : 'questions available'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectAllLessons(true)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'تحديد الكل' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAllLessons(false)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white text-xs font-semibold cursor-pointer transition"
                >
                  {isAr ? 'إلغاء الكل' : 'Clear'}
                </button>
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.keys(bank || {}).flatMap((unit) => {
                const cSet = selectedConcepts.get(unit);
                if (!cSet || cSet.size === 0) return [];
                return Object.keys(bank[unit] || {})
                  .filter((concept) => cSet.has(concept))
                  .flatMap((concept) => {
                    const lessons = bank[unit]?.[concept] || {};
                    return Object.keys(lessons).map((lesson, idx) => {
                    const selected = selectedLessons.get(unit)?.get(concept)?.has(lesson) || false;
                    const qCount = (lessons[lesson] || []).length;
                    return (
                      <button
                        key={`${unit}::${concept}::${lesson}`}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          onToggleLesson(unit, concept, lesson);
                        }}
                        className={`text-left rounded-[20px] p-5 border-2 transition duration-200 flex flex-col gap-2 cursor-pointer shadow-sm hover:-translate-y-1 ${
                          selected
                            ? 'border-[#007aff] bg-gradient-to-br from-[#007aff]/8 to-[#5856d6]/5 dark:bg-[#007aff]/12 shadow-md'
                            : 'border-black/6 dark:border-white/10 bg-white dark:bg-[#1c1c24]'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <span
                            className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl ${
                              selected
                                ? 'bg-gradient-to-br from-[#007aff] to-[#5856d6] text-white'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38]'
                            }`}
                          >
                            {LESSON_EMOJIS[idx % LESSON_EMOJIS.length]}
                          </span>
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition ${
                              selected
                                ? 'bg-[#34c759] text-white scale-100 opacity-100'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38] opacity-0 scale-75'
                            }`}
                          >
                            ✓
                          </span>
                        </div>
                        <div className="text-lg font-bold leading-snug mt-1">{lesson}</div>
                        <div className="text-xs text-[#6c6c70] dark:text-[#a1a1a6] flex-1">
                          {unit} → {concept}
                        </div>
                        <div className="pt-2.5 border-t border-black/6 dark:border-white/10">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                              selected
                                ? 'bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white'
                                : 'bg-[#f0f2f6] dark:bg-[#2c2c38] text-[#6c6c70] dark:text-[#a1a1a6]'
                            }`}
                          >
                            {qCount} {isAr ? 'سؤال' : 'questions'}
                          </span>
                        </div>
                      </button>
                    );
                  });
                });
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate('concepts')}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isAr ? 'رجوع' : 'Back'}</span>
              </button>
              <button
                type="button"
                disabled={!canNavigateTo.counts}
                onClick={() => onNavigate('counts')}
                className="px-7 py-2.5 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-sm font-bold shadow-lg flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <span>{isAr ? 'التالي' : 'Continue'}</span>
                {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCENE 4: COUNTS & OPTIONS ==================== */}
        {activeScene === 'counts' && (
          <div className="space-y-5">
            {/* Summary + New Variables Quick Controls (Edition Mode, Models Count, Presets) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold shadow-2xs">
                <span>📊</span>
                <span>
                  {selectedCountsStats.uCount} {isAr ? 'مصادر' : 'Source'} · {selectedCountsStats.lCount}{' '}
                  {isAr ? 'دروس' : 'lessons'} · {totalAvailable} {isAr ? 'سؤال متاح' : 'available'}
                </span>
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ editionMode: 'exam' })}
                    className={`px-3 py-1 rounded-full font-bold transition cursor-pointer ${
                      !isRevision ? 'bg-[#007aff] text-white' : 'text-[#6c6c70]'
                    }`}
                  >
                    {isAr ? 'امتحان' : 'Exam'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ editionMode: 'revision' })}
                    className={`px-3 py-1 rounded-full font-bold transition cursor-pointer ${
                      isRevision ? 'bg-[#34c759] text-white' : 'text-[#6c6c70]'
                    }`}
                  >
                    {isAr ? 'مراجعة' : 'Revision'}
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold">
                  <span>{isAr ? 'النماذج:' : 'Models:'}</span>
                  {[1, 2, 3, 4].map((n) => {
                    const locked = n > (permissions.maxModels || 4);
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={locked}
                        onClick={() => onUpdateSettings({ modelsCount: n })}
                        className={`w-6 h-6 rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-30 ${
                          settings.modelsCount === n
                            ? 'bg-[#007aff] text-white'
                            : 'bg-[#f0f2f6] dark:bg-[#2c2c38]'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Custom Questions Toggle + Presets */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-sm font-semibold">
                  ✏️ {isAr ? 'تضمين أسئلتي المخصصة' : 'Include My Custom Questions'}
                </span>
                <button
                  type="button"
                  disabled={Boolean(user.isDemo) || !permissions.allowCustomQuestions}
                  onClick={() => onToggleCustom(!includeCustom)}
                  aria-label="Toggle custom questions"
                  className={`relative w-12 h-7 rounded-full transition cursor-pointer disabled:opacity-40 ${
                    includeCustom
                      ? 'bg-gradient-to-r from-[#007aff] to-[#5856d6]'
                      : 'bg-[#e5e7eb] dark:bg-[#2c2c38]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      includeCustom ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-bold ${
                    customQuestions.length > 0
                      ? 'bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white'
                      : 'bg-[#f0f2f6] dark:bg-[#2c2c38] text-[#6c6c70]'
                  }`}
                >
                  {customQuestions.length} {isAr ? 'سؤال' : 'questions'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['quick', 'monthly', 'midterm', 'final'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="px-3 py-1 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold capitalize transition cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onResetCounts}
                  className="px-3 py-1 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white text-xs font-semibold transition cursor-pointer"
                >
                  {isAr ? 'تصفير' : 'Reset'}
                </button>
              </div>
            </div>

            {/* Classic Count Cards Grid (supports ALL 16 question types dynamically!) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {QUESTION_TYPE_ORDER.filter((type) => (available[type] || 0) > 0).map((type) => {
                const max = available[type] || 0;
                const val = Math.min(counts[type] || 0, max);
                const pct = max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0;
                return (
                  <div
                    key={type}
                    className="rounded-xl p-4 bg-white dark:bg-[#1c1c24] border-2 border-black/6 dark:border-white/10 hover:border-[#409cff] transition space-y-2.5"
                  >
                    <div className="flex items-center gap-2 font-semibold text-xs sm:text-sm">
                      <span className="w-8 h-8 rounded-lg bg-[#f0f2f6] dark:bg-[#2c2c38] flex items-center justify-center shrink-0">
                        {TYPE_ICONS[type]}
                      </span>
                      <span className="leading-snug">{QUESTION_TYPE_LABELS[type]}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        dir="ltr"
                        min={0}
                        max={max}
                        value={val}
                        onChange={(e) => onChangeCount(type, Number(e.target.value))}
                        className="flex-1 accent-[#007aff] cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={max}
                        value={val}
                        onChange={(e) => onChangeCount(type, Math.max(0, Math.min(max, Number(e.target.value) || 0)))}
                        className="w-14 py-1 text-center font-bold text-sm rounded-lg border-2 border-black/10 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f]"
                      />
                    </div>
                    <div className="text-[11px] text-[#aeaeb2] text-end font-semibold">
                      Max: {max}
                    </div>
                    <div className="h-1 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#007aff] to-[#5856d6] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Classic Total Progress Bar */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 shadow-sm flex flex-wrap items-center gap-4">
              <div className="text-sm font-medium text-[#6c6c70]">
                {isAr ? 'الإجمالي:' : 'Total:'}{' '}
                <strong className="text-xl text-[#007aff]">{totalSelected}</strong>
              </div>
              <div className="text-sm font-medium text-[#6c6c70]">
                {isAr ? 'المتاح:' : 'Available:'}{' '}
                <strong className="text-xl text-[#1c1c1e] dark:text-white">{totalAvailable}</strong>
              </div>
              {maxQuestions !== null && (
                <div className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-300">
                  {isAr ? `حد الباقة: ${maxQuestions} سؤال` : `Plan Limit: ${maxQuestions} max`}
                </div>
              )}
              <div className="flex-1 min-w-[140px] h-2 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    progressPct > 80
                      ? 'bg-gradient-to-r from-[#ff6b6b] to-[#ee5a24]'
                      : progressPct > 60
                      ? 'bg-gradient-to-r from-[#ffcc00] to-[#ff9500]'
                      : 'bg-gradient-to-r from-[#007aff] to-[#5856d6]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Classic PDF Options */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 space-y-1.5">
                <label className="text-xs font-semibold text-[#6c6c70]">
                  {isAr ? 'عنوان الامتحان' : 'Exam Title'}
                </label>
                <input
                  type="text"
                  value={settings.title}
                  onChange={(e) => onUpdateSettings({ title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                />
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 space-y-1.5">
                <label className="text-xs font-semibold text-[#6c6c70]">
                  {isAr ? 'العنوان الفرعي (اختياري)' : 'Subtitle (optional)'}
                </label>
                <input
                  type="text"
                  value={settings.subtitle}
                  onChange={(e) => onUpdateSettings({ subtitle: e.target.value })}
                  placeholder={isAr ? 'مثال: امتحان الشهر الأول' : 'Enter subtitle for PDF'}
                  className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                />
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 space-y-2">
                <label className="text-xs font-semibold text-[#6c6c70] block">
                  {isAr ? 'الشعار (اختياري)' : 'Logo (optional)'}
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isAr ? 'رفع شعار' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          onUpdateSettings({ logoData: reader.result as string });
                          pushToast(isAr ? 'تم رفع الشعار.' : 'Logo uploaded.');
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {settings.logoData && (
                    <>
                      <img
                        src={settings.logoData}
                        alt="Logo"
                        className="h-9 rounded-lg border border-black/10 bg-white p-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ logoData: null })}
                        className="px-2.5 py-1 rounded-full bg-[#ff6b6b]/15 text-[#ff6b6b] text-xs font-semibold cursor-pointer"
                      >
                        {isAr ? 'حذف' : 'Remove'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isAr ? 'رجوع' : 'Back'}</span>
              </button>
              <button
                type="button"
                onClick={onGenerate}
                className="px-8 py-3 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-base font-bold shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <span>▶</span>
                <span>{isAr ? 'توليد ومعاينة الامتحان' : 'Generate & Preview'}</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCENE 5: PREVIEW & EXPORT ==================== */}
        {activeScene === 'preview' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold shadow-2xs">
                <span>📝</span>
                <span>
                  {currentModel.questions.length} {isAr ? 'سؤال جاهز' : 'questions generated'}
                </span>
              </span>
              {models.length > 1 && (
                <div dir="ltr" className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10">
                  {models.map((m, idx) => (
                    <button
                      key={m.modelLabel}
                      type="button"
                      onClick={() => setActiveModelIdx(idx)}
                      className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition ${
                        safeModelIdx === idx ? 'bg-[#007aff] text-white' : 'text-[#6c6c70]'
                      }`}
                    >
                      {m.modelLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Classic PDF Controls Bar */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span>{isAr ? 'حجم الخط:' : 'Font Size'}</span>
                <input
                  type="range"
                  dir="ltr"
                  min={8}
                  max={14}
                  step={0.5}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                  className="w-24 accent-[#007aff]"
                />
                <span className="px-2 py-0.5 rounded-lg bg-[#f0f2f6] dark:bg-[#2c2c38] font-mono font-bold">
                  {settings.fontSize}
                </span>
              </div>

              <select
                value={settings.pdfStyle}
                onChange={(e) => onUpdateSettings({ pdfStyle: e.target.value as ExamSettings['pdfStyle'] })}
                className="px-3 py-1.5 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] text-xs font-semibold"
              >
                {PDF_STYLE_OPTIONS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {isAr ? st.nameAr : st.name}
                  </option>
                ))}
              </select>

              <select
                value={settings.maxPages ?? ''}
                onChange={(e) =>
                  onUpdateSettings({ maxPages: e.target.value ? Number(e.target.value) : null })
                }
                className="px-3 py-1.5 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] text-xs font-semibold"
              >
                <option value="">{isAr ? 'الصفحات: تلقائي' : 'Pages: Auto'}</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {isAr ? `حد أقصى ${n}` : `Max ${n}p`}
                  </option>
                ))}
              </select>

              {!answerKeyBlockedByPlan && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ showAnswersInPreview: !settings.showAnswersInPreview })
                  }
                  className="px-3 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  {settings.showAnswersInPreview ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إخفاء الإجابات' : 'Hide Answers'}</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إظهار الإجابات' : 'Show Answers'}</span>
                    </>
                  )}
                </button>
              )}

              <div className="flex-1" />

              <button
                type="button"
                onClick={handleOpenManualPicker}
                className="px-4 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{isAr ? 'اختيار يدوي' : 'Manual Choose'}</span>
              </button>
            </div>

            {/* Classic Preview Panel */}
            <div
              dir="ltr"
              className="rounded-[20px] p-5 sm:p-7 bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 shadow-sm max-h-[580px] overflow-y-auto space-y-6 text-left"
              style={{ fontSize: `${settings.fontSize}pt` }}
            >
              {currentModel.questions.length === 0 ? (
                <div className="py-12 text-center text-[#6c6c70]">
                  {isAr ? 'لا توجد أسئلة بعد.' : 'No questions generated yet.'}
                </div>
              ) : (
                QUESTION_TYPE_ORDER.map((type) => {
                  const qs = groupedPreview.get(type) || [];
                  if (qs.length === 0) return null;
                  return (
                    <section key={type} className="space-y-3">
                      <h2 className="text-lg font-extrabold text-[#007aff] pb-1.5 border-b-2 border-[#f0f2f6] dark:border-[#2c2c38]">
                        {TYPE_ICONS[type]} {QUESTION_TYPE_LABELS[type]}
                      </h2>
                      <div className="space-y-3">
                        {qs.map((q, i) => (
                          <div
                            key={`${q.id}_${i}`}
                            className="p-4 rounded-xl bg-[#f5f7fa] dark:bg-[#0a0a0f] border-l-4 border-[#007aff] space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold leading-relaxed">
                                {i + 1}. <ClassicRichText text={q.question} />
                                {q.type === '√ or X' ? ' (......)' : ''}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleSwapQuestion(q)}
                                  title="Replace"
                                  className="p-1.5 rounded-lg bg-white dark:bg-[#1c1c24] text-[#6c6c70] hover:text-[#007aff] cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuestion(q.id)}
                                  title="Delete"
                                  className="p-1.5 rounded-lg bg-white dark:bg-[#1c1c24] text-[#6c6c70] hover:text-[#ff6b6b] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="text-[11px] text-[#aeaeb2] flex flex-wrap gap-2">
                              {q.meta && (
                                <span>
                                  {q.meta.unit} → {q.meta.concept} → {q.meta.lesson}
                                </span>
                              )}
                              {q.source === 'custom' && (
                                <span className="text-[#34c759] font-semibold">(Custom)</span>
                              )}
                            </div>

                            {q.image && (
                              <img
                                src={q.image}
                                alt="Question visual"
                                className="max-h-52 rounded-lg border border-black/10 my-2"
                              />
                            )}

                            {q.options && q.options.length > 0 && (
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-[#6c6c70] dark:text-[#a1a1a6]">
                                {q.options.map((opt, oi) => (
                                  <li key={oi}>
                                    {q.type === 'Choose all' ? '☐ ' : ''}
                                    <strong>{String.fromCharCode(65 + oi)}.</strong> {opt}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {settings.showAnswersInPreview && !answerKeyBlockedByPlan && (
                              <div className="pt-2 mt-2 border-t border-dashed border-black/10 dark:border-white/10 flex flex-wrap items-center gap-2 text-xs">
                                <strong className="text-[#34c759]">Answer:</strong>
                                {q.type === 'Compare' ? (
                                  <div className="w-full">
                                    <CompareAnswerTable answer={q.answer || ''} question={q.question} />
                                  </div>
                                ) : (
                                  <span className="font-semibold">{q.answer || 'N/A'}</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQ(q);
                                    setEditAnswerDraft(q.answer || '');
                                  }}
                                  className="px-2.5 py-0.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-[11px] font-semibold cursor-pointer transition"
                                >
                                  ✎ Edit
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })
              )}
            </div>

            {/* Classic Export Buttons Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate('counts')}
                className="px-5 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isAr ? 'رجوع' : 'Back'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={currentModel.questions.length === 0}
                  onClick={() => setPdfModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition"
                >
                  <Eye className="w-4 h-4" />
                  <span>{isAr ? 'معاينة PDF' : 'Preview PDF'}</span>
                </button>

                <button
                  type="button"
                  disabled={busyKey !== null || currentModel.questions.length === 0 || wordBlockedByPlan}
                  onClick={() =>
                    runClassicExport('docx_exam', () => exportToDocx(models, settings, 'exam'), 'DOCX')
                  }
                  className="px-4 py-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition"
                >
                  {wordBlockedByPlan ? <Lock className="w-3.5 h-3.5" /> : <FileText className="w-4 h-4" />}
                  <span>DOCX</span>
                </button>

                <button
                  type="button"
                  disabled={busyKey !== null || currentModel.questions.length === 0 || pptxBlockedByPlan}
                  onClick={() => runClassicExport('pptx', () => exportToPptx(models, settings), 'PPTX')}
                  className="px-4 py-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition"
                >
                  {pptxBlockedByPlan ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Presentation className="w-4 h-4" />
                  )}
                  <span>PPTX</span>
                </button>

                <button
                  type="button"
                  disabled={busyKey !== null || currentModel.questions.length === 0 || pdfBlockedByPlan}
                  onClick={() =>
                    runClassicExport('pdf_exam', () => exportToPdf(models, settings, 'exam'), 'Exam PDF')
                  }
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-xs sm:text-sm font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <FileText className="w-4 h-4" />
                  <span>{isAr ? 'امتحان PDF' : 'Exam PDF'}</span>
                </button>

                {!answerKeyBlockedByPlan && (
                  <>
                    <button
                      type="button"
                      disabled={busyKey !== null || currentModel.questions.length === 0 || pdfBlockedByPlan}
                      onClick={() =>
                        runClassicExport(
                          'pdf_combined',
                          () => exportToPdf(models, settings, 'combined'),
                          'Exam + Answers'
                        )
                      }
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-[#34c759] to-[#28a745] text-white text-xs sm:text-sm font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <FileArchive className="w-4 h-4" />
                      <span>{isAr ? 'امتحان + إجابات' : 'Exam + Answers'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey !== null || currentModel.questions.length === 0 || pdfBlockedByPlan}
                      onClick={() =>
                        runClassicExport(
                          'pdf_answer',
                          () => exportToPdf(models, settings, 'answer'),
                          'Answer Key'
                        )
                      }
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-[#ff9500] to-[#ff6b6b] text-white text-xs sm:text-sm font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Key className="w-4 h-4" />
                      <span>{isAr ? 'نموذج الإجابة' : 'Answer Key'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SCENE 6: CUSTOM QUESTIONS ==================== */}
        {activeScene === 'custom' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <span className="px-3.5 py-1 rounded-full bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 text-xs font-semibold">
                {isAr ? 'الإجمالي:' : 'Total:'}{' '}
                <strong className="text-[#007aff]">{customQuestions.length}</strong>
              </span>
            </div>

            <div className="rounded-[20px] p-5 bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 shadow-sm space-y-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#007aff]" />
                <span>
                  {cqEditIdx !== null
                    ? isAr
                      ? 'تعديل سؤال مخصص'
                      : 'Edit Custom Question'
                    : isAr
                    ? 'إضافة سؤال جديد'
                    : 'Add New Question'}
                </span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'النوع' : 'Type'}
                  </label>
                  <select
                    value={cqType}
                    onChange={(e) => {
                      const next = e.target.value as QuestionType;
                      setCqType(next);
                      setCqAnswer('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  >
                    {QUESTION_TYPE_ORDER.map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'الصعوبة' : 'Difficulty'}
                  </label>
                  <select
                    value={cqDifficulty}
                    onChange={(e) => setCqDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'الوحدة (اختياري)' : 'Unit (optional)'}
                  </label>
                  <input
                    type="text"
                    value={cqUnit}
                    onChange={(e) => setCqUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'الفصل / المفهوم' : 'Concept (optional)'}
                  </label>
                  <input
                    type="text"
                    value={cqConcept}
                    onChange={(e) => setCqConcept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                  {isAr ? 'نص السؤال *' : 'Question Text *'}
                </label>
                <textarea
                  rows={2}
                  value={cqText}
                  onChange={(e) => setCqText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                />
              </div>

              {cqType === '√ or X' ? (
                <div className="flex gap-3">
                  {(['√', 'X'] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCqAnswer(val)}
                      className={`flex-1 py-3 rounded-xl border-2 font-bold text-sm cursor-pointer transition ${
                        cqAnswer === val
                          ? 'border-[#007aff] bg-[#007aff]/10 text-[#007aff]'
                          : 'border-black/8 dark:border-white/10'
                      }`}
                    >
                      {val === '√' ? '✓ True (√)' : '✗ False (X)'}
                    </button>
                  ))}
                </div>
              ) : cqType === 'choose' || cqType === 'Choose all' ? (
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase">
                    {isAr ? 'الاختيارات (حدد الصحيح)' : 'Options (mark correct)'}
                  </label>
                  {cqOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] flex items-center justify-center text-xs font-bold">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setCqOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))
                        }
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        className="flex-1 px-3 py-1.5 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                      />
                      {cqType === 'Choose all' ? (
                        <input
                          type="checkbox"
                          checked={cqMultiIdxs.includes(idx)}
                          onChange={() =>
                            setCqMultiIdxs((prev) =>
                              prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                            )
                          }
                          className="w-4 h-4 accent-[#007aff]"
                        />
                      ) : (
                        <input
                          type="radio"
                          name="classicCorrectOpt"
                          checked={cqSingleIdx === idx}
                          onChange={() => setCqSingleIdx(idx)}
                          className="w-4 h-4 accent-[#007aff]"
                        />
                      )}
                      {cqOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setCqOptions((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#ff6b6b] font-bold px-1.5 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCqOptions((prev) => [...prev, ''])}
                    className="px-3.5 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold cursor-pointer"
                  >
                    + {isAr ? 'إضافة اختيار' : 'Add Option'}
                  </button>
                </div>
              ) : cqType === 'Compare' ? (
                <CompareTableEditor
                  value={cqAnswer}
                  question={cqText}
                  onChange={setCqAnswer}
                  lang={lang}
                />
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'الإجابة الصحيحة *' : 'Correct Answer *'}
                  </label>
                  <input
                    type="text"
                    value={cqAnswer}
                    onChange={(e) => setCqAnswer(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  />
                </div>
              )}

              {cqType === 'Look and answer' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#6c6c70] uppercase mb-1">
                    {isAr ? 'رابط الصورة' : 'Image URL'}
                  </label>
                  <input
                    type="text"
                    value={cqImage}
                    onChange={(e) => setCqImage(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetCustomForm}
                  className="px-5 py-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold cursor-pointer"
                >
                  {isAr ? 'مسح' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="px-6 py-2 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-xs font-bold shadow cursor-pointer"
                >
                  {cqEditIdx !== null
                    ? isAr
                      ? 'تحديث السؤال'
                      : 'Update Question'
                    : isAr
                    ? 'حفظ السؤال'
                    : 'Save Question'}
                </button>
              </div>
            </div>

            <div className="rounded-[20px] p-4 bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 space-y-2 max-h-[380px] overflow-y-auto">
              {customQuestions.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#6c6c70]">
                  {isAr ? 'لا توجد أسئلة مخصصة بعد.' : 'No custom questions yet.'}
                </div>
              ) : (
                customQuestions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="p-3 rounded-xl hover:bg-[#f5f7fa] dark:hover:bg-[#0a0a0f] border-b border-black/6 dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{q.question}</div>
                      <div className="text-xs text-[#6c6c70]">
                        {QUESTION_TYPE_LABELS[q.type]} · {q.difficulty || 'Easy'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadCustomEdit(q, idx)}
                        className="px-3 py-1 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#007aff] hover:text-white text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomQuestion(idx)}
                        className="px-3 py-1 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] hover:bg-[#ff6b6b] hover:text-white text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <button
                type="button"
                onClick={() => onNavigate('units')}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold cursor-pointer"
              >
                {isAr ? 'رجوع' : 'Back'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleCustom(true);
                  onNavigate('counts');
                }}
                className="px-7 py-2.5 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-sm font-bold shadow cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{isAr ? 'استخدام في الامتحان' : 'Use in Exam'}</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== SCENE 7: HISTORY ==================== */}
        {activeScene === 'history' && (
          <div className="space-y-5">
            <div className="rounded-[20px] p-4 bg-white dark:bg-[#1c1c24] border border-black/8 dark:border-white/10 space-y-2 max-h-[460px] overflow-y-auto">
              {history.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#6c6c70]">
                  {isAr ? 'لا يوجد سجل امتحانات بعد.' : 'No exam history yet.'}
                </div>
              ) : (
                history.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onLoadHistory(entry)}
                    className="w-full text-start p-3.5 rounded-xl hover:bg-[#f0f2f6] dark:hover:bg-[#2c2c38] border-b border-black/6 dark:border-white/10 transition cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[#007aff]">{entry.date}</div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#6c6c70] dark:text-[#a1a1a6]">
                      <span>{entry.models || 1} model(s)</span>
                      <span>{entry.totalQuestions || 0} questions</span>
                      <span>Units: {(entry.units || []).join(', ') || 'N/A'}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('units')}
                className="px-6 py-2.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-sm font-semibold cursor-pointer"
              >
                {isAr ? 'رجوع' : 'Back'}
              </button>
              <button
                type="button"
                disabled={history.length === 0}
                onClick={onClearHistory}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#ff6b6b] to-[#ee5a24] text-white text-sm font-bold shadow disabled:opacity-40 cursor-pointer"
              >
                {isAr ? 'مسح السجل' : 'Clear History'}
              </button>
            </div>
          </div>
        )}

        {/* Classic Footer */}
        <footer className="pt-6 text-center text-xs text-[#aeaeb2]">
          Made by{' '}
          <a
            href="https://www.facebook.com/pptco"
            target="_blank"
            rel="noreferrer"
            className="text-[#007aff] font-semibold hover:underline"
          >
            PPT
          </a>
        </footer>
      </div>

      {/* Classic Manual Question Selection Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setManualOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] rounded-[20px] bg-white dark:bg-[#1c1c24] p-5 sm:p-6 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {isAr ? 'اختيار الأسئلة يدوياً' : 'Manual Question Selection'}
              </h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="p-2 rounded-full bg-[#f0f2f6] dark:bg-[#2c2c38] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={manualSearch}
              onChange={(e) => setManualSearch(e.target.value)}
              placeholder={isAr ? 'بحث في الأسئلة...' : 'Search questions...'}
              className="w-full px-3.5 py-2 rounded-xl border-2 border-black/8 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
            />
            <div className="flex-1 overflow-y-auto border border-black/8 dark:border-white/10 rounded-xl p-2 divide-y divide-black/6 dark:divide-white/10">
              {pool
                .filter((q) => {
                  const s = manualSearch.trim().toLowerCase();
                  return (
                    !s ||
                    q.question.toLowerCase().includes(s) ||
                    (q.answer || '').toLowerCase().includes(s)
                  );
                })
                .map((q) => {
                  const checked = manualSelectedIds.has(q.id);
                  return (
                    <label
                      key={q.id}
                      className="flex items-start gap-2.5 p-2 cursor-pointer hover:bg-[#f5f7fa] dark:hover:bg-[#0a0a0f] rounded-lg"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setManualSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(q.id)) next.delete(q.id);
                            else next.add(q.id);
                            return next;
                          });
                        }}
                        className="mt-1 accent-[#007aff]"
                      />
                      <div className="text-xs space-y-0.5">
                        <div className="font-semibold text-sm">{q.question}</div>
                        <div className="text-[#6c6c70]">
                          {q.type} · {q.meta ? `${q.meta.unit} → ${q.meta.lesson}` : ''}
                        </div>
                      </div>
                    </label>
                  );
                })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-5 py-2 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleApplyManualPicker}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-[#007aff] to-[#5856d6] text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? 'حفظ الاختيار' : 'Save Selection'} ({manualSelectedIds.size})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Answer Edit Modal */}
      {editingQ && (
        <div
          className="fixed inset-0 z-[105] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setEditingQ(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[20px] bg-white dark:bg-[#1c1c24] p-5 shadow-2xl space-y-3"
          >
            <h3 className="font-bold text-base">
              {isAr ? 'تعديل الإجابة النموذجية' : 'Edit Model Answer'}
            </h3>
            {editingQ.type === 'Compare' ? (
              <CompareTableEditor
                value={editAnswerDraft}
                question={editingQ.question}
                onChange={setEditAnswerDraft}
                lang={lang}
              />
            ) : (
              <textarea
                rows={3}
                value={editAnswerDraft}
                onChange={(e) => setEditAnswerDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-black/10 dark:border-white/10 bg-[#f5f7fa] dark:bg-[#0a0a0f] text-sm"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                className="px-4 py-1.5 rounded-full bg-[#e9edf4] dark:bg-[#2c2c38] text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleSaveInlineAnswer}
                className="px-5 py-1.5 rounded-full bg-[#007aff] text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PdfPreviewModal
        lang={lang}
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        models={models}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        allowPdf={!pdfBlockedByPlan}
        allowAnswerKey={!answerKeyBlockedByPlan}
        onVerifyExport={onVerifyExport}
        onNotify={pushToast}
      />

      <PlanComparisonModal
        open={showPlansModal}
        onClose={() => setShowPlansModal(false)}
        lang={lang}
        highlightTier={user.isDemo ? undefined : permissions.planTier}
        showPrices={!user.isDemo}
      />
    </div>
  );
};
