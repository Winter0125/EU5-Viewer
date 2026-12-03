import type {
  EntityKind,
  EntityRegistry,
  LocalizationMap,
  ModifierEntry,
  SupportedLanguage,
} from '../../shared/types';

export interface LocContext {
  lang: SupportedLanguage;
  primary: LocalizationMap;
  fallback: LocalizationMap;
  entities: EntityRegistry;
}

export function getRawLoc(ctx: LocContext, key: string): string | undefined {
  return ctx.primary[key] ?? ctx.fallback[key];
}

export function getEntityName(ctx: LocContext, kind: EntityKind, id: string): string {
  const candidates: string[] = [];
  if (kind === 'modifier') {
    candidates.push(`STATIC_MODIFIER_NAME_${id}`, id, `${id}_name`);
  } else if (kind === 'country') {
    candidates.push(id, `${id}_long`, `${id}_name`);
  } else if (kind === 'event') {
    candidates.push(`${id}.title`, id);
  } else if (kind === 'societal_value') {
    candidates.push(`${id}_focus`, id, `${id}_name`, `concept_${id}`);
  } else {
    candidates.push(id, `${id}_name`, `concept_${id}`);
  }

  for (const c of candidates) {
    const val = getRawLoc(ctx, c);
    if (val) return formatLocPlain(ctx, val);
  }
  return humanizeId(id);
}

export function getEntityDesc(ctx: LocContext, kind: EntityKind, id: string): string | undefined {
  const candidates =
    kind === 'modifier'
      ? [`STATIC_MODIFIER_DESC_${id}`, `${id}_desc`]
      : [`${id}_desc`, `${id}_flavor`];
  for (const c of candidates) {
    const val = getRawLoc(ctx, c);
    if (val) return formatLocPlain(ctx, val);
  }
  return undefined;
}

export function getModifierTypeName(ctx: LocContext, modKey: string): string {
  const candidates = [`MODIFIER_TYPE_NAME_${modKey}`, modKey, `concept_${modKey}`];
  for (const c of candidates) {
    const val = getRawLoc(ctx, c);
    if (val) return formatLocPlain(ctx, val);
  }
  return humanizeId(modKey);
}

export function formatModifierEntry(
  ctx: LocContext,
  mod: ModifierEntry
): { label: string; valueText: string; polarity: 'positive' | 'negative' | 'neutral' } {
  const def = ctx.entities.modifierTypes[mod.key];
  const label = getModifierTypeName(ctx, mod.key);

  if (def?.boolean || mod.value === 'yes' || mod.value === 'no') {
    const isYes = mod.value === 'yes' || mod.value === 1;
    return {
      label,
      valueText: isYes ? (ctx.lang === 'korean' ? '허용' : 'Yes') : ctx.lang === 'korean' ? '불가' : 'No',
      polarity: isYes ? 'positive' : 'negative',
    };
  }

  if (typeof mod.value === 'number') {
    const isPercent = Boolean(def?.percent);
    const num = isPercent ? mod.value * 100 : mod.value;
    const decimals = def?.decimals ?? (Number.isInteger(num) ? 0 : 1);
    const formatted = Number(num.toFixed(decimals)).toString();
    const sign = num > 0 ? '+' : '';
    const valueText = `${sign}${formatted}${isPercent ? '%' : ''}`;

    let polarity: 'positive' | 'negative' | 'neutral' = 'neutral';
    if (num !== 0) {
      if (def?.color === 'bad') {
        polarity = num > 0 ? 'negative' : 'positive';
      } else if (def?.color === 'neutral') {
        polarity = 'neutral';
      } else {
        polarity = num > 0 ? 'positive' : 'negative';
      }
    }
    return { label, valueText, polarity };
  }

  return {
    label,
    valueText: String(mod.value),
    polarity: 'neutral',
  };
}

export function humanizeId(id: string): string {
  return id
    .replace(/^[a-z_]+:/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolveBracketExpr(ctx: LocContext, expr: string, depth: number): string {
  // Game concept: [events|e], [opinion|e], [countries|e]
  const pipeIdx = expr.indexOf('|');
  const cleanExpr = pipeIdx >= 0 ? expr.slice(0, pipeIdx) : expr;

  // [GetCountry('CHI').GetLongName] / GetName / GetAdjective / GetNameWithNoTooltip
  const countryMatch = cleanExpr.match(/^GetCountry\('([^']+)'\)(?:\.(\w+))?/);
  if (countryMatch) {
    const tag = countryMatch[1];
    const method = countryMatch[2] ?? '';
    if (method.includes('Adjective')) {
      const adj = getRawLoc(ctx, `${tag}_ADJ`) ?? getRawLoc(ctx, tag);
      return adj ? resolveLocString(ctx, adj, depth + 1) : tag;
    }
    if (method.includes('LongName')) {
      const long = getRawLoc(ctx, `${tag}_long`) ?? getRawLoc(ctx, tag);
      return long ? resolveLocString(ctx, long, depth + 1) : tag;
    }
    return getEntityName(ctx, 'country', tag);
  }

  // [ShowBiasValue('kor_hostile_attitude')]
  const biasMatch = cleanExpr.match(/^ShowBiasValue\('([^']+)'\)/);
  if (biasMatch) {
    const mod = ctx.entities.modifiers[biasMatch[1]];
    const op = mod?.modifiers.find((m) => m.key === 'opinion');
    if (op && typeof op.value === 'number') {
      return `${op.value > 0 ? '+' : ''}${op.value}`;
    }
    return biasMatch[1];
  }

  // [Show...Name('id')] / [Show...NameWithNoTooltip('id')] / [Get...Name('id')] / [...GetEstateName('nobles_estate')]
  const namedMatch = cleanExpr.match(
    /(?:Show\w+Name\w*|Get\w+Name\w*|GetEstateName\w*|GetCulture\w*|GetReligion\w*|GetLocation\w*)\('([^']+)'\)/
  );
  if (namedMatch) {
    const id = namedMatch[1];
    const loc =
      getRawLoc(ctx, id) ??
      getRawLoc(ctx, id.toLowerCase()) ??
      getRawLoc(ctx, `${id}_name`) ??
      getRawLoc(ctx, `STATIC_MODIFIER_NAME_${id}`);
    return loc ? resolveLocString(ctx, loc, depth + 1) : humanizeId(id);
  }

  // [ROOT.GetCountry.GetName...] / [THIS.GetCountry...]
  if (/^(?:ROOT|THIS)\.(?:GetCountry|GetProvince|GetLocation)/i.test(cleanExpr)) {
    if (cleanExpr.includes('FlavorRank')) return ctx.lang === 'korean' ? '국가' : 'Realm';
    if (cleanExpr.includes('Adjective')) return ctx.lang === 'korean' ? '우리' : 'our';
    return ctx.lang === 'korean' ? '우리 국가' : 'Our Country';
  }
  if (/^(?:ROOT|THIS)\.(?:GetRuler|GetCharacter)/i.test(cleanExpr)) {
    return ctx.lang === 'korean' ? '통치자' : 'Ruler';
  }

  // Concept lookup: [character|e] -> concept_character or character
  const conceptLoc =
    getRawLoc(ctx, `concept_${cleanExpr}`) ??
    getRawLoc(ctx, cleanExpr) ??
    getRawLoc(ctx, cleanExpr.toLowerCase());
  if (conceptLoc) {
    return resolveLocString(ctx, conceptLoc, depth + 1);
  }

  // Fallback: handle [scope_name.GetNameWithNoTooltip] / [scope_name.GetName] / [scope_name.GetAdjective]
  const dotParts = cleanExpr.split('.');
  const lastSeg = dotParts[dotParts.length - 1] ?? cleanExpr;
  if (
    dotParts.length >= 2 &&
    /^Get(?:Name|LongName|Adjective|Title|FullName|ShortName|FlavorRank|DynastyName)/i.test(lastSeg)
  ) {
    const subject = dotParts[dotParts.length - 2];
    const subjectLoc =
      getRawLoc(ctx, subject) ??
      getRawLoc(ctx, `${subject}_name`) ??
      getRawLoc(ctx, `concept_${subject}`);
    if (subjectLoc) return resolveLocString(ctx, subjectLoc, depth + 1);

    const commonScopeLabelsKo: Record<string, string> = {
      target_character: '대상 인물',
      target_country: '대상 국가',
      target_location: '대상 지역',
      target_province: '대상 주',
      target_ruler: '대상 통치자',
      target_heir: '대상 후계자',
      target_religion: '대상 종교',
      target_culture: '대상 문화',
      target_estate: '대상 계층',
      target_market: '대상 시장',
      from_country: '상대 국가',
      actor: '행위국',
      recipient: '대상국',
      owner: '소유국',
      capital: '수도',
      ruler: '통치자',
      heir: '후계자',
    };
    const keyLower = subject.toLowerCase();
    if (ctx.lang === 'korean' && keyLower in commonScopeLabelsKo) {
      return commonScopeLabelsKo[keyLower];
    }
    return humanizeId(subject);
  }

  return humanizeId(lastSeg.replace(/^Get/, ''));
}

export function resolveLocString(ctx: LocContext, raw: string, depth = 0): string {
  if (!raw || depth > 4) return raw;

  // 1. Resolve $key$ references
  let out = raw.replace(/\$([A-Za-z0-9_.\-]+)(?:\|[^$]*)?\$/g, (_m, key: string) => {
    const found = getRawLoc(ctx, key);
    return found ? resolveLocString(ctx, found, depth + 1) : humanizeId(key);
  });

  // 2. Resolve [ ... ] bracket expressions
  out = out.replace(/\[([^\[\]]+)\]/g, (_m, inner: string) =>
    resolveBracketExpr(ctx, inner, depth + 1)
  );

  // 3. Remove icon tags like @gold! or @stability!
  out = out.replace(/@([A-Za-z0-9_]+)!/g, '');

  return out;
}

export interface RichTextSegment {
  text: string;
  tone?: 'red' | 'green' | 'yellow' | 'blue' | 'bold' | 'muted';
}

const COLOR_CODE_MAP: Record<string, RichTextSegment['tone']> = {
  R: 'red',
  red: 'red',
  N: 'red',
  negative_value: 'red',
  G: 'green',
  green: 'green',
  P: 'green',
  positive_value: 'green',
  Y: 'yellow',
  yellow: 'yellow',
  W: 'bold',
  bold: 'bold',
  high: 'bold',
  B: 'blue',
  blue: 'blue',
  L: 'muted',
  weak: 'muted',
};

export function formatLocPlain(ctx: LocContext, rawOrKey: string, isKey = false): string {
  const raw = isKey ? getRawLoc(ctx, rawOrKey) ?? rawOrKey : rawOrKey;
  const resolved = resolveLocString(ctx, raw);
  return resolved
    .replace(/#(?:[A-Za-z_]+)\s*/g, '')
    .replace(/#!/g, '')
    .replace(/\s+/g, (m) => (m.includes('\n') ? '\n' : ' '))
    .trim();
}

export function formatLocRich(ctx: LocContext, rawOrKey: string, isKey = false): RichTextSegment[] {
  const raw = isKey ? getRawLoc(ctx, rawOrKey) ?? rawOrKey : rawOrKey;
  const resolved = resolveLocString(ctx, raw);
  const segments: RichTextSegment[] = [];

  const tokenRegex = /#([A-Za-z_]+)\s*|#!/g;
  let lastIndex = 0;
  const toneStack: Array<RichTextSegment['tone']> = [];
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(resolved)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: resolved.slice(lastIndex, match.index),
        tone: toneStack[toneStack.length - 1],
      });
    }
    if (match[0] === '#!') {
      toneStack.pop();
    } else {
      const code = match[1];
      toneStack.push(COLOR_CODE_MAP[code] ?? 'bold');
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < resolved.length) {
    segments.push({
      text: resolved.slice(lastIndex),
      tone: toneStack[toneStack.length - 1],
    });
  }

  return segments;
}

export const STAT_LABELS_KO: Record<string, string> = {
  stability: '안정도',
  prestige: '위신',
  legitimacy: '정통성',
  republican_tradition: '공화국 전통',
  devotion: '신앙심',
  horde_unity: '유목민 단결도',
  government_power: '정부 권력',
  gold: '두카트(금화)',
  manpower: '인력',
  sailors: '선원',
  diplomats: '외교관',
  army_tradition: '육군 전통',
  navy_tradition: '해군 전통',
  inflation: '인플레이션',
  war_exhaustion: '전쟁 피로도',
  research_progress: '연구 진척도',
  estate_satisfaction: '계층 만족도',
  opinion: '국가 의견',
  karma: '업보',
  righteousness: '정의',
  harmony: '조화',
  honor: '명예',
  doom: '파멸',
  religious_influence: '종교 영향력',
  complacency: '안일함',
  antagonism: '적대감',
};

export function getStatLabel(ctx: LocContext, statKey: string): string {
  if (ctx.lang === 'korean' && statKey in STAT_LABELS_KO) {
    return STAT_LABELS_KO[statKey];
  }
  const loc = getRawLoc(ctx, statKey) ?? getRawLoc(ctx, `concept_${statKey}`);
  if (loc) return formatLocPlain(ctx, loc);
  return humanizeId(statKey);
}
