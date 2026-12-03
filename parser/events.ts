import fs from 'node:fs';
import path from 'node:path';
import type {
  DheMeta,
  EffectNode,
  EffectSummaryBadge,
  EntityKind,
  EntityRef,
  EntityRegistry,
  EventDetail,
  EventIndexItem,
  EventOptionDetail,
  EventUnlockRef,
  LogicNode,
  SocietalValueChange,
  StatChange,
  UnlockKind,
} from '../shared/types.ts';
import {
  findPositiveHasDlc,
  getDlcRoots,
  resolveNumericValue,
  type ScriptValueMap,
} from './entities.ts';
import {
  getBlock,
  getEntries,
  getListStrings,
  getString,
  isBlock,
  parseJomini,
  type JominiBlock,
  type JominiEntry,
} from './jomini.ts';

function stripPrefix(raw: string): { prefix?: string; id: string } {
  const idx = raw.indexOf(':');
  if (idx > 0) {
    return { prefix: raw.slice(0, idx), id: raw.slice(idx + 1) };
  }
  return { id: raw };
}

const PREFIX_TO_ENTITY_KIND: Record<string, EntityKind> = {
  c: 'country',
  country: 'country',
  culture: 'culture',
  religion: 'religion',
  law: 'law',
  policy: 'policy',
  government_reform: 'government_reform',
  estate_privilege: 'estate_privilege',
  societal_value: 'societal_value',
  societal_value_type: 'societal_value',
  building_type: 'building',
  advance: 'advance',
  unit_type: 'unit',
  age: 'age',
  estate_type: 'estate',
};

function inferEntityRef(key: string, value: string): EntityRef | undefined {
  const { prefix, id } = stripPrefix(value);
  if (prefix && prefix in PREFIX_TO_ENTITY_KIND) {
    return { kind: PREFIX_TO_ENTITY_KIND[prefix], id };
  }
  if (key === 'tag' || key === 'has_or_had_tag' || key === 'country_exists') {
    if (/^[A-Z0-9]{3,4}$/.test(id)) return { kind: 'country', id };
  }
  if (key === 'has_reform' || key === 'add_reform') return { kind: 'government_reform', id };
  if (key === 'has_policy' || key === 'add_policy') return { kind: 'policy', id };
  if (key === 'has_law' || key === 'add_law') return { kind: 'law', id };
  if (key === 'has_estate_privilege' || key === 'grant_estate_privilege')
    return { kind: 'estate_privilege', id };
  if (key === 'has_country_modifier' || key === 'remove_country_modifier')
    return { kind: 'modifier', id };
  if (key === 'current_age') return { kind: 'age', id };
  if (key === 'religion') return { kind: 'religion', id };
  if (key === 'culture') return { kind: 'culture', id };
  return undefined;
}

const LOGIC_OPS = new Set(['AND', 'OR', 'NOT', 'NAND', 'NOR', 'CALC_TRUE_IF']);

const PLUMBING_TRIGGER_KEYS = new Set([
  'has_local_variable',
  'exists',
]);

const PLUMBING_EFFECT_KEYS = new Set([
  'set_local_variable',
  'remove_local_variable',
  'save_scope_as',
  'save_temporary_scope_as',
  'save_scope_value_as',
  'save_temporary_scope_value_as',
  'event_illustration_estate_effect',
  'event_illustration_poptype_effect',
  'event_illustration_government_estate_effect',
  'event_illustration_estate_background_effect',
  'event_illustration_estate_foreground_effect',
  'debug_log',
  'debug_log_scopes',
]);

const UNLOCK_EFFECT_MAP: Record<string, { kind: UnlockKind; mode: 'unlock' | 'grant' | 'add'; paramKey?: string }> = {
  unlock_law_effect: { kind: 'law', mode: 'unlock', paramKey: 'type' },
  unlock_policy_effect: { kind: 'policy', mode: 'unlock', paramKey: 'type' },
  unlock_government_reform_effect: { kind: 'government_reform', mode: 'unlock', paramKey: 'type' },
  unlock_estate_privilege_effect: { kind: 'estate_privilege', mode: 'unlock', paramKey: 'type' },
  unlock_building_effect: { kind: 'building', mode: 'unlock', paramKey: 'type' },
  unlock_advance_effect: { kind: 'advance', mode: 'unlock', paramKey: 'type' },
  unlock_unit_effect: { kind: 'unit', mode: 'unlock', paramKey: 'type' },
  unlock_parliament_issue_effect: { kind: 'parliament_issue', mode: 'unlock', paramKey: 'type' },
  unlock_cabinet_action_effect: { kind: 'cabinet_action', mode: 'unlock', paramKey: 'type' },
  unlock_religious_aspect_effect: { kind: 'religious_aspect', mode: 'unlock', paramKey: 'type' },
  unlock_heir_selection_effect: { kind: 'heir_selection', mode: 'unlock', paramKey: 'type' },
  unlock_casus_belli_effect: { kind: 'other', mode: 'unlock', paramKey: 'type' },
  unlock_character_interaction_effect: { kind: 'other', mode: 'unlock', paramKey: 'type' },
  unlock_country_interaction_effect: { kind: 'other', mode: 'unlock', paramKey: 'type' },
  unlock_unit: { kind: 'unit', mode: 'unlock' },
  add_policy: { kind: 'policy', mode: 'add' },
  add_reform: { kind: 'government_reform', mode: 'add' },
  grant_estate_privilege: { kind: 'estate_privilege', mode: 'grant' },
};

const STAT_EFFECT_MAP: Record<string, { stat: string; invertPolarity?: boolean }> = {
  add_stability: { stat: 'stability' },
  add_prestige: { stat: 'prestige' },
  add_legitimacy: { stat: 'legitimacy' },
  add_republican_tradition: { stat: 'republican_tradition' },
  add_devotion: { stat: 'devotion' },
  add_horde_unity: { stat: 'horde_unity' },
  add_government_power: { stat: 'government_power' },
  add_gold: { stat: 'gold' },
  change_gold_effect: { stat: 'gold' },
  add_manpower: { stat: 'manpower' },
  add_sailors: { stat: 'sailors' },
  add_diplomats: { stat: 'diplomats' },
  add_army_tradition: { stat: 'army_tradition' },
  add_navy_tradition: { stat: 'navy_tradition' },
  add_inflation: { stat: 'inflation', invertPolarity: true },
  add_war_exhaustion: { stat: 'war_exhaustion', invertPolarity: true },
  add_research_progress: { stat: 'research_progress' },
  add_estate_satisfaction: { stat: 'estate_satisfaction' },
  add_karma: { stat: 'karma' },
  add_righteousness: { stat: 'righteousness' },
  add_harmony: { stat: 'harmony' },
  add_honor: { stat: 'honor' },
  add_doom: { stat: 'doom', invertPolarity: true },
  add_religious_influence: { stat: 'religious_influence' },
  add_complacency: { stat: 'complacency', invertPolarity: true },
  add_antagonism: { stat: 'antagonism', invertPolarity: true },
};

export interface TriggerFacetCollector {
  tags: Set<string>;
  cultures: Set<string>;
  religions: Set<string>;
  ages: Set<string>;
  locKeys: Set<string>;
}

export function parseLogicBlock(block: JominiBlock, facets?: TriggerFacetCollector): LogicNode | null {
  const children: LogicNode[] = [];

  for (const entry of block.entries) {
    if (!entry.key) continue;
    const key = entry.key;

    if (key === 'custom_tooltip' || key === 'custom_description') {
      if (isBlock(entry.value)) {
        const textKey = getString(entry.value, 'text');
        if (textKey) facets?.locKeys.add(textKey);
        const innerEntries = entry.value.entries.filter(
          (e) => e.key !== 'text' && e.key !== 'subject' && e.key !== 'object' && e.key !== 'value'
        );
        const subBlock: JominiBlock = {
          kind: 'block',
          entries: innerEntries,
          start: entry.value.start,
          end: entry.value.end,
        };
        const subNode = parseLogicBlock(subBlock, facets);
        if (subNode) {
          subNode.customTooltipKey = textKey;
          children.push(subNode);
        } else if (textKey) {
          children.push({ kind: 'leaf', key: 'custom_tooltip', value: textKey, customTooltipKey: textKey });
        }
      }
      continue;
    }

    if (LOGIC_OPS.has(key.toUpperCase()) && isBlock(entry.value)) {
      const op = key.toUpperCase() as LogicNode['op'];
      const count = op === 'CALC_TRUE_IF' ? getString(entry.value, 'amount') : undefined;
      const filtered: JominiBlock = {
        kind: 'block',
        entries: op === 'CALC_TRUE_IF' ? entry.value.entries.filter((e) => e.key !== 'amount') : entry.value.entries,
        start: entry.value.start,
        end: entry.value.end,
      };
      const nested = parseLogicBlock(filtered, facets);
      if (nested) {
        const groupChildren = nested.kind === 'group' && nested.op === 'AND' ? nested.children ?? [] : [nested];
        // Collapse redundant AND inside AND
        if (op === 'AND') {
          children.push(...groupChildren);
        } else {
          children.push({ kind: 'group', op, count, children: groupChildren });
        }
      }
      continue;
    }

    if (isBlock(entry.value)) {
      // Scope transition or complex trigger block (e.g. c:CHI = { ... }, capital = { ... }, any_owned_location = { ... })
      const scopeRef = inferEntityRef('scope', key);
      if (scopeRef?.kind === 'country') facets?.tags.add(scopeRef.id);
      const inner = parseLogicBlock(entry.value, facets);
      if (inner) {
        const innerChildren = inner.kind === 'group' && inner.op === 'AND' ? inner.children ?? [] : [inner];
        children.push({
          kind: 'scope',
          scope: key,
          entityRef: scopeRef,
          children: innerChildren,
        });
      }
      continue;
    }

    // Leaf condition
    const val = entry.value;
    const entityRef = inferEntityRef(key, val);
    if (facets) {
      if (entityRef?.kind === 'country') facets.tags.add(entityRef.id);
      if (entityRef?.kind === 'culture') facets.cultures.add(entityRef.id);
      if (entityRef?.kind === 'religion') facets.religions.add(entityRef.id);
      if (entityRef?.kind === 'age') facets.ages.add(entityRef.id);
    }

    const isPlumbing =
      PLUMBING_TRIGGER_KEYS.has(key) ||
      key.startsWith('local_var:') ||
      val.startsWith('local_var:');

    children.push({
      kind: 'leaf',
      key,
      comparator: entry.op ?? '=',
      value: val,
      entityRef,
      isPlumbing: isPlumbing || undefined,
    });
  }

  if (children.length === 0) return null;
  if (children.length === 1) return children[0];
  return { kind: 'group', op: 'AND', children };
}

interface EffectCollectorContext {
  scriptValues: ScriptValueMap;
  entities: EntityRegistry;
  optionIndex?: number;
  scope?: string;
  unlocks: EventUnlockRef[];
  societalChanges: SocietalValueChange[];
  statChanges: StatChange[];
  summaryBadges: EffectSummaryBadge[];
  triggersEvents: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }>;
  locKeys: Set<string>;
}

function formatAmount(num: number | null, raw: string): string {
  if (num !== null) {
    const sign = num > 0 ? '+' : '';
    return `${sign}${Number.isInteger(num) ? num : num.toFixed(2).replace(/\.?0+$/, '')}`;
  }
  return raw;
}

function parseEffectBlock(block: JominiBlock, ctx: EffectCollectorContext): EffectNode[] {
  const nodes: EffectNode[] = [];

  for (const entry of block.entries) {
    if (!entry.key) continue;
    const key = entry.key;

    // 1. Control flow: if / else_if / else
    if (key === 'if' || key === 'else_if' || key === 'else') {
      if (!isBlock(entry.value)) continue;
      const limitBlock = getBlock(entry.value, 'limit');
      const condition = limitBlock ? parseLogicBlock(limitBlock) : undefined;
      const bodyEntries = entry.value.entries.filter((e) => e.key !== 'limit');
      const bodyBlock: JominiBlock = {
        kind: 'block',
        entries: bodyEntries,
        start: entry.value.start,
        end: entry.value.end,
      };
      const bodyNodes = parseEffectBlock(bodyBlock, ctx);

      const node: EffectNode = {
        kind: key,
        condition: condition ?? undefined,
        children: bodyNodes,
      };

      // Attach else_if / else to preceding if / else_if chain
      if ((key === 'else_if' || key === 'else') && nodes.length > 0) {
        let prev = nodes[nodes.length - 1];
        if (prev.kind === 'if' || prev.kind === 'else_if') {
          while (prev.elseBranch) prev = prev.elseBranch;
          prev.elseBranch = node;
          continue;
        }
      }

      if (bodyNodes.length > 0 || condition) {
        nodes.push(node);
      }
      continue;
    }

    // 2. hidden_effect
    if (key === 'hidden_effect' && isBlock(entry.value)) {
      const inner = parseEffectBlock(entry.value, ctx);
      if (inner.length > 0) {
        const allPlumbing = inner.every((n) => n.isPlumbing);
        nodes.push({
          kind: 'hidden',
          children: inner,
          isPlumbing: allPlumbing || undefined,
        });
      }
      continue;
    }

    // 3. custom_tooltip (both string and block)
    if (key === 'custom_tooltip') {
      if (typeof entry.value === 'string') {
        ctx.locKeys.add(entry.value);
        nodes.push({ kind: 'tooltip', tooltipKey: entry.value });
      } else if (isBlock(entry.value)) {
        const textKey = getString(entry.value, 'text');
        if (textKey) ctx.locKeys.add(textKey);
        const bodyBlock: JominiBlock = {
          kind: 'block',
          entries: entry.value.entries.filter((e) => e.key !== 'text'),
          start: entry.value.start,
          end: entry.value.end,
        };
        const inner = parseEffectBlock(bodyBlock, ctx);
        nodes.push({
          kind: 'tooltip',
          tooltipKey: textKey,
          children: inner.length > 0 ? inner : undefined,
        });
      }
      continue;
    }

    // 4. random_list / random
    if ((key === 'random_list' || key === 'random') && isBlock(entry.value)) {
      const branches: EffectNode[] = [];
      for (const item of entry.value.entries) {
        if (!item.key || !isBlock(item.value)) continue;
        if (item.key === 'chance' || item.key === 'modifier') continue;
        const inner = parseEffectBlock(item.value, ctx);
        branches.push({
          kind: 'scope',
          scope: key === 'random_list' ? `weight:${item.key}` : item.key,
          weight: item.key,
          children: inner,
        });
      }
      if (branches.length > 0) {
        nodes.push({ kind: 'random', key, children: branches });
      }
      continue;
    }

    // 5. trigger_event_silently / trigger_event_non_silently / trigger_event
    if (
      key === 'trigger_event_silently' ||
      key === 'trigger_event_non_silently' ||
      key === 'trigger_event'
    ) {
      const silent = key === 'trigger_event_silently';
      let eventId: string | undefined;
      let delay: string | undefined;
      if (typeof entry.value === 'string') {
        eventId = entry.value;
      } else if (isBlock(entry.value)) {
        eventId = getString(entry.value, 'id');
        const days = getString(entry.value, 'days');
        const months = getString(entry.value, 'months');
        const years = getString(entry.value, 'years');
        if (years) delay = `${years}y`;
        else if (months) delay = `${months}m`;
        else if (days) delay = `${days}d`;
        else {
          const daysBlk = getBlock(entry.value, 'days');
          const monthsBlk = getBlock(entry.value, 'months');
          const yearsBlk = getBlock(entry.value, 'years');
          if (yearsBlk) delay = `${getListStrings(yearsBlk).join('~')}y`;
          else if (monthsBlk) delay = `${getListStrings(monthsBlk).join('~')}m`;
          else if (daysBlk) delay = `${getListStrings(daysBlk).join('~')}d`;
        }
      }

      if (eventId) {
        ctx.triggersEvents.push({ eventId, delay, silent, scope: ctx.scope });
        const summary: EffectSummaryBadge = {
          category: 'event',
          text: eventId,
          value: delay,
          polarity: 'neutral',
          entityRef: { kind: 'event', id: eventId },
        };
        ctx.summaryBadges.push(summary);
        nodes.push({
          kind: 'trigger_event',
          key,
          triggeredEventId: eventId,
          delay,
          silent,
          scope: ctx.scope,
          entityRef: { kind: 'event', id: eventId },
          summary,
        });
      }
      continue;
    }

    // 6. change_societal_value
    if (key === 'change_societal_value' && isBlock(entry.value)) {
      const rawType = getString(entry.value, 'type') ?? '';
      const rawVal = getString(entry.value, 'value') ?? '';
      const { id: valueId } = stripPrefix(rawType);
      const signed = resolveNumericValue(rawVal, ctx.scriptValues);
      let direction: 'left' | 'right' = 'right';
      if (signed !== null) {
        direction = signed < 0 ? 'left' : 'right';
      } else if (rawVal.includes('left')) {
        direction = 'left';
      } else if (rawVal.includes('right')) {
        direction = 'right';
      }
      const amount = signed !== null ? Math.abs(signed) : null;
      const svEntity = ctx.entities.societal_values[valueId];
      const sideIcon = direction === 'left' ? svEntity?.leftIcon : svEntity?.rightIcon;

      if (valueId) {
        ctx.societalChanges.push({
          valueId,
          direction,
          amount,
          signedAmount: signed,
          rawAmount: rawVal,
          optionIndex: ctx.optionIndex,
        });

        const summary: EffectSummaryBadge = {
          category: 'societal',
          labelKey: direction === 'left' ? svEntity?.leftId ?? valueId : svEntity?.rightId ?? valueId,
          value: amount !== null ? `+${amount}` : rawVal,
          polarity: 'neutral',
          entityRef: { kind: 'societal_value', id: valueId },
          icon: sideIcon,
          societal: { valueId, direction, amount },
        };
        ctx.summaryBadges.push(summary);
        nodes.push({
          kind: 'action',
          key,
          params: { type: valueId, value: rawVal, direction, amount: amount !== null ? String(amount) : rawVal },
          entityRef: { kind: 'societal_value', id: valueId },
          summary,
        });
      }
      continue;
    }

    // 7. Smart scripted effects (directly solves the noisy eu5db screenshot!)
    if (key === 'add_effect_scaling_with_societal_value' && isBlock(entry.value)) {
      const svRaw = getString(entry.value, 'societal_value') ?? '';
      const effectName = getString(entry.value, 'effect') ?? '';
      const operator = getString(entry.value, 'operator') ?? 'multiply';
      const valRaw = getString(entry.value, 'value') ?? '';
      const { id: valueId } = stripPrefix(svRaw);
      const svEntity = ctx.entities.societal_values[valueId];

      const opSym = operator === 'divide' ? '÷' : operator === 'multiply' ? '×' : operator;
      ctx.statChanges.push({
        stat: effectName || 'stability',
        direction: 'positive',
        amount: null,
        rawAmount: `${valueId} ${opSym} ${valRaw}`,
        optionIndex: ctx.optionIndex,
      });

      const summary: EffectSummaryBadge = {
        category: 'stat',
        labelKey: effectName,
        value: `${opSym} ${valRaw}`,
        polarity: 'positive',
        entityRef: valueId ? { kind: 'societal_value', id: valueId } : undefined,
        icon: svEntity?.leftIcon ?? svEntity?.rightIcon,
      };
      ctx.summaryBadges.push(summary);
      nodes.push({
        kind: 'scripted',
        key,
        params: {
          societal_value: valueId,
          effect: effectName,
          operator,
          value: valRaw,
        },
        entityRef: valueId ? { kind: 'societal_value', id: valueId } : undefined,
        summary,
      });
      continue;
    }

    if (key === 'remove_historical_rival_scripted' && isBlock(entry.value)) {
      const target = getString(entry.value, 'target') ?? '';
      const triggerRecipient = getString(entry.value, 'trigger_recipient_event') === 'yes';
      const summary: EffectSummaryBadge = {
        category: 'diplomacy',
        labelKey: 'remove_historical_rival',
        value: target,
        polarity: 'positive',
      };
      ctx.summaryBadges.push(summary);
      nodes.push({
        kind: 'scripted',
        key,
        params: { target, trigger_recipient_event: triggerRecipient ? 'yes' : 'no' },
        summary,
      });
      continue;
    }

    if ((key === 'add_opinion_mutual_effect' || key === 'add_opinion') && isBlock(entry.value)) {
      const modId = getString(entry.value, 'modifier') ?? '';
      const target = getString(entry.value, 'target') ?? '';
      const modEntity = ctx.entities.modifiers[modId];
      const opinionMod = modEntity?.modifiers.find((m) => m.key === 'opinion');
      const opNum = typeof opinionMod?.value === 'number' ? opinionMod.value : null;

      ctx.statChanges.push({
        stat: 'opinion',
        direction: opNum !== null ? (opNum >= 0 ? 'positive' : 'negative') : 'neutral',
        amount: opNum,
        rawAmount: modId,
        target,
        optionIndex: ctx.optionIndex,
      });

      const summary: EffectSummaryBadge = {
        category: 'diplomacy',
        labelKey: modId || 'opinion',
        value: opNum !== null ? formatAmount(opNum, modId) : target,
        polarity: opNum !== null ? (opNum >= 0 ? 'positive' : 'negative') : 'neutral',
        entityRef: modId ? { kind: 'modifier', id: modId } : undefined,
      };
      ctx.summaryBadges.push(summary);
      nodes.push({
        kind: 'action',
        key,
        params: { modifier: modId, target },
        entityRef: modId ? { kind: 'modifier', id: modId } : undefined,
        summary,
      });
      continue;
    }

    // 8. Unlock / Grant / Add Law, Policy, Government Reform, Privilege, Building, Advance, Unit
    if (key in UNLOCK_EFFECT_MAP) {
      const spec = UNLOCK_EFFECT_MAP[key];
      let rawId: string | undefined;
      if (spec.paramKey && isBlock(entry.value)) {
        rawId = getString(entry.value, spec.paramKey) ?? getString(entry.value, 'id');
      } else if (typeof entry.value === 'string') {
        rawId = entry.value;
      }

      if (rawId) {
        const { id } = stripPrefix(rawId);
        ctx.unlocks.push({
          kind: spec.kind,
          id,
          mode: spec.mode,
          optionIndex: ctx.optionIndex,
        });
        const entityKind: EntityKind =
          spec.kind === 'other' ? 'law' : (spec.kind as EntityKind);
        const icon =
          spec.kind === 'law'
            ? ctx.entities.laws[id]?.icon
            : spec.kind === 'government_reform'
              ? ctx.entities.government_reforms[id]?.icon
              : spec.kind === 'estate_privilege'
                ? ctx.entities.estate_privileges[id]?.icon
                : undefined;

        const summary: EffectSummaryBadge = {
          category: 'unlock',
          labelKey: id,
          value: spec.mode,
          polarity: 'positive',
          entityRef: { kind: entityKind, id },
          icon,
        };
        ctx.summaryBadges.push(summary);
        nodes.push({
          kind: 'action',
          key,
          value: id,
          entityRef: { kind: entityKind, id },
          summary,
        });
        continue;
      }
    }

    // 9. add_country_modifier / add_location_modifier
    if (
      (key === 'add_country_modifier' ||
        key === 'add_location_modifier' ||
        key === 'add_character_modifier') &&
      isBlock(entry.value)
    ) {
      const modId = getString(entry.value, 'modifier') ?? '';
      const years = getString(entry.value, 'years');
      const months = getString(entry.value, 'months');
      const days = getString(entry.value, 'days');
      const duration = years ? `${years}y` : months ? `${months}m` : days ? `${days}d` : undefined;

      if (modId) {
        ctx.unlocks.push({
          kind: 'modifier',
          id: modId,
          mode: 'add',
          optionIndex: ctx.optionIndex,
        });
        const summary: EffectSummaryBadge = {
          category: 'modifier',
          labelKey: modId,
          value: duration,
          polarity: 'neutral',
          entityRef: { kind: 'modifier', id: modId },
          icon: ctx.entities.modifiers[modId]?.icon,
        };
        ctx.summaryBadges.push(summary);
        nodes.push({
          kind: 'action',
          key,
          value: modId,
          params: duration ? { modifier: modId, duration } : { modifier: modId },
          entityRef: { kind: 'modifier', id: modId },
          summary,
        });
        continue;
      }
    }

    // 10. Stat / Resource changes
    if (key in STAT_EFFECT_MAP) {
      const spec = STAT_EFFECT_MAP[key];
      let rawVal = '';
      let target: string | undefined;
      if (typeof entry.value === 'string') {
        rawVal = entry.value;
      } else if (isBlock(entry.value)) {
        rawVal =
          getString(entry.value, 'value') ??
          getString(entry.value, 'scale') ??
          getString(entry.value, 'amount') ??
          '';
        target = getString(entry.value, 'type') ?? getString(entry.value, 'estate');
      }

      const num = resolveNumericValue(rawVal, ctx.scriptValues);
      let direction: 'positive' | 'negative' | 'neutral' = 'neutral';
      if (num !== null) {
        direction = num > 0 ? 'positive' : num < 0 ? 'negative' : 'neutral';
      } else if (rawVal.includes('bonus') || rawVal.includes('add')) {
        direction = 'positive';
      } else if (rawVal.includes('penalty') || rawVal.includes('loss') || rawVal.includes('cost')) {
        direction = 'negative';
      }

      const polarity: 'positive' | 'negative' | 'neutral' =
        spec.invertPolarity && direction !== 'neutral'
          ? direction === 'positive'
            ? 'negative'
            : 'positive'
          : direction;

      ctx.statChanges.push({
        stat: spec.stat,
        direction,
        amount: num,
        rawAmount: rawVal,
        target,
        optionIndex: ctx.optionIndex,
      });

      const summary: EffectSummaryBadge = {
        category: 'stat',
        labelKey: target ? `${spec.stat}:${target}` : spec.stat,
        value: formatAmount(num, rawVal),
        polarity,
        icon: ctx.entities.resourceIcons[spec.stat],
      };
      ctx.summaryBadges.push(summary);
      nodes.push({
        kind: 'action',
        key,
        value: rawVal,
        params: target ? { target, value: rawVal } : undefined,
        summary,
      });
      continue;
    }

    // 11. Plumbing effects (hidden in clean mode, visible in detailed mode)
    if (PLUMBING_EFFECT_KEYS.has(key)) {
      nodes.push({
        kind: 'action',
        key,
        value: typeof entry.value === 'string' ? entry.value : getString(entry.value, 'name'),
        isPlumbing: true,
      });
      continue;
    }

    // 12. Scoped effect blocks (e.g. capital = { ... }, c:CHI = { ... }, every_owned_location = { ... })
    if (isBlock(entry.value)) {
      // Check if this looks like a simple key=val parameter block vs a nested scope block
      const hasLimit = getBlock(entry.value, 'limit') !== undefined;
      const scopeRef = inferEntityRef('scope', key);
      const bodyEntries = hasLimit
        ? entry.value.entries.filter((e) => e.key !== 'limit')
        : entry.value.entries;

      const looksLikeScope =
        hasLimit ||
        scopeRef !== undefined ||
        key.startsWith('scope:') ||
        key.startsWith('every_') ||
        key.startsWith('random_') ||
        key.startsWith('ordered_') ||
        key === 'capital' ||
        key === 'ruler' ||
        key === 'heir' ||
        key === 'owner' ||
        key === 'root' ||
        key === 'while';

      if (looksLikeScope) {
        const limitBlock = getBlock(entry.value, 'limit');
        const condition = limitBlock ? parseLogicBlock(limitBlock) : undefined;
        const inner = parseEffectBlock(
          { kind: 'block', entries: bodyEntries, start: entry.value.start, end: entry.value.end },
          { ...ctx, scope: key }
        );
        if (inner.length > 0 || condition) {
          nodes.push({
            kind: 'scope',
            scope: key,
            entityRef: scopeRef,
            condition: condition ?? undefined,
            children: inner,
          });
        }
      } else {
        // Generic action with params
        const params: Record<string, string> = {};
        for (const pe of entry.value.entries) {
          if (pe.key && typeof pe.value === 'string') {
            params[pe.key] = pe.value;
          }
        }
        const isVarOp = key === 'set_variable' || key === 'change_variable' || key === 'remove_variable';
        nodes.push({
          kind: 'action',
          key,
          params: Object.keys(params).length > 0 ? params : undefined,
          isPlumbing: isVarOp || undefined,
        });
      }
      continue;
    }

    // 13. Simple leaf action
    const entityRef = inferEntityRef(key, entry.value);
    nodes.push({
      kind: 'action',
      key,
      value: entry.value,
      entityRef,
    });
  }

  return nodes;
}

function parseYear(dateStr: string | undefined): number | undefined {
  if (!dateStr) return undefined;
  const m = dateStr.match(/^(\d{3,4})/);
  return m ? Number(m[1]) : undefined;
}

function inferAgesFromYears(fromYear?: number, toYear?: number): string[] {
  if (fromYear === undefined && toYear === undefined) return [];
  const start = fromYear ?? 1337;
  const end = toYear ?? 1837;
  // EU5 canonical ages
  const ranges: Array<[string, number, number]> = [
    ['age_1_traditions', 1337, 1437],
    ['age_2_renaissance', 1437, 1537],
    ['age_3_discovery', 1537, 1637],
    ['age_4_reformation', 1637, 1700],
    ['age_5_absolutism', 1700, 1770],
    ['age_6_revolutions', 1770, 1837],
  ];
  return ranges.filter(([, a, b]) => start <= b && end >= a).map(([id]) => id);
}

function parseOnActions(gameDir: string): Map<string, Set<string>> {
  const reverseMap = new Map<string, Set<string>>();
  const dirs = [
    path.join(gameDir, 'in_game', 'common', 'on_action'),
    ...getDlcRoots(gameDir).map((d) => path.join(d.fullPath, 'in_game', 'common', 'on_action')),
  ];

  const addRef = (eventId: string, onActionId: string) => {
    let set = reverseMap.get(eventId);
    if (!set) {
      set = new Set();
      reverseMap.set(eventId, set);
    }
    set.add(onActionId);
  };

  const walkBlockForEvents = (block: JominiBlock, onActionId: string) => {
    for (const e of block.entries) {
      if (e.key === 'events' && isBlock(e.value)) {
        for (const evId of getListStrings(e.value)) {
          if (evId.includes('.')) addRef(evId, onActionId);
        }
      } else if (e.key === 'random_events' && isBlock(e.value)) {
        for (const re of e.value.entries) {
          if (typeof re.value === 'string' && re.value.includes('.')) {
            addRef(re.value, onActionId);
          }
        }
      } else if (
        (e.key === 'trigger_event_silently' ||
          e.key === 'trigger_event_non_silently' ||
          e.key === 'trigger_event') &&
        isBlock(e.value)
      ) {
        const id = getString(e.value, 'id');
        if (id && id.includes('.')) addRef(id, onActionId);
      } else if (isBlock(e.value)) {
        walkBlockForEvents(e.value, onActionId);
      }
    }
  };

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.txt')) continue;
      const root = parseJomini(fs.readFileSync(path.join(dir, entry.name), 'utf-8'));
      for (const top of root.entries) {
        if (!top.key || !isBlock(top.value)) continue;
        walkBlockForEvents(top.value, top.key);
      }
    }
  }

  return reverseMap;
}

interface EventFileEntry {
  fullPath: string;
  relPath: string;
  category: string;
  dlc?: string;
}

function collectEventFiles(gameDir: string): EventFileEntry[] {
  const results: EventFileEntry[] = [];

  const scanRoot = (eventsRoot: string, dlcId?: string, pathPrefix = '') => {
    if (!fs.existsSync(eventsRoot)) return;
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(eventsRoot, full).replace(/\\/g, '/');
        if (entry.isDirectory()) {
          if (entry.name.toLowerCase() === 'debug') continue;
          walk(full);
        } else if (entry.name.endsWith('.txt')) {
          const parts = rel.split('/');
          const category = parts.length > 1 ? parts[0] : 'general';
          results.push({
            fullPath: full,
            relPath: pathPrefix ? `${pathPrefix}/${rel}` : rel,
            category,
            dlc: dlcId,
          });
        }
      }
    };
    walk(eventsRoot);
  };

  scanRoot(path.join(gameDir, 'in_game', 'events'));
  for (const dlcRoot of getDlcRoots(gameDir)) {
    scanRoot(
      path.join(dlcRoot.fullPath, 'in_game', 'events'),
      dlcRoot.dlcId,
      `dlc/${dlcRoot.folderName}`
    );
  }

  results.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return results;
}

function computeChunkId(category: string, eventId: string): string {
  const cat = category.toLowerCase();
  if (cat === 'dhe') {
    // Split DHE alphabetically by tag/namespace for fast small chunks
    const clean = eventId.replace(/^flavor_/, '').toLowerCase();
    const first = clean[0] || 'a';
    if (first <= 'e') return 'dhe-a-e';
    if (first <= 'k') return 'dhe-f-k';
    if (first <= 'p') return 'dhe-l-p';
    if (first <= 's') return 'dhe-q-s';
    return 'dhe-t-z';
  }
  return cat;
}

function deduplicateBadges(badges: EffectSummaryBadge[]): EffectSummaryBadge[] {
  const seen = new Set<string>();
  const out: EffectSummaryBadge[] = [];
  for (const b of badges) {
    const key = `${b.category}|${b.labelKey ?? ''}|${b.text ?? ''}|${b.value ?? ''}|${b.societal?.direction ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(b);
  }
  return out;
}

function extractRootOwnerTags(node: LogicNode | null): string[] {
  const out = new Set<string>();
  const walk = (n: LogicNode | null) => {
    if (!n) return;
    if (n.kind === 'leaf') {
      if ((n.key === 'tag' || n.key === 'has_or_had_tag') && n.value) {
        const { id } = stripPrefix(n.value);
        if (/^[A-Z0-9]{3,4}$/.test(id)) out.add(id);
      }
      return;
    }
    if (n.kind === 'group') {
      // Only descend into positive groups (AND / OR / CALC_TRUE_IF); never NOT / NOR / NAND
      if (n.op === 'NOT' || n.op === 'NOR' || n.op === 'NAND') return;
      for (const ch of n.children ?? []) walk(ch);
    }
    // Never descend into `scope` nodes (e.g. c:CHI = { ... }, any_neighbor_country = { ... })
  };
  walk(node);
  return Array.from(out);
}

export interface ParsedEventsOutput {
  index: EventIndexItem[];
  chunks: Map<string, Record<string, EventDetail>>;
  usedLocKeys: Set<string>;
}

export function parseAllEvents(
  gameDir: string,
  scriptValues: ScriptValueMap,
  entities: EntityRegistry
): ParsedEventsOutput {
  const files = collectEventFiles(gameDir);
  const onActionMap = parseOnActions(gameDir);

  const indexMap = new Map<string, EventIndexItem>();
  const chunks = new Map<string, Record<string, EventDetail>>();
  const usedLocKeys = new Set<string>();
  const reverseEventCalls = new Map<string, Set<string>>();
  const unscopedParentCalls = new Map<string, Set<string>>();

  for (const file of files) {
    const src = fs.readFileSync(file.fullPath, 'utf-8');
    const root = parseJomini(src);
    let currentNamespace = '';

    for (const top of root.entries) {
      if (!top.key) continue;
      if (top.key === 'namespace' && typeof top.value === 'string') {
        currentNamespace = top.value;
        continue;
      }

      // Events are top-level blocks with dot in key (e.g. flavor_kor.1)
      if (!isBlock(top.value) || !top.key.includes('.')) continue;

      const evBlock = top.value;
      const id = top.key;
      const namespace = id.split('.')[0] || currentNamespace;
      const rawScript = src.slice(top.start, top.end).trim();

      const type = getString(evBlock, 'type') ?? 'country_event';
      const outcomeRaw = getString(evBlock, 'outcome');
      const outcome =
        outcomeRaw === 'positive' || outcomeRaw === 'negative' || outcomeRaw === 'neutral'
          ? outcomeRaw
          : undefined;
      const hidden = getString(evBlock, 'hidden') === 'yes';
      const fireOnlyOnce = getString(evBlock, 'fire_only_once') === 'yes';

      const titleEntry = evBlock.entries.find((e) => e.key === 'title');
      const titleKey =
        titleEntry && typeof titleEntry.value === 'string'
          ? titleEntry.value
          : `${id}.title`;

      const descEntry = evBlock.entries.find((e) => e.key === 'desc');
      let descKey = `${id}.desc`;
      if (descEntry) {
        if (typeof descEntry.value === 'string') {
          descKey = descEntry.value;
        } else if (isBlock(descEntry.value)) {
          // first_valid / triggered_desc -> extract first desc string
          const findFirstDesc = (b: JominiBlock): string | undefined => {
            for (const sub of b.entries) {
              if (sub.key === 'desc' && typeof sub.value === 'string') return sub.value;
              if (isBlock(sub.value)) {
                const found = findFirstDesc(sub.value);
                if (found) return found;
              }
            }
            return undefined;
          };
          descKey = findFirstDesc(descEntry.value) ?? descKey;
        }
      }

      usedLocKeys.add(titleKey);
      usedLocKeys.add(descKey);

      // DHE metadata
      const dheBlock = getBlock(evBlock, 'dynamic_historical_event');
      let dhe: DheMeta | undefined;
      const facetTags = new Set<string>();
      const facetCultures = new Set<string>();
      const facetReligions = new Set<string>();
      const facetAges = new Set<string>();

      if (dheBlock) {
        const dheTags: string[] = [];
        for (const e of dheBlock.entries) {
          if (e.key === 'tag' && typeof e.value === 'string') {
            dheTags.push(e.value);
            facetTags.add(e.value);
          } else if (e.key === 'tags' && isBlock(e.value)) {
            for (const t of getListStrings(e.value)) {
              dheTags.push(t);
              facetTags.add(t);
            }
          }
        }
        const from = getString(dheBlock, 'from');
        const to = getString(dheBlock, 'to');
        const fromYear = parseYear(from);
        const toYear = parseYear(to);
        const mcStr = getString(dheBlock, 'monthly_chance');
        const monthlyChance = mcStr !== undefined && !Number.isNaN(Number(mcStr)) ? Number(mcStr) : undefined;

        dhe = {
          tags: dheTags,
          from,
          to,
          fromYear,
          toYear,
          monthlyChance,
        };

        for (const age of inferAgesFromYears(fromYear, toYear)) {
          facetAges.add(age);
        }
      }

      // Trigger AST + facets
      const triggerBlock = getBlock(evBlock, 'trigger');
      const triggerAst = triggerBlock
        ? parseLogicBlock(triggerBlock, {
            tags: facetTags,
            cultures: facetCultures,
            religions: facetReligions,
            ages: facetAges,
            locKeys: usedLocKeys,
          })
        : null;

      // Collect event-wide unlocks, societal changes, stat changes, triggered events
      const allUnlocks: EventUnlockRef[] = [];
      const allSocietal: SocietalValueChange[] = [];
      const allStats: StatChange[] = [];
      const allTriggeredEvents = new Set<string>();
      const allUnscopedTriggeredEvents = new Set<string>();

      const recordTriggers = (
        list: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }>
      ) => {
        for (const t of list) {
          allTriggeredEvents.add(t.eventId);
          if (!t.scope || t.scope === 'root') {
            allUnscopedTriggeredEvents.add(t.eventId);
          }
        }
      };

      // Immediate effects
      const immBlock = getBlock(evBlock, 'immediate');
      const immTriggers: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }> = [];
      const immediate = immBlock
        ? parseEffectBlock(immBlock, {
            scriptValues,
            entities,
            unlocks: allUnlocks,
            societalChanges: allSocietal,
            statChanges: allStats,
            summaryBadges: [],
            triggersEvents: immTriggers,
            locKeys: usedLocKeys,
          })
        : [];
      recordTriggers(immTriggers);

      // Options
      const optionEntries = getEntries(evBlock, 'option');
      const options: EventOptionDetail[] = [];
      const optionTitleKeys: string[] = [];

      optionEntries.forEach((optEntry: JominiEntry, optIdx: number) => {
        if (!isBlock(optEntry.value)) return;
        const optBlock = optEntry.value;
        const nameKey = getString(optBlock, 'name') ?? `${id}.${String.fromCharCode(97 + optIdx)}`;
        usedLocKeys.add(nameKey);
        optionTitleKeys.push(nameKey);

        const historicalOption = getString(optBlock, 'historical_option') === 'yes' || undefined;
        const optTriggerBlock = getBlock(optBlock, 'trigger');
        const optTrigger = optTriggerBlock ? parseLogicBlock(optTriggerBlock) : null;

        const aiChanceEntry = optBlock.entries.find((e) => e.key === 'ai_chance');
        const aiChance = aiChanceEntry
          ? typeof aiChanceEntry.value === 'string'
            ? aiChanceEntry.value
            : getString(aiChanceEntry.value, 'base') ?? getString(aiChanceEntry.value, 'factor')
          : undefined;

        const optBadges: EffectSummaryBadge[] = [];
        const optTriggers: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }> = [];
        const effectEntries = optBlock.entries.filter(
          (e) =>
            e.key !== 'name' &&
            e.key !== 'trigger' &&
            e.key !== 'ai_chance' &&
            e.key !== 'historical_option' &&
            e.key !== 'highlight' &&
            e.key !== 'fallback'
        );

        const effects = parseEffectBlock(
          { kind: 'block', entries: effectEntries, start: optBlock.start, end: optBlock.end },
          {
            scriptValues,
            entities,
            optionIndex: optIdx,
            unlocks: allUnlocks,
            societalChanges: allSocietal,
            statChanges: allStats,
            summaryBadges: optBadges,
            triggersEvents: optTriggers,
            locKeys: usedLocKeys,
          }
        );

        recordTriggers(optTriggers);

        options.push({
          index: optIdx,
          nameKey,
          historicalOption,
          trigger: optTrigger,
          aiChance,
          effects,
          summaryBadges: deduplicateBadges(optBadges),
          triggersEvents: optTriggers,
          rawScript: src.slice(optEntry.start, optEntry.end).trim(),
        });
      });

      // After effects
      const afterBlock = getBlock(evBlock, 'after');
      const afterTriggers: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }> = [];
      const after = afterBlock
        ? parseEffectBlock(afterBlock, {
            scriptValues,
            entities,
            unlocks: allUnlocks,
            societalChanges: allSocietal,
            statChanges: allStats,
            summaryBadges: [],
            triggersEvents: afterTriggers,
            locKeys: usedLocKeys,
          })
        : [];
      recordTriggers(afterTriggers);

      // Register reverse event links
      for (const targetEvId of allTriggeredEvents) {
        let callers = reverseEventCalls.get(targetEvId);
        if (!callers) {
          callers = new Set();
          reverseEventCalls.set(targetEvId, callers);
        }
        callers.add(id);
      }
      for (const targetEvId of allUnscopedTriggeredEvents) {
        let parents = unscopedParentCalls.get(targetEvId);
        if (!parents) {
          parents = new Set();
          unscopedParentCalls.set(targetEvId, parents);
        }
        parents.add(id);
      }

      const ownerTagSet = new Set<string>();
      if (dhe) {
        for (const t of dhe.tags) ownerTagSet.add(t);
      }
      for (const t of extractRootOwnerTags(triggerAst)) {
        ownerTagSet.add(t);
      }

      const chunkId = computeChunkId(file.category, id);
      const isDhe = Boolean(dhe) || file.category.toLowerCase() === 'dhe';
      const eventDlc = file.dlc ?? findPositiveHasDlc(triggerBlock);

      const detail: EventDetail = {
        id,
        namespace,
        sourceFile: file.relPath,
        category: file.category,
        type,
        outcome,
        hidden,
        fireOnlyOnce,
        isDhe,
        dlc: eventDlc,
        dhe,
        titleKey,
        descKey,
        trigger: triggerAst,
        immediate,
        options,
        after,
        triggeredByEvents: [],
        triggeredByOnActions: Array.from(onActionMap.get(id) ?? []),
        rawScript,
      };

      let chunk = chunks.get(chunkId);
      if (!chunk) {
        chunk = {};
        chunks.set(chunkId, chunk);
      }
      chunk[id] = detail;

      indexMap.set(id, {
        id,
        namespace,
        sourceFile: file.relPath,
        chunkId,
        category: file.category,
        type,
        outcome,
        hidden,
        fireOnlyOnce,
        isDhe,
        dlc: eventDlc,
        dhe,
        titleKey,
        descKey,
        optionTitleKeys,
        ownerTags: Array.from(ownerTagSet),
        tags: Array.from(facetTags),
        cultures: Array.from(facetCultures),
        religions: Array.from(facetReligions),
        ages: Array.from(facetAges),
        unlocks: allUnlocks,
        societalChanges: allSocietal,
        statChanges: allStats,
        triggersEvents: Array.from(allTriggeredEvents),
        triggeredByEvents: [],
        triggeredByOnActions: Array.from(onActionMap.get(id) ?? []),
      });
    }
  }

  const index = Array.from(indexMap.values());

  // Second pass: populate reverse triggeredByEvents
  for (const item of index) {
    const callers = Array.from(reverseEventCalls.get(item.id) ?? []);
    if (callers.length > 0) {
      item.triggeredByEvents = callers;
      const detail = chunks.get(item.chunkId)?.[item.id];
      if (detail) {
        detail.triggeredByEvents = callers;
      }
    }
  }

  // Third pass: propagate ownerTags along unscoped follow-up chains (e.g. flavor_kor.6 -> flavor_kor.7)
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const item of index) {
      if (item.ownerTags.length > 0) continue;
      const parents = unscopedParentCalls.get(item.id);
      if (!parents || parents.size === 0) continue;
      const inherited = new Set<string>();
      for (const pid of parents) {
        const parentItem = indexMap.get(pid);
        if (!parentItem) continue;
        for (const t of parentItem.ownerTags) inherited.add(t);
      }
      if (inherited.size > 0) {
        item.ownerTags = Array.from(inherited);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return { index, chunks, usedLocKeys };
}
