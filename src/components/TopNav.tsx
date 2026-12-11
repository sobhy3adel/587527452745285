import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Globe, GraduationCap, HelpCircle, History, Layers, Lock, LogOut, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { tr } from '../i18n/translations';
import { GRADE_CONFIGS, GradeId, PPT_LOGO_URL, SceneId, UiLang, UserSession, isPrepGrade } from '../types/exam';
import { soundFx } from '../utils/soundFx';
import { PlanComparisonModal } from './PlanComparisonTable';

interface TopNavProps {
  lang: UiLang;
  onToggleLang: () => void;
  onSwitchToClassic?: () => void;
  onOpenHelp?: () => void;
  activeScene: SceneId;
  onNavigate: (scene: SceneId) => void;
  canNavigateTo: Record<SceneId, boolean>;
  user: UserSession;
  onSwitchGrade: (grade: GradeId) => void;
  switchingGrade?: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: SceneId; labelKey: string }[] = [
  { id: 'units', labelKey: 'navSources' },
  { id: 'concepts', labelKey: 'navChapters' },
  { id: 'lessons', labelKey: 'navLessons' },
  { id: 'counts', labelKey: 'navConfigure' },
  { id: 'preview', labelKey: 'navExport' },
  { id: 'custom', labelKey: 'navMyQs' },
  { id: 'history', labelKey: 'navHistory' },
];

export const TopNav: React.FC<TopNavProps> = ({
  lang,
  onToggleLang,
  onSwitchToClassic,
  onOpenHelp,
  activeScene,
  onNavigate,
  canNavigateTo,
  user,
  onSwitchGrade,
  switchingGrade = false,
  darkMode,
  onToggleTheme,
  muted,
  onToggleMute,
  onLogout,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const [showPlansModal, setShowPlansModal] = useState(false);
  const allowedGrades = user.allowedGrades?.length ? user.allowedGrades : ['g4' as GradeId];
  const activeGradeMeta = GRADE_CONFIGS[user.activeGrade] || GRADE_CONFIGS.g4;
  const isPrep = isPrepGrade(user.activeGrade);
  const isAr = lang === 'ar';
  const perms = user.permissions;
  const planTier = perms?.planTier;
  const planLabel = user.isDemo
    ? isAr
      ? 'الباقات'
      : 'Plans'
    : planTier
    ? planTier.toUpperCase()
    : isAr
    ? 'الباقات'
    : 'Plans';

  const isLockedItem = (id: SceneId) => {
    if (Boolean(user.isDemo) && (id === 'custom' || id === 'history')) {
      return true;
    }
    if (!perms) return false;
    if (id === 'custom' && !perms.allowCustomQuestions) return true;
    if (id === 'history' && !perms.allowHistory) return true;
    return false;
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-[#060913]/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/10">
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 min-h-14 sm:h-16 py-2 sm:py-0 flex items-center justify-between gap-2 sm:gap-3">
        {/* Official Program Logo & Wordmark */}
        <button
          type="button"
          onClick={() => {
            soundFx.playTap();
            onNavigate('units');
          }}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070D1] rounded-lg"
        >
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 flex items-center justify-center overflow-hidden shadow-sm">
            {!logoFailed ? (
              <img
                src={PPT_LOGO_URL}
                alt="PPT Logo"
                draggable={false}
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain p-1 select-none"
              />
            ) : (
              <span className="font-display text-xs font-extrabold text-[#0070D1]">PPT</span>
            )}
          </span>
          <span className="hidden md:inline font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            {tr(lang, 'brandName')}
          </span>
        </button>

        {/* Nav links with Morph indicator (Desktop) */}
        <nav className="hidden lg:flex items-center gap-4 overflow-x-auto min-w-0">
          {NAV_ITEMS.map((item) => {
            const isActive = activeScene === item.id;
            const enabled = canNavigateTo[item.id];
            const lockedInDemo = isLockedItem(item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!enabled}
                title={
                  lockedInDemo
                    ? isAr
                      ? 'هذه الميزة غير متاحة في باقتك الحالية'
                      : 'Not included in your current plan'
                    : undefined
                }
                onClick={() => {
                  soundFx.playTap();
                  onNavigate(item.id);
                }}
                className={`relative py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 ${
                  isActive
                    ? 'text-[#0070D1] dark:text-sky-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lockedInDemo && <Lock className="w-3 h-3 shrink-0" />}
                {item.id === 'concepts' && isPrep
                  ? isAr
                    ? 'اليونتات'
                    : 'Units'
                  : tr(lang, item.labelKey)}
                {isActive && (
                  <motion.span
                    layoutId="topNavMorphUnderline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#0070D1] dark:bg-sky-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Compact Grade + Primary Mobile Controls + Full Desktop Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 justify-end">
          {/* Grade Switcher (always visible on row 1, capped cleanly on small phones) */}
          {allowedGrades.length > 1 ? (
            <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-[#0070D1]/10 dark:bg-[#0070D1]/20 border border-[#0070D1]/30 text-xs font-bold text-[#0070D1] dark:text-sky-300 max-w-[140px] sm:max-w-none min-w-0">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <select
                aria-label={isAr ? 'اختر المرحلة' : 'Select Grade'}
                value={user.activeGrade}
                disabled={switchingGrade}
                onChange={(e) => {
                  soundFx.playSelect();
                  onSwitchGrade(e.target.value as GradeId);
                }}
                className="bg-transparent text-xs font-bold text-[#0070D1] dark:text-sky-300 focus:outline-none cursor-pointer disabled:opacity-50 min-w-0 truncate"
              >
                {allowedGrades.map((gId) => {
                  const meta = GRADE_CONFIGS[gId];
                  return (
                    <option key={gId} value={gId} className="bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white">
                      {meta.shortLabel} · {isAr ? meta.labelAr : meta.labelEn}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-[#0070D1]/10 dark:bg-[#0070D1]/20 border border-[#0070D1]/25 text-xs font-bold text-[#0070D1] dark:text-sky-300 whitespace-nowrap max-w-[130px] sm:max-w-none truncate">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{activeGradeMeta.shortLabel} · {isAr ? activeGradeMeta.labelAr : activeGradeMeta.labelEn}</span>
            </span>
          )}

          {/* Desktop-only middle utility controls (moved to scrollable ribbon on < lg mobile) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {onSwitchToClassic && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  onSwitchToClassic();
                }}
                title={
                  isAr
                    ? 'التبديل إلى الواجهة الكلاسيكية (إصدار سبتمبر)'
                    : 'Switch to Classic UI (September Edition)'
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#007aff]/15 to-[#5856d6]/15 hover:from-[#007aff]/25 hover:to-[#5856d6]/25 border border-[#5856d6]/30 text-xs font-bold text-[#007aff] dark:text-sky-300 transition cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'كلاسيك' : 'Classic'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                setShowPlansModal(true);
              }}
              title={
                isAr
                  ? 'عرض مقارنة الباقات (Eco · Basic · Plus · Ultra)'
                  : 'View Plans Comparison (Eco · Basic · Plus · Ultra)'
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 hover:border-[#0070D1] border border-transparent text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
              <span>{planLabel}</span>
            </button>

            <span className="hidden xl:inline text-xs font-medium text-slate-500 dark:text-slate-400 ms-1 truncate max-w-[110px]">
              {user.username}
            </span>

            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onToggleLang();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:border-[#0070D1] border border-transparent text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Switch Language / تغيير اللغة"
            >
              <Globe className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
              <span>{tr(lang, 'langSwitch')}</span>
            </button>
          </div>

          {onOpenHelp && (
            <button
              type="button"
              onClick={() => {
                soundFx.playTap();
                onOpenHelp();
              }}
              title={isAr ? 'المساعد الذكي والذكاء الاصطناعي' : 'AI Assistant & Smart Guide'}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#0070D1]/10 dark:bg-[#0070D1]/20 hover:bg-[#0070D1] hover:text-white text-[#0070D1] dark:text-sky-300 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isAr ? 'المساعد AI' : 'AI Help'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playTap();
              onToggleMute();
            }}
            title={muted ? 'Unmute UI sounds' : 'Mute UI sounds'}
            aria-label={muted ? 'Unmute UI sounds' : 'Mute UI sounds'}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playTap();
              onToggleTheme();
            }}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playTap();
              onLogout();
            }}
            title={lang === 'ar' ? 'تسجيل خروج' : 'Sign out'}
            aria-label="Sign out"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-red-500/10 hover:text-red-500 transition cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Quick Utilities Ribbon (100% scrollable from start to end, zero clipping) */}
      <div className="lg:hidden border-t border-slate-200/70 dark:border-white/10 px-3 pe-6 py-1.5 flex items-center justify-start gap-2 overflow-x-auto touch-pan-x">
        {onSwitchToClassic && (
          <button
            type="button"
            onClick={() => {
              soundFx.playSelect();
              onSwitchToClassic();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#007aff]/15 to-[#5856d6]/15 border border-[#5856d6]/30 text-xs font-bold text-[#007aff] dark:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'كلاسيك' : 'Classic'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            soundFx.playTap();
            setShowPlansModal(true);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
          <span>{planLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundFx.playTap();
            onToggleLang();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#0070D1] dark:text-sky-400" />
          <span>{tr(lang, 'langSwitch')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundFx.playTap();
            onToggleMute();
          }}
          className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{muted ? (isAr ? 'صامت' : 'Muted') : isAr ? 'الصوت' : 'Sound'}</span>
        </button>

        {onOpenHelp && (
          <button
            type="button"
            onClick={() => {
              soundFx.playTap();
              onOpenHelp();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0070D1]/12 text-[#0070D1] dark:text-sky-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{isAr ? 'المساعد والدليل' : 'AI & Guide'}</span>
          </button>
        )}

        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pe-2">
          {user.username}
        </span>
      </div>

      {/* Compact mobile sub-nav (start-aligned scroll + trailing space so last tab is always reachable) */}
      <div className="lg:hidden border-t border-slate-200 dark:border-white/10 px-3 pe-6 py-2 flex items-center justify-start gap-2.5 overflow-x-auto touch-pan-x">
        {NAV_ITEMS.map((item) => {
          const isActive = activeScene === item.id;
          const enabled = canNavigateTo[item.id];
          const lockedInDemo = isLockedItem(item.id);
          return (
            <button
              key={item.id}
              type="button"
              disabled={!enabled}
              onClick={() => {
                soundFx.playTap();
                onNavigate(item.id);
              }}
              className={`relative text-xs font-medium whitespace-nowrap shrink-0 py-1.5 px-2.5 rounded-md transition disabled:opacity-35 flex items-center gap-1 cursor-pointer ${
                isActive ? 'text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobileNavMorphBg"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[#0070D1]"
                />
              )}
              {lockedInDemo && <Lock className="relative z-10 w-3 h-3 shrink-0" />}
              <span className="relative z-10">
                {item.id === 'concepts' && isPrep
                  ? isAr
                    ? 'اليونتات'
                    : 'Units'
                  : tr(lang, item.labelKey)}
              </span>
            </button>
          );
        })}
      </div>

      <PlanComparisonModal
        open={showPlansModal}
        onClose={() => setShowPlansModal(false)}
        lang={lang}
        highlightTier={user.isDemo ? undefined : planTier}
        showPrices={!user.isDemo}
      />
    </header>
  );
};
