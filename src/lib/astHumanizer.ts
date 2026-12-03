import type { EffectNode, EffectSummaryBadge, EntityRef, LogicNode } from '../../shared/types';
import { getDlcDisplayName } from './dlcLabels';
import {
  formatLocPlain,
  getEntityName,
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
  '>': '초과 (>)',
  '>=': '이상 (≥)',
  '<': '미만 (<)',
  '<=': '이하 (≤)',
  '?=': '존재하며 =',
};

export function humanizeScope(ctx: LocContext, scope: string): string {
  const ko = ctx.lang === 'korean';
  if (scope.startsWith('c:')) {
    return getEntityName(ctx, 'country', scope.slice(2));
  }
  if (scope.startsWith('scope:')) {
    return ko ? `대상(${humanizeId(scope.slice(6))})` : humanizeId(scope.slice(6));
  }
  if (scope.startsWith('weight:')) {
    return ko ? `가중치 ${scope.slice(7)}` : `Weight ${scope.slice(7)}`;
  }

  const mapKo: Record<string, string> = {
    capital: '수도',
    ruler: '통치자',
    heir: '후계자',
    owner: '소유국',
    root: '우리 국가',
    any_owned_location: '보유 지역 중 하나 이상',
    every_owned_location: '모든 보유 지역',
    random_owned_location: '무작위 보유 지역',
    any_neighbor_country: '인접 국가 중 하나 이상',
    every_neighbor_country: '모든 인접 국가',
    any_subject: '속국 중 하나 이상',
    every_subject: '모든 속국',
    any_character: '인물 중 하나 이상',
    every_character: '모든 인물',
    any_country: '국가 중 하나 이상',
    while: '반복 실행',
  };
  if (ko && scope in mapKo) return mapKo[scope];
  return humanizeId(scope);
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

  // Common EU5 trigger patterns translated naturally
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
      text: ko ? `${entityLabel ?? val}의 속국임` : `Subject of ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'is_subject') {
    const yes = val === 'yes';
    return {
      text: ko ? (yes ? '속국 상태임' : '독립국임 (속국 아님)') : yes ? 'Is a subject' : 'Is independent',
    };
  }
  if (key === 'at_war' || key === 'is_at_war') {
    const yes = val === 'yes';
    return {
      text: ko ? (yes ? '전쟁 중임' : '평화 상태임') : yes ? 'At war' : 'At peace',
    };
  }
  if (key === 'has_reform') {
    return {
      text: ko ? `정부 개혁 보유: ${entityLabel ?? val}` : `Has reform: ${entityLabel ?? val}`,
      entityRef: node.entityRef,
    };
  }
  if (key === 'has_policy') {
    return {
      text: ko ? `정책 시행 중: ${entityLabel ?? val}` : `Has policy: ${entityLabel ?? val}`,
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
  if (key.startsWith('societal_value:')) {
    const svId = key.slice('societal_value:'.length);
    const svName = getEntityName(ctx, 'societal_value', svId);
    return {
      text: ko ? `가치관 [${svName}] ${op} ${val}` : `Societal value ${svName} ${op} ${val}`,
      entityRef: { kind: 'societal_value', id: svId },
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
    return {
      text: ko ? `지역 소유: ${humanizeId(val)}` : `Owns ${humanizeId(val)}`,
    };
  }

  // Generic clean fallback
  const statLabel = getStatLabel(ctx, key);
  const displayVal = entityLabel ?? (val === 'yes' ? (ko ? '예' : 'Yes') : val === 'no' ? (ko ? '아니오' : 'No') : humanizeId(val));
  return {
    text: `${statLabel} ${op === '=' ? ':' : op} ${displayVal}`,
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

  if (node.params && Object.keys(node.params).length > 0) {
    const paramStr = Object.entries(node.params)
      .slice(0, 3)
      .map(([k, v]) => `${k}: ${humanizeId(v)}`)
      .join(' · ');
    return {
      text: `${humanizeId(key)} (${paramStr})`,
      entityRef: node.entityRef,
      tone: 'neutral',
    };
  }

  return {
    text: entityLabel ? `${humanizeId(key)}: ${entityLabel}` : `${humanizeId(key)}${val ? `: ${humanizeId(val)}` : ''}`,
    entityRef: node.entityRef,
    tone: 'neutral',
  };
}
