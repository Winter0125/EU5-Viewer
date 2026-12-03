import type { EffectNode, EffectSummaryBadge, EntityRef, LogicNode } from '../../shared/types';
import { getDlcDisplayName } from './dlcLabels';
import {
  formatLocPlain,
  getEntityName,
  getRawLoc,
  getStatLabel,
  humanizeId,
  type LocContext,
} from './locFormatter';

export interface HumanizedLine {
  text: string;
  entityRef?: EntityRef;
  icon?: string;
  tone?: 'positive' | 'negative' | 'neutral' | 'muted';
  isPlumbing?: boolean;
  badgeTag?: string;
}

const COMP_KO: Record<string, string> = {
  '=': '=',
  '!=': '≠',
  '>': '>',
  '>=': '≥',
  '<': '<',
  '<=': '≤',
  '?=': '=',
};

const SCOPE_LABELS_KO: Record<string, string> = {
  capital: '수도',
  'capital.market': '수도 시장',
  market: '시장',
  ruler: '통치자',
  ruler_or_regent: '통치자 또는 섭정',
  heir: '후계자',
  owner: '소유국',
  controller: '점령국',
  root: '우리 국가',
  this: '대상',
  prev: '이전 대상',
  union: '동군연합',
  culture: '문화',
  religion: '종교',
  dynasty: '왕조',
  province: '주(Province)',
  area: '권역(Area)',
  region: '지역(Region)',
  location: '지역(Location)',
  trigger_if: '조건부 검사 (IF)',
  trigger_else: '그 외 검사 (ELSE)',
  trigger_else_if: '그 외 조건부 검사 (ELSE IF)',
  limit: '적용 대상 조건',
  country_has_special_status: '국가 특수 지위 보유',
  current_age_or_later: '현재 시대 이상',
  is_allied_with: '동맹 여부',
  opinion: '국가 의견',
  has_opinion: '국가 의견 조건',
  disease_presence: '질병 발생 여부',
  any_owned_location: '보유 지역 중 하나 이상',
  any_owned_non_rural_location: '보유 도시/읍 지역 중 하나 이상',
  every_owned_location: '모든 보유 지역',
  random_owned_location: '무작위 보유 지역',
  any_ownable_location_in_region: '지역 내 소유 가능한 영토',
  any_location_in_region: '지역 내 영토 중 하나 이상',
  any_location_in_area: '권역 내 영토 중 하나 이상',
  any_location_in_province: '주 내 영토 중 하나 이상',
  any_location_in_province_definition: '주 범위 내 영토 중 하나 이상',
  any_neighbor_location: '인접 영토 중 하나 이상',
  any_neighbor_country: '인접 국가 중 하나 이상',
  every_neighbor_country: '모든 인접 국가',
  any_subject: '종속국 중 하나 이상',
  every_subject: '모든 종속국',
  any_subject_or_below: '종속국(하위 포함) 중 하나 이상',
  any_character: '인물 중 하나 이상',
  every_character: '모든 인물',
  any_cabinet_character: '내각 인물 중 하나 이상',
  any_character_in_dynasty: '왕조 내 인물 중 하나 이상',
  any_artist: '예술가 중 하나 이상',
  any_child: '자녀 중 하나 이상',
  any_pop: '팝(인구) 중 하나 이상',
  any_province: '주(Province) 중 하나 이상',
  any_country: '국가 중 하나 이상',
  any_active_disaster: '진행 중인 재앙',
  any_rebel: '반란 세력 중 하나 이상',
  any_work_of_art_in_location: '지역 내 예술 작품',
  any_international_organizations_member_of: '가입한 국제 기구',
  any_religious_order_in_country: '국내 종교 기사단',
  any_current_war: '진행 중인 전쟁',
  any_rival: '경쟁국 중 하나 이상',
  any_ally: '동맹국 중 하나 이상',
  while: '반복 실행',
};

const SCOPE_VAR_LABELS_KO: Record<string, string> = {
  target_country: '대상 국가',
  target_character: '대상 인물',
  target_location: '대상 지역',
  target_province: '대상 주',
  target_ruler: '대상 통치자',
  target_heir: '대상 후계자',
  target_religion: '대상 종교',
  target_culture: '대상 문화',
  target_estate: '대상 계층',
  target_market: '대상 시장',
  from_country: '상대 국가',
  expedition: '원정대',
  actor: '행위국',
  recipient: '대상국',
};

export function humanizeScope(ctx: LocContext, scope: string): string {
  const ko = ctx.lang === 'korean';
  if (scope.startsWith('c:')) {
    return getEntityName(ctx, 'country', scope.slice(2));
  }
  if (scope.startsWith('region:')) {
    const id = scope.slice(7);
    const loc = getRawLoc(ctx, id);
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('area:')) {
    const id = scope.slice(5);
    const loc = getRawLoc(ctx, id);
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('location:')) {
    const id = scope.slice(9);
    const loc = getRawLoc(ctx, id) ?? getRawLoc(ctx, id.toLowerCase());
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('character:')) {
    const id = scope.slice(10);
    const loc = getRawLoc(ctx, id) ?? getRawLoc(ctx, `${id}_name`);
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('situation:')) {
    const id = scope.slice(10);
    const loc = getRawLoc(ctx, id);
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('international_organization:')) {
    const id = scope.slice('international_organization:'.length);
    const loc = getRawLoc(ctx, id);
    return loc ? formatLocPlain(ctx, loc) : humanizeId(id);
  }
  if (scope.startsWith('scope:')) {
    const name = scope.slice(6);
    if (ko && name in SCOPE_VAR_LABELS_KO) return SCOPE_VAR_LABELS_KO[name];
    return ko ? `대상(${humanizeId(name)})` : humanizeId(name);
  }
  if (scope.startsWith('weight:')) {
    return ko ? `가중치 ${scope.slice(7)}` : `Weight ${scope.slice(7)}`;
  }

  if (ko && scope in SCOPE_LABELS_KO) return SCOPE_LABELS_KO[scope];
  const locDirect = getRawLoc(ctx, scope) ?? getRawLoc(ctx, `concept_${scope}`);
  if (locDirect) return formatLocPlain(ctx, locDirect);
  return humanizeId(scope);
}

/** Boolean triggers where `key = yes` / `key = no` reads much more naturally as a sentence */
const BOOL_TRIGGER_KO: Record<string, [string, string]> = {
  has_ruler: ['통치자가 있음', '통치자가 없음'],
  has_heir: ['후계자가 있음', '후계자가 없음'],
  has_regent: ['섭정 중임', '섭정 중이 아님'],
  is_alive: ['생존 중임', '사망함'],
  at_war: ['전쟁 중임', '평화 상태임'],
  is_at_war: ['전쟁 중임', '평화 상태임'],
  in_civil_war: ['내전 중임', '내전 중이 아님'],
  is_subject: ['종속국 상태임', '독립국임 (종속국 아님)'],
  is_capital: ['수도임', '수도가 아님'],
  is_female: ['여성임', '남성임'],
  is_adult: ['성인임', '미성년임'],
  is_ruler: ['통치자임', '통치자가 아님'],
  is_heir: ['후계자임', '후계자가 아님'],
  is_married: ['결혼함', '미혼임'],
  is_ai: ['AI 국가임', '플레이어 국가임'],
  has_owner: ['소유국이 있음', '미개척/무주지임'],
  has_dynasty: ['왕조가 있음', '왕조가 없음'],
  is_coastal: ['해안 지역임', '내륙 지역임'],
  is_city: ['도시임', '도시가 아님'],
  is_town: ['읍(Town)임', '읍이 아님'],
  is_core: ['핵심 지역임', '핵심 지역이 아님'],
  is_rebel_controlled: ['반군 점령 상태임', '반군 점령 상태가 아님'],
  is_in_union: ['동군연합에 속함', '동군연합에 속하지 않음'],
  always: ['항상 참', '항상 거짓 (비활성)'],
};

/** Key-value trigger labels in Korean (grounded in EU5 official Korean terminology) */
const TRIGGER_LABELS_KO: Record<string, string> = {
  current_date: '현재 날짜',
  current_year: '현재 연도',
  count: '충족 수량',
  percent: '충족 비율',
  value: '수치',
  target: '대상',
  type: '유형',
  owner: '소유국',
  controller: '점령국',
  this: '대상 국가/개체',
  top_overlord_or_this: '최상위 종주국(또는 본인)',
  overlord: '종주국',
  government_type: '정부 유형',
  country_type: '국가 유형',
  country_rank: '국가 등급',
  location_rank: '지역 등급',
  integration_level: '통합 단계',
  raw_material: '원자재(특산품)',
  pop_type: '팝 유형',
  estate_type: '계층 유형',
  artist_type: '예술가 유형',
  'religion.group': '종교권',
  'culture.language': '문화 언어',
  has_culture_group: '문화권 보유',
  dominant_religion: '지배 종교',
  dominant_culture: '지배 문화',
  region: '지역(Region)',
  area: '권역(Area)',
  province: '주(Province)',
  dynasty: '왕조',
  age_in_years: '나이(세)',
  adm: '행정 능력',
  dip: '외교 능력',
  mil: '군사 능력',
  num_of_locations: '보유 지역 수',
  num_locations_owned_or_owned_by_subjects_or_below: '보유 지역 수(종속국 포함)',
  total_population: '총 인구',
  development: '개발도',
  prosperity: '번영도',
  control: '통제력',
  literacy: '문해력',
  country_has_estate: '보유 계층',
  has_estate: '보유 계층',
  has_trait: '보유 특성',
  has_building: '보유 건물',
  has_building_with_at_least_one_level: '보유 건물(1단계 이상)',
  has_advance: '연구한 발전',
  has_character_modifier: '인물 모디파이어',
  has_location_modifier: '지역 모디파이어',
  has_embraced_institution: '수용한 시대관',
  is_situation_active: '활성화된 상황',
  is_subject_type: '종속국 유형',
  has_presence_in: '진출 지역',
  international_organization_type: '국제 기구 유형',
  international_organization_has_policy: '국제 기구 정책',
  is_member_of_international_organization: '가입된 국제 기구',
  unique_international_organization_type_exists: '고유 국제 기구 존재',
  years_since_situation_start: '상황 시작 후 경과(년)',
  monthly_income_trade_and_tax: '월간 교역·세금 수입',
  exists: '존재 여부',
};

/** Effect action labels in Korean for unsummarized leaf actions */
const EFFECT_LABELS_KO: Record<string, string> = {
  create_character: '인물 생성',
  kill_character: '인물 사망',
  kill_character_silently: '인물 제거',
  banish_character: '인물 추방',
  move_country: '국가 이동',
  set_new_ruler: '새 통치자 즉위',
  add_trait: '특성 부여',
  remove_trait: '특성 제거',
  add_adm: '행정 능력 변화',
  add_dip: '외교 능력 변화',
  add_mil: '군사 능력 변화',
  add_casus_belli: '전쟁 명분 획득',
  add_political_influence: '정치적 영향력 변화',
  add_pop_satisfaction: '팝 만족도 변화',
  add_liberty_desire: '독립 열망 변화',
  change_prosperity: '번영도 변화',
  change_development: '개발도 변화',
  change_control: '통제력 변화',
  change_pop_allegiance: '팝 충성도 변화',
  change_religious_order_zeal: '기사단 열정 변화',
  change_parliament_issue_support: '의회 안건 지지율 변화',
  construct_building: '건물 건설',
  create_art: '예술 작품 생성',
  add_migration: '인구 이주 발생',
  split_pop: '팝 분할',
  create_rebel: '반군 생성',
  reverse_add_opinion: '상대국 의견 변화',
  add_location_modifier: '지역 모디파이어 적용',
  add_character_modifier: '인물 모디파이어 적용',
  remove_country_modifier: '국가 모디파이어 제거',
  remove_reform: '정부 개혁 제거',
  remove_policy: '정책 제거',
  revoke_estate_privilege: '계층 특권 회수',
  pause_expedition: '원정 일시 중지',
  stall_expedition: '원정 지연',
  resume_expedition: '원정 재개',
  set_variable: '변수 설정',
  remove_variable: '변수 제거',
  clamp_variable: '변수 범위 제한',
  show_as_tooltip: '툴팁 표시',
};

function resolveDisplayValue(ctx: LocContext, val: string, entityLabel?: string): string {
  const ko = ctx.lang === 'korean';
  if (entityLabel) return entityLabel;
  if (val === 'yes') return ko ? '예' : 'Yes';
  if (val === 'no') return ko ? '아니오' : 'No';

  // Strip Jomini prefixes (e.g. government_type:monarchy, pop_type:nobles, region:france_region)
  const colonIdx = val.indexOf(':');
  const bare = colonIdx > 0 ? val.slice(colonIdx + 1) : val;
  const loc =
    getRawLoc(ctx, bare) ??
    getRawLoc(ctx, bare.toLowerCase()) ??
    getRawLoc(ctx, `${bare}_name`) ??
    getRawLoc(ctx, `concept_${bare}`);
  if (loc) return formatLocPlain(ctx, loc);

  return humanizeId(val);
}

export function humanizeLogicLeaf(ctx: LocContext, node: LogicNode): HumanizedLine {
  const ko = ctx.lang === 'korean';

  if (node.customTooltipKey) {
    return {
      text: formatLocPlain(ctx, node.customTooltipKey, true),
      entityRef: node.entityRef,
      tone: 'neutral',
      isPlumbing: node.isPlumbing,
    };
  }

  const key = node.key ?? '';
  const val = node.value ?? '';
  const op = node.comparator ?? '=';
  const entityLabel = node.entityRef
    ? getEntityName(ctx, node.entityRef.kind, node.entityRef.id)
    : undefined;

  // 1. Boolean triggers (has_ruler, is_alive, has_heir, at_war, is_subject, etc.)
  if (ko && key in BOOL_TRIGGER_KO && (val === 'yes' || val === 'no')) {
    return {
      text: val === 'yes' ? BOOL_TRIGGER_KO[key][0] : BOOL_TRIGGER_KO[key][1],
      isPlumbing: node.isPlumbing,
    };
  }

  // 2. Country / diplomatic relation triggers
  if (key === 'tag' || key === 'has_or_had_tag') {
    const name = entityLabel ?? val;
    return {
      text: ko
        ? `${key === 'has_or_had_tag' ? '현재 또는 과거 국가가' : '국가가'} ${name}`
        : `${key === 'has_or_had_tag' ? 'Is or was' : 'Country is'} ${name}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'country_exists') {
    return {
      text: ko ? `${entityLabel ?? val} 국가가 존재함` : `${entityLabel ?? val} exists`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_subject_of') {
    return {
      text: ko ? `${entityLabel ?? val}의 종속국임` : `Subject of ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_subject_or_below_of') {
    return {
      text: ko
        ? `${entityLabel ?? val}의 종속국(또는 하위 종속국)임`
        : `Subject or below of ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'in_union_with') {
    return {
      text: ko
        ? `${entityLabel ?? val}와 같은 동군연합에 속함`
        : `In union with ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_at_war_with') {
    return {
      text: ko ? `${entityLabel ?? val}와 전쟁 중임` : `At war with ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_rival_of') {
    return {
      text: ko ? `${entityLabel ?? val}의 경쟁국임` : `Rival of ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_neighbor_of') {
    return {
      text: ko ? `${entityLabel ?? val}와 이웃함` : `Neighbor of ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }

  // 3. Entity ownership triggers
  if (key === 'has_reform') {
    return {
      text: ko ? `정부 개혁 보유: ${entityLabel ?? val}` : `Has reform: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'has_policy' || key === 'international_organization_has_policy') {
    const label = resolveDisplayValue(ctx, val, entityLabel);
    return {
      text: ko
        ? `${key === 'has_policy' ? '정책 시행 중' : '국제 기구 정책'}: ${label}`
        : `Has policy: ${label}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'has_law') {
    return {
      text: ko ? `법률 보유: ${entityLabel ?? val}` : `Has law: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'has_estate_privilege') {
    return {
      text: ko ? `계층 특권 부여됨: ${entityLabel ?? val}` : `Has privilege: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'has_country_modifier') {
    return {
      text: ko ? `모디파이어 적용 중: ${entityLabel ?? val}` : `Has modifier: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'current_age') {
    return {
      text: ko ? `현재 시대: ${entityLabel ?? val}` : `Current age: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'religion') {
    return {
      text: ko ? `종교: ${entityLabel ?? val}` : `Religion: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'culture' || key === 'dominant_culture') {
    return {
      text: ko ? `문화: ${entityLabel ?? val}` : `Culture: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'current_year') {
    return {
      text: ko ? `현재 연도 ${COMP_KO[op] ?? op} ${val}년` : `Year ${op} ${val}`,
    };
  }
  if (key === 'current_date') {
    return {
      text: ko ? `현재 날짜 ${COMP_KO[op] ?? op} ${val}` : `Current date ${op} ${val}`,
    };
  }
  if (key.startsWith('societal_value:')) {
    const svId = key.slice('societal_value:'.length);
    const svName = getEntityName(ctx, 'societal_value', svId);
    return {
      text: ko ? `가치관 [${svName}] ${op} ${val}` : `Societal value ${svName} ${op} ${val}`,
      entityRef: { kind: 'societal_value', id: svId },
    };
  }
  if (key.startsWith('estate_satisfaction:')) {
    const estId = key.slice('estate_satisfaction:'.length);
    const estName = getEntityName(ctx, 'estate', estId);
    return {
      text: ko ? `${estName} 만족도 ${COMP_KO[op] ?? op} ${val}` : `${estName} satisfaction ${op} ${val}`,
    };
  }
  if (key === 'has_dlc') {
    const dlcName = getDlcDisplayName(val);
    return {
      text: ko ? `DLC 보유: ${dlcName}` : `Has DLC: ${dlcName}`,
    };
  }
  if (key === 'has_variable') {
    return {
      text: ko ? `변수 보유: ${val}` : `Has variable: ${val}`,
      tone: 'muted',
    };
  }
  if (key === 'owns') {
    const locName = resolveDisplayValue(ctx, val);
    return {
      text: ko ? `지역 소유: ${locName}` : `Owns ${locName}`,
    };
  }

  // 4. General dictionary + game localization fallback
  const keyLabel =
    (ko && TRIGGER_LABELS_KO[key]) ||
    getStatLabel(ctx, key);
  const displayVal = resolveDisplayValue(ctx, val, entityLabel);
  const opStr = op === '=' || op === '?=' ? ':' : COMP_KO[op] ?? op;

  return {
    text: `${keyLabel} ${opStr} ${displayVal}`,
    entityRef: node.entityRef,
    isPlumbing: node.isPlumbing,
  };
}

export function humanizeSummaryBadge(ctx: LocContext, badge: EffectSummaryBadge): {
  label: string;
  detail?: string;
  icon?: string;
  tone: 'positive' | 'negative' | 'neutral';
  entityRef?: EntityRef;
  categoryTag: string;
} {
  const ko = ctx.lang === 'korean';

  if (badge.category === 'societal' && badge.societal) {
    const sv = ctx.entities.societal_values[badge.societal.valueId];
    const sideKey = badge.societal.direction === 'left' ? sv?.leftId : sv?.rightId;
    const sideName = sideKey
      ? getEntityName(ctx, 'societal_value', sideKey)
      : getEntityName(ctx, 'societal_value', badge.societal.valueId);
    return {
      label: sideName,
      detail: badge.value,
      icon: badge.icon,
      tone: 'neutral',
      entityRef: badge.entityRef,
      categoryTag: ko ? '가치관' : 'Value',
    };
  }

  if (badge.category === 'unlock' && badge.entityRef) {
    const name = getEntityName(ctx, badge.entityRef.kind, badge.entityRef.id);
    const modeLabel =
      badge.value === 'unlock'
        ? ko
          ? '해금'
          : 'Unlock'
        : badge.value === 'grant'
          ? ko
            ? '부여'
            : 'Grant'
          : ko
            ? '적용'
            : 'Add';
    return {
      label: name,
      detail: modeLabel,
      icon: badge.icon,
      tone: 'positive',
      entityRef: badge.entityRef,
      categoryTag: modeLabel,
    };
  }

  if (badge.category === 'modifier' && badge.entityRef) {
    const name = getEntityName(ctx, 'modifier', badge.entityRef.id);
    return {
      label: name,
      detail: badge.value,
      icon: badge.icon,
      tone: 'neutral',
      entityRef: badge.entityRef,
      categoryTag: ko ? '모디파이어' : 'Modifier',
    };
  }

  if (badge.category === 'event' && badge.entityRef) {
    const title = getEntityName(ctx, 'event', badge.entityRef.id);
    return {
      label: title,
      detail: badge.value,
      tone: 'neutral',
      entityRef: badge.entityRef,
      categoryTag: ko ? '후속' : 'Event',
    };
  }

  if (badge.category === 'stat') {
    const rawKey = badge.labelKey ?? '';
    const colonIdx = rawKey.indexOf(':');
    const stat = colonIdx >= 0 ? rawKey.slice(0, colonIdx) : rawKey;
    const target = colonIdx >= 0 ? rawKey.slice(colonIdx + 1) : undefined;
    const statName = getStatLabel(ctx, stat);
    const label = target
      ? `${getEntityName(ctx, 'estate', target.replace(/^estate_type:/, ''))} ${statName}`
      : statName;
    return {
      label,
      detail: badge.value,
      icon: badge.icon,
      tone: badge.polarity ?? 'neutral',
      entityRef: badge.entityRef,
      categoryTag: ko ? '수치' : 'Stat',
    };
  }

  if (badge.category === 'diplomacy') {
    if (badge.labelKey === 'remove_historical_rival') {
      return {
        label: ko ? '역사적 경쟁국 해제' : 'Remove historical rival',
        detail: badge.value ? humanizeScope(ctx, badge.value) : undefined,
        tone: 'positive',
        categoryTag: ko ? '외교' : 'Diplomacy',
      };
    }
    const name = badge.entityRef
      ? getEntityName(ctx, badge.entityRef.kind, badge.entityRef.id)
      : humanizeId(badge.labelKey ?? 'opinion');
    return {
      label: name,
      detail: badge.value,
      tone: badge.polarity ?? 'neutral',
      entityRef: badge.entityRef,
      categoryTag: ko ? '외교' : 'Diplomacy',
    };
  }

  return {
    label: badge.text ?? humanizeId(badge.labelKey ?? ''),
    detail: badge.value,
    icon: badge.icon,
    tone: badge.polarity ?? 'neutral',
    entityRef: badge.entityRef,
    categoryTag: ko ? '효과' : 'Effect',
  };
}

export function humanizeEffectLeaf(ctx: LocContext, node: EffectNode): HumanizedLine {
  const ko = ctx.lang === 'korean';

  if (node.kind === 'tooltip' && node.tooltipKey) {
    return {
      text: formatLocPlain(ctx, node.tooltipKey, true),
      tone: 'neutral',
    };
  }

  if (node.key === 'add_effect_scaling_with_societal_value' && node.params) {
    const svName = getEntityName(ctx, 'societal_value', node.params.societal_value ?? '');
    const effName = getStatLabel(ctx, node.params.effect ?? 'stability');
    const opSym = node.params.operator === 'divide' ? '÷' : node.params.operator === 'multiply' ? '×' : node.params.operator;
    return {
      text: ko
        ? `[${svName}] ${opSym} ${node.params.value} 만큼 ${effName} 획득`
        : `Gain ${svName} ${opSym} ${node.params.value} ${effName}`,
      entityRef: node.entityRef,
      icon: node.summary?.icon,
      tone: 'positive',
    };
  }

  if (node.key === 'remove_historical_rival_scripted' && node.params) {
    const target = humanizeScope(ctx, node.params.target ?? '');
    const rec = node.params.trigger_recipient_event === 'yes';
    return {
      text: ko
        ? `${target}와 역사적 경쟁국 해제${rec ? ' (상대국 알림 이벤트 발송)' : ''}`
        : `Remove historical rival with ${target}${rec ? ' (notifies target)' : ''}`,
      tone: 'positive',
    };
  }

  if (node.summary) {
    const h = humanizeSummaryBadge(ctx, node.summary);
    return {
      text: h.detail ? `${h.label} (${h.detail})` : h.label,
      entityRef: h.entityRef,
      icon: h.icon,
      tone: h.tone,
      badgeTag: h.categoryTag,
    };
  }

  const key = node.key ?? '';
  const val = node.value ?? '';

  if (node.isPlumbing) {
    const detail = node.params
      ? Object.entries(node.params)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')
      : val;
    return {
      text: `${key}${detail ? `: ${detail}` : ''}`,
      tone: 'muted',
      isPlumbing: true,
      badgeTag: ko ? '내부' : 'Internal',
    };
  }

  const entityLabel = node.entityRef
    ? getEntityName(ctx, node.entityRef.kind, node.entityRef.id)
    : undefined;
  const actionLabel = (ko && EFFECT_LABELS_KO[key]) || humanizeId(key);

  if (node.params && Object.keys(node.params).length > 0) {
    const paramStr = Object.entries(node.params)
      .slice(0, 3)
      .map(([k, v]) => `${(ko && TRIGGER_LABELS_KO[k]) || k}: ${resolveDisplayValue(ctx, v)}`)
      .join(' · ');
    return {
      text: `${actionLabel} (${paramStr})`,
      entityRef: node.entityRef,
      tone: 'neutral',
    };
  }

  const displayVal = val ? resolveDisplayValue(ctx, val, entityLabel) : '';
  return {
    text: displayVal ? `${actionLabel}: ${displayVal}` : actionLabel,
    entityRef: node.entityRef,
    tone: 'neutral',
  };
}
