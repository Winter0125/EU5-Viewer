import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type {
  EventDetail,
  EventIndexItem,
  LocalizationMap,
  SupportedLanguage,
} from '../shared/types';
import { EventList } from './components/EventList';
import { FilterSidebar } from './components/FilterSidebar';
import { EventFlowchartView, type EventViewMode } from './components/flowchart/EventFlowchartView';
import { HeaderBar, type MainTab } from './components/HeaderBar';
import { LabTrackerView } from './components/LabTrackerView';
import { SituationDisasterView } from './components/SituationDisasterView';
import {
  loadCoreDataset,
  loadEventDetail,
  loadLocalization,
  type CoreDataset,
} from './lib/dataLoader';
import { getUiStrings } from './lib/i18nUi';
import type { LocContext } from './lib/locFormatter';
import {
  countActiveFilters,
  DEFAULT_FILTER,
  filterAndSortEvents,
  prepareEventRows,
  type EventSearchFilter,
} from './lib/searchEngine';

interface ParsedRoute {
  tab: MainTab;
  eventId: string | null;
  situationId: string | null;
  disasterId: string | null;
}

function parseHashRoute(): ParsedRoute {
  const hash = window.location.hash;
  const ev = hash.match(/^#\/event\/(.+)$/);
  if (ev) return { tab: 'events', eventId: decodeURIComponent(ev[1]), situationId: null, disasterId: null };

  const sit = hash.match(/^#\/situation\/(.+)$/);
  if (sit) return { tab: 'situations', eventId: null, situationId: decodeURIComponent(sit[1]), disasterId: null };
  if (hash === '#/situations') return { tab: 'situations', eventId: null, situationId: null, disasterId: null };

  const dis = hash.match(/^#\/disaster\/(.+)$/);
  if (dis) return { tab: 'disasters', eventId: null, situationId: null, disasterId: decodeURIComponent(dis[1]) };
  if (hash === '#/disasters') return { tab: 'disasters', eventId: null, situationId: null, disasterId: null };

  if (hash === '#/lab') return { tab: 'lab', eventId: null, situationId: null, disasterId: null };

  return { tab: 'events', eventId: null, situationId: null, disasterId: null };
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('eu5-viewer-theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [language, setLanguage] = useState<SupportedLanguage>(() => {
    const saved = localStorage.getItem('eu5-viewer-lang') as SupportedLanguage | null;
    return saved || 'korean';
  });

  const [core, setCore] = useState<CoreDataset | null>(null);
  const [englishLoc, setEnglishLoc] = useState<LocalizationMap | null>(null);
  const [primaryLoc, setPrimaryLoc] = useState<LocalizationMap | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const [route, setRoute] = useState<ParsedRoute>(() => parseHashRoute());
  const [filter, setFilter] = useState<EventSearchFilter>(DEFAULT_FILTER);
  const [sdQuery, setSdQuery] = useState('');
  const [labQuery, setLabQuery] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<EventDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [returnHash, setReturnHash] = useState<string | null>(null);
  const [eventViewMode, setEventViewMode] = useState<EventViewMode>('card');

  // Apply theme class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('eu5-viewer-theme', theme);
  }, [theme]);

  // Initial load: core dataset + english fallback + default language
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [dataset, enLoc, curLoc] = await Promise.all([
          loadCoreDataset(),
          loadLocalization('english'),
          language === 'english' ? loadLocalization('english') : loadLocalization(language),
        ]);
        if (cancelled) return;
        setCore(dataset);
        setEnglishLoc(enLoc);
        setPrimaryLoc(curLoc);
      } catch (err) {
        if (!cancelled) {
          setLoadingError((err as Error).message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load localization on language switch
  useEffect(() => {
    localStorage.setItem('eu5-viewer-lang', language);
    if (!englishLoc) return;
    if (language === 'english') {
      setPrimaryLoc(englishLoc);
      return;
    }
    let cancelled = false;
    loadLocalization(language)
      .then((map) => {
        if (!cancelled) setPrimaryLoc(map);
      })
      .catch((err) => console.error('Failed loading language:', err));
    return () => {
      cancelled = true;
    };
  }, [language, englishLoc]);

  // Sync browser hash navigation
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const eventIndexMap = useMemo(() => {
    const map = new Map<string, EventIndexItem>();
    if (core) {
      for (const item of core.eventsIndex) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [core]);

  // Load event detail chunk whenever route.eventId changes
  useEffect(() => {
    if (!route.eventId || !core) {
      setSelectedDetail(null);
      return;
    }
    const item = eventIndexMap.get(route.eventId);
    if (!item) {
      setSelectedDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    loadEventDetail(item.chunkId, item.id)
      .then((detail) => {
        if (!cancelled) {
          setSelectedDetail(detail);
          setDetailLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed loading event detail:', err);
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [route.eventId, core, eventIndexMap]);

  const locCtx: LocContext | null = useMemo(() => {
    if (!core || !primaryLoc || !englishLoc) return null;
    return {
      lang: language,
      primary: primaryLoc,
      fallback: englishLoc,
      entities: core.entities,
    };
  }, [core, primaryLoc, englishLoc, language]);

  const ui = useMemo(() => getUiStrings(language), [language]);

  const preparedRows = useMemo(() => {
    if (!core || !locCtx) return [];
    return prepareEventRows(core.eventsIndex, locCtx);
  }, [core, locCtx]);

  const filteredRows = useMemo(() => {
    return filterAndSortEvents(preparedRows, filter);
  }, [preparedRows, filter]);

  const navigateHash = useCallback((nextHash: string) => {
    window.location.hash = nextHash;
    setRoute(parseHashRoute());
  }, []);

  const handleTabChange = useCallback(
    (tab: MainTab) => {
      setHistoryStack([]);
      setReturnHash(null);
      setMobileFiltersOpen(false);
      if (tab === 'events') navigateHash('');
      else if (tab === 'situations') navigateHash('#/situations');
      else if (tab === 'disasters') navigateHash('#/disasters');
      else navigateHash('#/lab');
    },
    [navigateHash]
  );

  const openEventFromList = useCallback(
    (item: EventIndexItem) => {
      setHistoryStack([]);
      setReturnHash(null);
      navigateHash(`#/event/${encodeURIComponent(item.id)}`);
    },
    [navigateHash]
  );

  const openEventFromSituationOrDisaster = useCallback(
    (eventId: string) => {
      if (!eventIndexMap.has(eventId)) return;
      setHistoryStack([]);
      setReturnHash(window.location.hash || null);
      setEventViewMode('card');
      navigateHash(`#/event/${encodeURIComponent(eventId)}`);
    },
    [eventIndexMap, navigateHash]
  );

  const navigateChainEvent = useCallback(
    (targetEventId: string) => {
      if (!eventIndexMap.has(targetEventId)) return;
      if (route.eventId && route.eventId !== targetEventId) {
        setHistoryStack((prev) => [...prev, route.eventId!]);
      }
      navigateHash(`#/event/${encodeURIComponent(targetEventId)}`);
    },
    [eventIndexMap, route.eventId, navigateHash]
  );

  const popHistory = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const nextStack = prev.slice(0, -1);
      const target = prev[prev.length - 1];
      navigateHash(`#/event/${encodeURIComponent(target)}`);
      return nextStack;
    });
  }, [navigateHash]);

  const backFromEvent = useCallback(() => {
    setHistoryStack([]);
    if (returnHash) {
      const dest = returnHash;
      setReturnHash(null);
      navigateHash(dest);
    } else {
      navigateHash('');
    }
  }, [returnHash, navigateHash]);

  const handleGlobalQueryChange = useCallback(
    (q: string) => {
      if (route.tab === 'events') {
        setFilter((f) => ({ ...f, query: q }));
        if (route.eventId && q.trim().length > 0) {
          setHistoryStack([]);
          setReturnHash(null);
          navigateHash('');
        }
      } else if (route.tab === 'lab') {
        setLabQuery(q);
      } else {
        setSdQuery(q);
        if ((route.situationId || route.disasterId) && q.trim().length > 0) {
          navigateHash(route.tab === 'situations' ? '#/situations' : '#/disasters');
        }
      }
    },
    [route, navigateHash]
  );

  if (loadingError) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <p className="text-sm font-semibold text-rose-600">Failed to load EU5 dataset</p>
        <p className="mt-1 font-mono text-xs text-neutral-500">{loadingError}</p>
      </div>
    );
  }

  if (!core || !locCtx) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-neutral-500 dark:text-neutral-400">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-xs font-medium">{ui.loadingData}</span>
      </div>
    );
  }

  const activeFilterCount = countActiveFilters(filter);
  const currentQuery =
    route.tab === 'events' ? filter.query : route.tab === 'lab' ? labQuery : sdQuery;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <HeaderBar
        activeTab={route.tab}
        onTabChange={handleTabChange}
        counts={{
          events: core.manifest.visibleEventCount,
          situations: core.situations.length,
          disasters: core.disasters.length,
        }}
        query={currentQuery}
        onQueryChange={handleGlobalQueryChange}
        language={language}
        availableLanguages={core.manifest.languages}
        onLanguageChange={setLanguage}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        ui={ui}
        activeFilterCount={activeFilterCount}
        mobileFiltersOpen={mobileFiltersOpen}
        onToggleMobileFilters={() => setMobileFiltersOpen((v) => !v)}
        onResetHome={() => {
          setFilter(DEFAULT_FILTER);
          setSdQuery('');
          setLabQuery('');
          handleTabChange('events');
        }}
      />

      <div className="relative flex flex-1 overflow-hidden">
        {route.tab === 'lab' ? (
          <div className="flex-1 overflow-hidden">
            <LabTrackerView
              manifest={core.manifest}
              eventsIndex={core.eventsIndex}
              eventMap={eventIndexMap}
              query={labQuery}
              locCtx={locCtx}
              onOpenEvent={openEventFromSituationOrDisaster}
            />
          </div>
        ) : route.tab === 'situations' || route.tab === 'disasters' ? (
          <div className="flex-1 overflow-hidden">
            <SituationDisasterView
              mode={route.tab}
              situations={core.situations}
              disasters={core.disasters}
              selectedId={route.tab === 'situations' ? route.situationId : route.disasterId}
              query={sdQuery}
              eventMap={eventIndexMap}
              locCtx={locCtx}
              onSelectItem={(id) =>
                navigateHash(
                  route.tab === 'situations'
                    ? `#/situation/${encodeURIComponent(id)}`
                    : `#/disaster/${encodeURIComponent(id)}`
                )
              }
              onBackToList={() =>
                navigateHash(route.tab === 'situations' ? '#/situations' : '#/disasters')
              }
              onOpenEvent={openEventFromSituationOrDisaster}
            />
          </div>
        ) : route.eventId ? (
          detailLoading || !selectedDetail ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-xs text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{route.eventId}</span>
            </div>
          ) : (
            <div className="flex-1 overflow-hidden">
              <EventFlowchartView
                event={selectedDetail}
                locCtx={locCtx}
                ui={ui}
                theme={theme}
                viewMode={eventViewMode}
                onViewModeChange={setEventViewMode}
                historyStack={historyStack}
                onBackToList={backFromEvent}
                onNavigateEvent={navigateChainEvent}
                onPopHistory={popHistory}
              />
            </div>
          )
        ) : (
          <>
            {/* Desktop left detailed filter sidebar */}
            <div className="hidden w-72 shrink-0 border-r border-neutral-200/80 bg-neutral-50/50 lg:block dark:border-neutral-800/80 dark:bg-neutral-900/60">
              <FilterSidebar
                filter={filter}
                onChange={setFilter}
                manifest={core.manifest}
                eventsIndex={core.eventsIndex}
                locCtx={locCtx}
                ui={ui}
                onOpenLab={() => handleTabChange('lab')}
              />
            </div>

            {/* Mobile filter slide-over */}
            {mobileFiltersOpen && (
              <div className="fixed inset-0 z-40 flex lg:hidden">
                <div
                  className="fixed inset-0 bg-black/40 backdrop-blur-xs"
                  onClick={() => setMobileFiltersOpen(false)}
                />
                <div className="relative z-50 flex h-full w-80 max-w-[85vw] flex-col bg-white shadow-2xl dark:bg-neutral-900">
                  <div className="flex items-center justify-between border-b border-neutral-200 px-3.5 py-2.5 dark:border-neutral-800">
                    <span className="text-xs font-semibold">{ui.filters}</span>
                    <button
                      type="button"
                      onClick={() => setMobileFiltersOpen(false)}
                      className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <FilterSidebar
                      filter={filter}
                      onChange={setFilter}
                      manifest={core.manifest}
                      eventsIndex={core.eventsIndex}
                      locCtx={locCtx}
                      ui={ui}
                      onOpenLab={() => handleTabChange('lab')}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Central Event List */}
            <main className="flex-1 overflow-hidden bg-neutral-50/40 dark:bg-neutral-950">
              <EventList
                rows={filteredRows}
                totalCount={filter.includeHidden ? core.manifest.eventCount : core.manifest.visibleEventCount}
                filter={filter}
                onFilterChange={setFilter}
                onSelectEvent={openEventFromList}
                locCtx={locCtx}
                ui={ui}
              />
            </main>
          </>
        )}
      </div>
    </div>
  );
};

export default App;
