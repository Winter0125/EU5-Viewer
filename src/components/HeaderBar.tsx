import React, { useEffect, useRef } from 'react';
import {
  Flame,
  FlaskConical,
  Globe,
  Globe2,
  Moon,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../shared/types';
import type { UiStrings } from '../lib/i18nUi';

export type MainTab = 'events' | 'situations' | 'disasters' | 'lab';

interface HeaderBarProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  counts: { events: number; situations: number; disasters: number };
  query: string;
  onQueryChange: (q: string) => void;
  language: SupportedLanguage;
  availableLanguages: SupportedLanguage[];
  onLanguageChange: (lang: SupportedLanguage) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  ui: UiStrings;
  activeFilterCount: number;
  mobileFiltersOpen: boolean;
  onToggleMobileFilters: () => void;
  onResetHome: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  onTabChange,
  counts,
  query,
  onQueryChange,
  language,
  availableLanguages,
  onLanguageChange,
  theme,
  onToggleTheme,
  ui,
  activeFilterCount,
  mobileFiltersOpen,
  onToggleMobileFilters,
  onResetHome,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const langs = SUPPORTED_LANGUAGES.filter((l) => availableLanguages.includes(l.code));

  const tabs: Array<{ id: MainTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'events', label: ui.events, count: counts.events, icon: <ScrollText className="h-3.5 w-3.5" /> },
    { id: 'situations', label: ui.situations, count: counts.situations, icon: <Globe2 className="h-3.5 w-3.5" /> },
    { id: 'disasters', label: ui.disasters, count: counts.disasters, icon: <Flame className="h-3.5 w-3.5" /> },
    { id: 'lab', label: ui.lab, icon: <FlaskConical className="h-3.5 w-3.5" /> },
  ];

  const placeholder =
    activeTab === 'events'
      ? ui.searchPlaceholder
      : activeTab === 'situations'
        ? language === 'korean'
          ? '상황 이름, 영문명, ID, 초성, 국가 검색... (/)'
          : 'Search situations by name, ID, country... (/)'
        : activeTab === 'disasters'
          ? language === 'korean'
            ? '재앙 이름, 영문명, ID, 초성, 국가 검색... (/)'
            : 'Search disasters by name, ID, country... (/)'
          : language === 'korean'
            ? '실험실 내 이벤트 이름, ID, 초성 필터링... (/)'
            : 'Filter tracked events by name or ID... (/)';

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2.5 border-b border-neutral-200/80 bg-white/95 px-3.5 backdrop-blur-md dark:border-neutral-800/90 dark:bg-neutral-900/95">
      {/* Brand */}
      <button
        type="button"
        onClick={onResetHome}
        className="flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800/70"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-900 text-xs font-bold tracking-tight text-white dark:bg-neutral-100 dark:text-neutral-950">
          V
        </div>
        <span className="hidden text-sm font-semibold tracking-tight text-neutral-900 md:inline dark:text-neutral-100">
          EU5 Viewer
        </span>
      </button>

      {/* Main Navigation Tabs: Events / Situations / Disasters */}
      <nav
        aria-label="Main sections"
        className="flex shrink-0 items-center rounded-lg border border-neutral-200/80 bg-neutral-100/75 p-0.5 dark:border-neutral-800 dark:bg-neutral-950/80"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                active
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-neutral-50'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <span className={active ? 'opacity-100' : 'opacity-60'}>{tab.icon}</span>
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`hidden rounded px-1 py-0.25 font-mono text-[10px] sm:inline ${
                    active
                      ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300'
                      : 'text-neutral-400 dark:text-neutral-500'
                  }`}
                >
                  {tab.count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mobile filter button (only on Events tab) */}
      {activeTab === 'events' && (
        <button
          type="button"
          onClick={onToggleMobileFilters}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium lg:hidden ${
            mobileFiltersOpen || activeFilterCount > 0
              ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
              : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{ui.filters}</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-white/20 px-1.5 text-[10px]">{activeFilterCount}</span>
          )}
        </button>
      )}

      {/* Global instant search */}
      <div className="relative min-w-0 flex-1 max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50/70 pl-9 pr-8 text-sm text-neutral-900 placeholder:text-neutral-400 transition-all focus:border-neutral-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-neutral-950/70 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:border-neutral-600 dark:focus:bg-neutral-950"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:bg-neutral-200/70 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Right actions: Language & Theme */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <div className="relative flex items-center">
          <Globe className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-neutral-400" />
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
            aria-label="Language"
            className="h-8 appearance-none rounded-lg border border-neutral-200 bg-white pl-8 pr-6 text-xs font-medium text-neutral-700 transition-colors hover:border-neutral-300 focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:border-neutral-700"
          >
            {langs.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
