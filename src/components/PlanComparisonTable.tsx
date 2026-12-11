import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown, Leaf, Shield, Sparkles, X } from 'lucide-react';
import { PlanTier } from '../types/admin';

interface PlanComparisonTableProps {
  lang: 'ar' | 'en';
  highlightTier?: PlanTier;
  showPrices?: boolean;
}

type CompareTierId = 'eco' | 'basic' | 'plus' | 'ultra';

interface ComparisonRow {
  id: string;
  labelAr: string;
  labelEn: string;
  eco: boolean | { ar: string; en: string };
  basic: boolean | { ar: string; en: string };
  plus: boolean | { ar: string; en: string };
  ultra: boolean | { ar: string; en: string };
}

const ROWS: ComparisonRow[] = [
  {
    id: 'exam_limit',
    labelAr: 'الحد الأقصى لأسئلة الامتحان',
    labelEn: 'Max Questions / Exam',
    eco: { ar: '20 سؤال', en: '20 Questions' },
    basic: { ar: '25 سؤال', en: '25 Questions' },
    plus: { ar: '40 سؤال', en: '40 Questions' },
    ultra: { ar: '80 سؤال', en: '80 Questions' },
  },
  {
    id: 'rev_limit',
    labelAr: 'الحد الأقصى لأسئلة المراجعة',
    labelEn: 'Max Questions / Revision',
    eco: { ar: '20 سؤال', en: '20 Questions' },
    basic: { ar: '25 سؤال', en: '25 Questions' },
    plus: { ar: '80 سؤال', en: '80 Questions' },
    ultra: { ar: '300 سؤال', en: '300 Questions' },
  },
  {
    id: 'pdf',
    labelAr: 'تصدير PDF للامتحان',
    labelEn: 'PDF Exam Export',
    eco: true,
    basic: true,
    plus: true,
    ultra: true,
  },
  {
    id: 'answer_key',
    labelAr: 'نموذج الإجابة (Answer Key)',
    labelEn: 'Model Answer Key',
    eco: false,
    basic: true,
    plus: true,
    ultra: true,
  },
  {
    id: 'word',
    labelAr: 'تصدير ملفات Word (.docx)',
    labelEn: 'Word Export (.docx)',
    eco: false,
    basic: false,
    plus: true,
    ultra: true,
  },
  {
    id: 'pptx',
    labelAr: 'تصدير عروض PowerPoint (.pptx)',
    labelEn: 'PowerPoint Export (.pptx)',
    eco: false,
    basic: false,
    plus: false,
    ultra: true,
  },
  {
    id: 'edit_qs',
    labelAr: 'تعديل الأسئلة داخل المعاينة',
    labelEn: 'Edit Questions Inline',
    eco: true,
    basic: true,
    plus: true,
    ultra: true,
  },
  {
    id: 'custom_qs',
    labelAr: 'إضافة أسئلة خاصة (أسئلتي)',
    labelEn: 'Add Custom Questions (My Qs)',
    eco: false,
    basic: false,
    plus: false,
    ultra: true,
  },
  {
    id: 'history',
    labelAr: 'سجل الامتحانات السابقة (History)',
    labelEn: 'Exam History Archive',
    eco: false,
    basic: false,
    plus: true,
    ultra: true,
  },
  {
    id: 'models',
    labelAr: 'النماذج العشوائية',
    labelEn: 'Shuffled Exam Models',
    eco: { ar: 'نموذج واحد فقط', en: '1 Model Only' },
    basic: { ar: 'حتى نموذجين (A - B)', en: 'Up to 2 Models (A - B)' },
    plus: { ar: 'حتى 4 نماذج (A - D)', en: 'Up to 4 Models (A - D)' },
    ultra: { ar: 'حتى 4 نماذج (A - D)', en: 'Up to 4 Models (A - D)' },
  },
];

const TIER_COLUMNS: Array<{
  id: CompareTierId;
  title: string;
  subtitleAr: string;
  subtitleEn: string;
  priceEgp: number;
  icon: React.ComponentType<{ className?: string }>;
  headerClass: string;
  badgeClass: string;
  topAccent: string;
  cellText: string;
}> = [
  {
    id: 'eco',
    title: 'Eco',
    subtitleAr: 'الباقة الاقتصادية',
    subtitleEn: 'Economy Plan',
    priceEgp: 50,
    icon: Leaf,
    headerClass: 'text-teal-700 dark:text-teal-300',
    badgeClass: 'bg-teal-500/12 border-teal-500/30 text-teal-700 dark:text-teal-300',
    topAccent: 'border-t-4 border-t-teal-500',
    cellText: 'text-teal-700 dark:text-teal-300 font-bold',
  },
  {
    id: 'basic',
    title: 'Basic',
    subtitleAr: 'الباقة الأساسية',
    subtitleEn: 'Starter Plan',
    priceEgp: 100,
    icon: Shield,
    headerClass: 'text-sky-700 dark:text-sky-300',
    badgeClass: 'bg-sky-500/12 border-sky-500/30 text-sky-700 dark:text-sky-300',
    topAccent: 'border-t-4 border-t-sky-500',
    cellText: 'text-sky-700 dark:text-sky-300 font-bold',
  },
  {
    id: 'plus',
    title: 'Plus',
    subtitleAr: 'الباقة المتكاملة',
    subtitleEn: 'Standard Plan',
    priceEgp: 200,
    icon: Sparkles,
    headerClass: 'text-violet-700 dark:text-violet-300',
    badgeClass: 'bg-violet-500/12 border-violet-500/30 text-violet-700 dark:text-violet-300',
    topAccent: 'border-t-4 border-t-violet-500',
    cellText: 'text-violet-700 dark:text-violet-300 font-bold',
  },
  {
    id: 'ultra',
    title: 'Ultra',
    subtitleAr: 'الباقة الاحترافية',
    subtitleEn: 'Pro Plan',
    priceEgp: 300,
    icon: Crown,
    headerClass: 'text-emerald-700 dark:text-emerald-300',
    badgeClass: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    topAccent: 'border-t-4 border-t-emerald-500',
    cellText: 'text-emerald-700 dark:text-emerald-300 font-bold',
  },
];

export const PlanComparisonTable: React.FC<PlanComparisonTableProps> = ({
  lang,
  highlightTier,
  showPrices = false,
}) => {
  const isAr = lang === 'ar';
  const [mobileTierFilter, setMobileTierFilter] = useState<'all' | CompareTierId>('all');

  const renderCell = (
    value: boolean | { ar: string; en: string },
    col: (typeof TIER_COLUMNS)[number]
  ) => {
    if (typeof value === 'boolean') {
      return value ? (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
        </span>
      ) : (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-500/10 text-rose-500 dark:text-rose-400">
          <X className="w-3.5 h-3.5 stroke-[2.2]" />
        </span>
      );
    }

    return <span className={`text-xs ${col.cellText}`}>{isAr ? value.ar : value.en}</span>;
  };

  const visibleMobileColumns =
    mobileTierFilter === 'all'
      ? TIER_COLUMNS
      : TIER_COLUMNS.filter((c) => c.id === mobileTierFilter);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] overflow-hidden"
    >
      {/* Mobile Full-Width Cards Layout (< md) so nothing is ever cut off horizontally */}
      <div className="md:hidden p-3 space-y-3">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080D1A] text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMobileTierFilter('all')}
            className={`py-1.5 px-1 rounded-lg text-center transition cursor-pointer ${
              mobileTierFilter === 'all'
                ? 'bg-[#0070D1] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isAr ? 'الكل' : 'All'}
          </button>
          {TIER_COLUMNS.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileTierFilter(col.id)}
              className={`py-1.5 px-1 rounded-lg text-center transition cursor-pointer ${
                mobileTierFilter === col.id
                  ? 'bg-[#0070D1] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {col.title}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleMobileColumns.map((col) => {
            const Icon = col.icon;
            const isCurrent = highlightTier === col.id;
            return (
              <div
                key={col.id}
                className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080D1A] overflow-hidden ${col.topAccent} ${
                  isCurrent ? 'ring-2 ring-[#0070D1]' : ''
                }`}
              >
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-black ${col.badgeClass}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{col.title}</span>
                    </div>
                    <div>
                      <div className={`text-xs font-extrabold ${col.headerClass}`}>
                        {isAr ? col.subtitleAr : col.subtitleEn}
                      </div>
                      {isCurrent && (
                        <span className="inline-block mt-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#0070D1] text-white">
                          {isAr ? 'باقتك الحالية' : 'Current Plan'}
                        </span>
                      )}
                    </div>
                  </div>

                  {showPrices && (
                    <div className="text-end rounded-xl bg-slate-200/70 dark:bg-white/10 px-2.5 py-1">
                      <div className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                        {isAr ? `${col.priceEgp} جنيه` : `${col.priceEgp} EGP`}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {isAr ? 'للترم / للمرحلة' : 'Term / Grade'}
                      </div>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {ROWS.map((row) => (
                    <div
                      key={row.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="font-semibold text-slate-700 dark:text-slate-200 leading-snug">
                        {isAr ? row.labelAr : row.labelEn}
                      </span>
                      <span className="shrink-0 text-end">{renderCell(row[col.id], col)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop Full 5-Column Comparison Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b-2 border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-[#080D1A]">
              <th className="py-4 px-4 text-start font-extrabold text-sm text-slate-800 dark:text-slate-100 w-[28%]">
                {isAr ? 'المميزات والحدود' : 'Features & Limits'}
              </th>
              {TIER_COLUMNS.map((col) => {
                const Icon = col.icon;
                const isCurrent = highlightTier === col.id;
                return (
                  <th
                    key={col.id}
                    className={`py-4 px-2.5 text-center w-[18%] ${col.topAccent} ${
                      isCurrent ? 'bg-[#0070D1]/10 dark:bg-[#0070D1]/15' : ''
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1.5">
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-sm font-black shadow-2xs ${col.badgeClass}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{col.title}</span>
                      </div>
                      <span className={`text-[11px] font-bold ${col.headerClass}`}>
                        {isAr ? col.subtitleAr : col.subtitleEn}
                      </span>
                      {showPrices && (
                        <div className="mt-0.5 inline-flex flex-col items-center rounded-lg bg-slate-200/70 dark:bg-white/10 px-2.5 py-1">
                          <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                            {isAr ? `${col.priceEgp} جنيه` : `${col.priceEgp} EGP`}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {isAr ? 'للترم / للمرحلة' : 'Term / Grade'}
                          </span>
                        </div>
                      )}
                      {isCurrent && (
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#0070D1] text-white">
                          {isAr ? 'باقتك الحالية' : 'Current Plan'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {ROWS.map((row) => (
              <tr
                key={row.id}
                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-200">
                  {isAr ? row.labelAr : row.labelEn}
                </td>
                {TIER_COLUMNS.map((col) => {
                  const isCurrent = highlightTier === col.id;
                  return (
                    <td
                      key={col.id}
                      className={`py-3 px-2.5 text-center ${
                        isCurrent ? 'bg-[#0070D1]/[0.04] dark:bg-[#0070D1]/[0.08]' : ''
                      }`}
                    >
                      {renderCell(row[col.id], col)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showPrices && (
        <div className="px-4 py-2.5 bg-[#0070D1]/8 dark:bg-[#0070D1]/15 border-t border-slate-200 dark:border-slate-800 text-xs font-bold text-[#0070D1] dark:text-sky-300 text-center">
          {isAr
            ? 'ملاحظة: الأسعار الموضحة هي أسعار الاشتراك للترم الواحد وللمرحلة الدراسية الواحدة فقط.'
            : 'Note: Listed prices apply to one academic term for a single grade level.'}
        </div>
      )}
    </div>
  );
};

interface PlanComparisonModalProps {
  open: boolean;
  onClose: () => void;
  lang: 'ar' | 'en';
  highlightTier?: PlanTier;
  showPrices?: boolean;
}

export const PlanComparisonModal: React.FC<PlanComparisonModalProps> = ({
  open,
  onClose,
  lang,
  highlightTier,
  showPrices = false,
}) => {
  if (!open || typeof document === 'undefined') return null;
  const isAr = lang === 'ar';

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/10 shadow-2xl p-3.5 sm:p-6 space-y-3.5 sm:space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-900 dark:text-white">
              {isAr
                ? 'مقارنة الباقات (Eco · Basic · Plus · Ultra)'
                : 'Plans Comparison (Eco · Basic · Plus · Ultra)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'تعرف على صلاحيات وحدود كل باقة لاختيار الأنسب لعملك.'
                : 'Compare features and question limits across Eco, Basic, Plus, and Ultra plans.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <PlanComparisonTable lang={lang} highlightTier={highlightTier} showPrices={showPrices} />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
          {highlightTier === 'custom' ? (
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              {isAr
                ? 'حسابك مضبوط على باقة مخصصة (Custom) بصلاحيات خاصة من الإدارة.'
                : 'Your account uses a Custom plan configured by the administrator.'}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#005EB0] text-white font-semibold cursor-pointer"
          >
            {isAr ? 'تم' : 'Done'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
