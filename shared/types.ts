export type SupportedLanguage =
  | 'korean'
  | 'english'
  | 'japanese'
  | 'simp_chinese'
  | 'french'
  | 'german'
  | 'spanish'
  | 'russian'
  | 'polish'
  | 'braz_por'
  | 'turkish';

export interface LanguageMeta {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'korean', label: 'Korean', nativeLabel: '한국어' },
  { code: 'english', label: 'English', nativeLabel: 'English' },
  { code: 'japanese', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'simp_chinese', label: 'Simplified Chinese', nativeLabel: '简体中文' },
  { code: 'french', label: 'French', nativeLabel: 'Français' },
  { code: 'german', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'spanish', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'russian', label: 'Russian', nativeLabel: 'Русский' },
  { code: 'polish', label: 'Polish', nativeLabel: 'Polski' },
  { code: 'braz_por', label: 'Portuguese (BR)', nativeLabel: 'Português' },
  { code: 'turkish', label: 'Turkish', nativeLabel: 'Türkçe' },
];

export type EntityKind =
  | 'law'
  | 'policy'
  | 'government_reform'
  | 'estate_privilege'
  | 'societal_value'
  | 'modifier'
  | 'building'
  | 'advance'
  | 'unit'
  | 'country'
  | 'culture'
  | 'religion'
  | 'estate'
  | 'age'
  | 'parliament_issue'
  | 'cabinet_action'
  | 'religious_aspect'
  | 'heir_selection'
  | 'event';

export interface EntityRef {
  kind: EntityKind;
  id: string;
}

export interface ModifierEntry {
  key: string;
  value: number | string;
  rawValue: string;
}

export interface ModifierTypeDef {
  id: string;
  percent?: boolean;
  boolean?: boolean;
  color?: 'good' | 'bad' | 'neutral';
  decimals?: number;
}

export interface LawEntity {
  id: string;
  kind: 'law';
  category?: string;
  govGroup?: string;
  icon?: string;
  dlc?: string;
  policies: string[];
}

export interface PolicyEntity {
  id: string;
  kind: 'policy';
  lawId: string;
  unique?: boolean;
  dlc?: string;
  modifiers: ModifierEntry[];
}

export interface GovernmentReformEntity {
  id: string;
  kind: 'government_reform';
  age?: string;
  government?: string;
  unique?: boolean;
  icon?: string;
  dlc?: string;
  modifiers: ModifierEntry[];
}

export interface EstatePrivilegeEntity {
  id: string;
  kind: 'estate_privilege';
  estate?: string;
  icon?: string;
  dlc?: string;
  modifiers: ModifierEntry[];
}

export interface SocietalValueEntity {
  id: string;
  kind: 'societal_value';
  leftId: string;
  rightId: string;
  leftIcon?: string;
  rightIcon?: string;
  leftModifiers: ModifierEntry[];
  rightModifiers: ModifierEntry[];
}

export interface StaticModifierEntity {
  id: string;
  kind: 'modifier';
  icon?: string;
  dlc?: string;
  modifiers: ModifierEntry[];
}

export interface SimpleEntity {
  id: string;
  kind: EntityKind;
  icon?: string;
  dlc?: string;
  extra?: Record<string, string>;
  modifiers?: ModifierEntry[];
}

export interface EntityRegistry {
  laws: Record<string, LawEntity>;
  policies: Record<string, PolicyEntity>;
  government_reforms: Record<string, GovernmentReformEntity>;
  estate_privileges: Record<string, EstatePrivilegeEntity>;
  societal_values: Record<string, SocietalValueEntity>;
  modifiers: Record<string, StaticModifierEntity>;
  buildings: Record<string, SimpleEntity>;
  advances: Record<string, SimpleEntity>;
  units: Record<string, SimpleEntity>;
  countries: Record<string, SimpleEntity>;
  cultures: Record<string, SimpleEntity>;
  religions: Record<string, SimpleEntity>;
  ages: Record<string, SimpleEntity>;
  other: Record<string, SimpleEntity>;
  modifierTypes: Record<string, ModifierTypeDef>;
  resourceIcons: Record<string, string>;
}

export type UnlockKind =
  | 'law'
  | 'policy'
  | 'government_reform'
  | 'estate_privilege'
  | 'modifier'
  | 'building'
  | 'advance'
  | 'unit'
  | 'parliament_issue'
  | 'cabinet_action'
  | 'religious_aspect'
  | 'heir_selection'
  | 'other';

export interface EventUnlockRef {
  kind: UnlockKind;
  id: string;
  mode: 'unlock' | 'grant' | 'add';
  optionIndex?: number; // undefined = immediate/after
}

export interface SocietalValueChange {
  valueId: string;
  direction: 'left' | 'right';
  amount: number | null; // positive magnitude e.g. 5, 10, 20, 33, 50
  signedAmount: number | null; // negative = left, positive = right
  rawAmount: string;
  optionIndex?: number;
}

export interface StatChange {
  stat: string; // stability, prestige, legitimacy, gold, manpower, estate_satisfaction, opinion, diplomats, etc.
  direction: 'positive' | 'negative' | 'neutral';
  amount: number | null;
  rawAmount: string;
  target?: string;
  optionIndex?: number;
}

export interface DheMeta {
  tags: string[];
  from?: string;
  to?: string;
  fromYear?: number;
  toYear?: number;
  monthlyChance?: number;
}

export interface EventIndexItem {
  id: string;
  namespace: string;
  sourceFile: string;
  chunkId: string;
  category: string;
  type: string;
  outcome?: 'positive' | 'negative' | 'neutral';
  hidden: boolean;
  fireOnlyOnce: boolean;
  isDhe: boolean;
  dlc?: string;
  dhe?: DheMeta;
  titleKey: string;
  descKey: string;
  optionTitleKeys: string[];
  ownerTags: string[]; // Countries this event actually fires FOR (DHE tag, root tag/has_or_had_tag, unscoped chain)
  tags: string[]; // All countries referenced anywhere in DHE or triggers
  cultures: string[];
  religions: string[];
  ages: string[];
  unlocks: EventUnlockRef[];
  societalChanges: SocietalValueChange[];
  statChanges: StatChange[];
  triggersEvents: string[];
  triggeredByEvents: string[];
  triggeredByOnActions: string[];
}

export interface LogicNode {
  kind: 'group' | 'scope' | 'leaf' | 'scripted';
  op?: 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'CALC_TRUE_IF';
  scope?: string;
  key?: string;
  comparator?: string;
  value?: string;
  entityRef?: EntityRef;
  children?: LogicNode[];
  isPlumbing?: boolean;
  customTooltipKey?: string;
  count?: string;
}

export interface EffectSummaryBadge {
  category: 'unlock' | 'societal' | 'stat' | 'modifier' | 'event' | 'diplomacy' | 'other';
  labelKey?: string;
  text?: string;
  value?: string;
  polarity?: 'positive' | 'negative' | 'neutral';
  entityRef?: EntityRef;
  icon?: string;
  societal?: {
    valueId: string;
    direction: 'left' | 'right';
    amount: number | null;
  };
}

export interface EffectNode {
  kind:
    | 'action'
    | 'if'
    | 'else_if'
    | 'else'
    | 'switch'
    | 'random'
    | 'scope'
    | 'hidden'
    | 'tooltip'
    | 'scripted'
    | 'trigger_event';
  key?: string;
  value?: string;
  params?: Record<string, string>;
  scope?: string;
  condition?: LogicNode;
  children?: EffectNode[];
  elseBranch?: EffectNode;
  summary?: EffectSummaryBadge;
  triggeredEventId?: string;
  delay?: string;
  silent?: boolean;
  entityRef?: EntityRef;
  isPlumbing?: boolean;
  tooltipKey?: string;
  weight?: string;
}

export interface EventOptionDetail {
  index: number;
  nameKey: string;
  historicalOption?: boolean;
  trigger?: LogicNode | null;
  aiChance?: string;
  effects: EffectNode[];
  summaryBadges: EffectSummaryBadge[];
  triggersEvents: Array<{
    eventId: string;
    delay?: string;
    silent?: boolean;
    scope?: string;
  }>;
  rawScript: string;
}

export interface EventDetail {
  id: string;
  namespace: string;
  sourceFile: string;
  category: string;
  type: string;
  outcome?: 'positive' | 'negative' | 'neutral';
  hidden: boolean;
  fireOnlyOnce: boolean;
  isDhe: boolean;
  dlc?: string;
  dhe?: DheMeta;
  titleKey: string;
  descKey: string;
  trigger: LogicNode | null;
  immediate: EffectNode[];
  options: EventOptionDetail[];
  after: EffectNode[];
  triggeredByEvents: string[];
  triggeredByOnActions: string[];
  rawScript: string;
}

export interface SituationOutcome {
  nameKey: string;
  descKey?: string;
  trigger: LogicNode | null;
  triggeredEvents: string[];
}

export interface SituationEntry {
  id: string;
  sourceFile: string;
  dlc?: string;
  icon?: string;
  monthlySpawnChance?: string;
  monthlySpawnChanceNum?: number | null;
  tags: string[];
  ages: string[];
  canStart: LogicNode | null;
  canEnd: LogicNode | null;
  outcomes: SituationOutcome[];
  startEvents: string[];
  monthlyEvents: string[];
  endEvents: string[];
  relatedEvents: string[];
  rawScript: string;
}

export interface DisasterEntry {
  id: string;
  sourceFile: string;
  dlc?: string;
  icon?: string;
  monthlySpawnChance?: string;
  monthlySpawnChanceNum?: number | null;
  tags: string[];
  ages: string[];
  canStart: LogicNode | null;
  canEnd: LogicNode | null;
  modifiers: ModifierEntry[];
  startEvents: string[];
  monthlyEvents: string[];
  endEvents: string[];
  relatedEvents: string[];
  rawScript: string;
}

export interface DlcMeta {
  id: string;
  nameKey: string;
  label: string;
  eventCount: number;
}

export interface DatasetManifest {
  generatedAt: string;
  gameVersion?: string;
  eventCount: number;
  visibleEventCount: number;
  dheCount: number;
  situationCount: number;
  disasterCount: number;
  languages: SupportedLanguage[];
  dlcs: DlcMeta[];
  categories: Array<{ id: string; count: number }>;
  chunks: string[];
  stats: {
    laws: number;
    policies: number;
    government_reforms: number;
    estate_privileges: number;
    societal_values: number;
    modifiers: number;
    icons: number;
  };
}

export type LocalizationMap = Record<string, string>;
