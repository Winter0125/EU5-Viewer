import type { SupportedLanguage, UnlockKind } from '../../shared/types';

export interface UiStrings {
  searchPlaceholder: string;
  events: string;
  situations: string;
  disasters: string;
  lab: string;
  filters: string;
  resetFilters: string;
  basicSection: string;
  onlyDhe: string;
  includeHidden: string;
  onlyWithChain: string;
  categories: string;
  targetSection: string;
  country: string;
  allCountries: string;
  age: string;
  allAges: string;
  yearRange: string;
  culture: string;
  religion: string;
  all: string;
  unlockSection: string;
  unlockKindLabel: string;
  unlockSearchPlaceholder: string;
  societalSection: string;
  societalValueLabel: string;
  directionLabel: string;
  directionAny: string;
  minAmountLabel: string;
  statSection: string;
  statLabel: string;
  statPositive: string;
  statNegative: string;
  resultsCount: (shown: number, total: number) => string;
  sortRelevance: string;
  sortId: string;
  sortYear: string;
  sortUnlocks: string;
  sortSocietal: string;
  noResults: string;
  noResultsHint: string;
  backToList: string;
  cleanView: string;
  showInternal: string;
  rawScript: string;
  copyScript: string;
  copied: string;
  layoutHorizontal: string;
  layoutVertical: string;
  fitView: string;
  flowchartMode: string;
  futureViewsHint: string;
  triggerConditions: string;
  immediateEffects: string;
  afterEffects: string;
  upstreamCallers: string;
  followupEvent: string;
  historicalOption: string;
  optionTrigger: string;
  conditionMet: string;
  otherwise: string;
  noCondition: string;
  monthlyChance: string;
  fireOnlyOnce: string;
  hiddenEvent: string;
  loadingData: string;
  loadMore: string;
  unlockKindNames: Record<UnlockKind, string>;
  categoryNames: Record<string, string>;
}

const KO_STRINGS: UiStrings = {
  searchPlaceholder: '이벤트 제목, 영문명, ID, 초성(ㅈㅅ), 국가, 해금 요소 검색... (/)',
  events: '이벤트',
  situations: '상황',
  disasters: '재앙',
  lab: '실험실',
  filters: '세부 필터',
  resetFilters: '초기화',
  basicSection: '기본 구분',
  onlyDhe: '국가별 동적 이벤트(DHE)만',
  includeHidden: '숨김(hidden) 이벤트 포함',
  onlyWithChain: '연계 체인(선행/후속) 보유만',
  categories: '카테고리',
  targetSection: '발생 대상 · 시대',
  country: '국가 (태그)',
  allCountries: '전체 국가',
  age: '시대',
  allAges: '전체 시대',
  yearRange: '발생 연도 (DHE)',
  culture: '문화',
  religion: '종교',
  all: '전체',
  unlockSection: '해금 · 부여 역검색',
  unlockKindLabel: '해금/부여 종류',
  unlockSearchPlaceholder: '예: 삼사, 경국대전, samsa_system...',
  societalSection: '사회적 가치관 변화',
  societalValueLabel: '가치관 항목',
  directionLabel: '변화 방향',
  directionAny: '양방향 전체',
  minAmountLabel: '최소 변화량',
  statSection: '수치 · 자원 변화',
  statLabel: '스탯/자원',
  statPositive: '증가 (+)',
  statNegative: '감소 (-)',
  resultsCount: (shown, total) => `${shown.toLocaleString()} / ${total.toLocaleString()}개 이벤트`,
  sortRelevance: '관련도순',
  sortId: 'ID순',
  sortYear: '발생 연도순',
  sortUnlocks: '해금 많은순',
  sortSocietal: '가치관 변화순',
  noResults: '조건에 맞는 이벤트가 없습니다',
  noResultsHint: '필터를 완화하거나 다른 키워드로 검색해 보세요.',
  backToList: '목록으로',
  cleanView: '깔끔 보기',
  showInternal: '내부 로직 포함',
  rawScript: '원문 스크립트',
  copyScript: '복사',
  copied: '복사됨',
  layoutHorizontal: '가로 흐름',
  layoutVertical: '세로 흐름',
  fitView: '화면 맞춤',
  flowchartMode: '플로우차트 뷰',
  futureViewsHint: '추후 논리 트리 / 툴팁 뷰 전환 지원 예정',
  triggerConditions: '발생 조건',
  immediateEffects: '발생 즉시 효과',
  afterEffects: '선택 후 공통 효과',
  upstreamCallers: '호출 출처 (선행)',
  followupEvent: '후속 이벤트',
  historicalOption: '역사적 선택지',
  optionTrigger: '선택 조건',
  conditionMet: '조건 충족 시',
  otherwise: '그 외',
  noCondition: '별도 조건 없음 (선행 호출 전용)',
  monthlyChance: '월간 확률',
  fireOnlyOnce: '1회 한정',
  hiddenEvent: '숨김',
  loadingData: 'EU5 데이터를 불러오는 중...',
  loadMore: '더 보기',
  unlockKindNames: {
    law: '법률',
    policy: '정책',
    government_reform: '정부 개혁',
    estate_privilege: '계층 특권',
    modifier: '국가 모디파이어',
    building: '건물',
    advance: '발전(기술)',
    unit: '유닛',
    parliament_issue: '의회 안건',
    cabinet_action: '내각 행동',
    religious_aspect: '종교 양상',
    heir_selection: '후계자 선출',
    other: '기타 해금',
  },
  categoryNames: {
    DHE: '국가 동적 이벤트 (DHE)',
    situations: '상황 (Situations)',
    religion: '종교',
    economy: '경제',
    government: '정부',
    diplomacy: '외교',
    estates: '계층',
    disaster: '재앙',
    character: '인물',
    colonization: '식민지',
    culture: '문화',
    exploration: '탐험',
    expeditions: '원정',
    missionevents: '미션',
    general: '일반',
    ai_area_conqest_events: 'AI 정복',
  },
};

const EN_STRINGS: UiStrings = {
  searchPlaceholder: 'Search title, ID, country, unlocked law/reform... (/)',
  events: 'Events',
  situations: 'Situations',
  disasters: 'Disasters',
  lab: 'Lab',
  filters: 'Detailed Filters',
  resetFilters: 'Reset',
  basicSection: 'Scope',
  onlyDhe: 'DHE (Dynamic Historical) only',
  includeHidden: 'Include hidden events',
  onlyWithChain: 'Only events with chains',
  categories: 'Categories',
  targetSection: 'Target & Era',
  country: 'Country (Tag)',
  allCountries: 'All countries',
  age: 'Age',
  allAges: 'All ages',
  yearRange: 'Year range (DHE)',
  culture: 'Culture',
  religion: 'Religion',
  all: 'All',
  unlockSection: 'Unlocks & Grants',
  unlockKindLabel: 'Unlock category',
  unlockSearchPlaceholder: 'e.g. samsa_system, law, policy...',
  societalSection: 'Societal Values',
  societalValueLabel: 'Societal value',
  directionLabel: 'Shift direction',
  directionAny: 'Both directions',
  minAmountLabel: 'Minimum shift',
  statSection: 'Stat & Resource Changes',
  statLabel: 'Stat / Resource',
  statPositive: 'Gain (+)',
  statNegative: 'Loss (-)',
  resultsCount: (shown, total) => `${shown.toLocaleString()} / ${total.toLocaleString()} events`,
  sortRelevance: 'Relevance',
  sortId: 'Event ID',
  sortYear: 'Start year',
  sortUnlocks: 'Most unlocks',
  sortSocietal: 'Most societal shifts',
  noResults: 'No matching events found',
  noResultsHint: 'Try relaxing your filters or searching another keyword.',
  backToList: 'Back to list',
  cleanView: 'Clean view',
  showInternal: 'Internal logic',
  rawScript: 'Raw script',
  copyScript: 'Copy',
  copied: 'Copied',
  layoutHorizontal: 'Left → Right',
  layoutVertical: 'Top → Down',
  fitView: 'Fit view',
  flowchartMode: 'Flowchart view',
  futureViewsHint: 'Logic tree & tooltip views planned',
  triggerConditions: 'Trigger Conditions',
  immediateEffects: 'Immediate Effects',
  afterEffects: 'After Effects',
  upstreamCallers: 'Triggered By',
  followupEvent: 'Follow-up Event',
  historicalOption: 'Historical',
  optionTrigger: 'Option Condition',
  conditionMet: 'If condition met',
  otherwise: 'Otherwise',
  noCondition: 'No trigger conditions (triggered externally)',
  monthlyChance: 'Monthly chance',
  fireOnlyOnce: 'Fire once',
  hiddenEvent: 'Hidden',
  loadingData: 'Loading EU5 dataset...',
  loadMore: 'Load more',
  unlockKindNames: {
    law: 'Law',
    policy: 'Policy',
    government_reform: 'Gov. Reform',
    estate_privilege: 'Estate Privilege',
    modifier: 'Modifier',
    building: 'Building',
    advance: 'Advance',
    unit: 'Unit',
    parliament_issue: 'Parliament Issue',
    cabinet_action: 'Cabinet Action',
    religious_aspect: 'Religious Aspect',
    heir_selection: 'Heir Selection',
    other: 'Other Unlock',
  },
  categoryNames: {
    DHE: 'Dynamic Historical (DHE)',
    situations: 'Situations',
    religion: 'Religion',
    economy: 'Economy',
    government: 'Government',
    diplomacy: 'Diplomacy',
    estates: 'Estates',
    disaster: 'Disasters',
    character: 'Character',
    colonization: 'Colonization',
    culture: 'Culture',
    exploration: 'Exploration',
    expeditions: 'Expeditions',
    missionevents: 'Mission Events',
    general: 'General',
    ai_area_conqest_events: 'AI Conquest',
  },
};

export function getUiStrings(lang: SupportedLanguage): UiStrings {
  return lang === 'korean' ? KO_STRINGS : EN_STRINGS;
}
