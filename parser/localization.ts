import fs from 'node:fs';
import path from 'node:path';
import type { LocalizationMap, SupportedLanguage } from '../shared/types.ts';

function collectYmlFiles(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip qa_debug localization to save memory/space
      if (entry.name.toLowerCase() === 'qa_debug') continue;
      collectYmlFiles(full, out);
    } else if (entry.name.endsWith('.yml')) {
      out.push(full);
    }
  }
}

/**
 * Fast line-by-line Paradox .yml localization parser.
 * Handles UTF-8 BOM, optional version digits (key:0 "val" or key: "val"),
 * escaped quotes inside values, and trailing comments.
 */
export function parseParadoxYml(content: string, out: LocalizationMap): void {
  const clean = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const lines = clean.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    if (!key || key.startsWith('l_')) continue;

    const rest = trimmed.slice(colonIdx + 1);
    const firstQuote = rest.indexOf('"');
    if (firstQuote === -1) continue;

    // Scan for the closing unescaped quote (Paradox puts last quote before optional # comment)
    let endQuote = -1;
    for (let i = rest.length - 1; i > firstQuote; i--) {
      if (rest[i] === '"') {
        // Count preceding backslashes
        let bs = 0;
        for (let j = i - 1; j > firstQuote && rest[j] === '\\'; j--) bs++;
        if (bs % 2 === 0) {
          endQuote = i;
          break;
        }
      }
    }

    if (endQuote === -1) continue;
    const rawVal = rest.slice(firstQuote + 1, endQuote);
    const value = rawVal.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t');
    out[key] = value;
  }
}

export function loadLanguageLocalization(gameDir: string, lang: SupportedLanguage): LocalizationMap {
  const map: LocalizationMap = {};
  const roots = [
    path.join(gameDir, 'main_menu', 'localization', lang),
    path.join(gameDir, 'in_game', 'localization', lang),
    path.join(gameDir, 'in_game', 'localization', 'jomini', lang),
  ];

  // Include all DLC localization roots (e.g. D000_shared, D008_fate_of_the_phoenix, D009_across_the_pillars)
  const dlcRoot = path.join(gameDir, 'dlc');
  if (fs.existsSync(dlcRoot)) {
    const dlcDirs = fs
      .readdirSync(dlcRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const dlcName of dlcDirs) {
      roots.push(path.join(dlcRoot, dlcName, 'main_menu', 'localization', lang));
      roots.push(path.join(dlcRoot, dlcName, 'main_menu', 'localization', 'dlc', lang));
      roots.push(path.join(dlcRoot, dlcName, 'in_game', 'localization', lang));
    }
  }

  const files: string[] = [];
  for (const r of roots) {
    collectYmlFiles(r, files);
  }

  // Deterministic order: non-replace first, replace later
  files.sort((a, b) => {
    const aRep = a.includes('replace') ? 1 : 0;
    const bRep = b.includes('replace') ? 1 : 0;
    return aRep - bRep || a.localeCompare(b);
  });

  for (const f of files) {
    const content = fs.readFileSync(f, 'utf-8');
    parseParadoxYml(content, map);
  }

  return map;
}

const REF_PATTERNS = [
  /\$([A-Za-z0-9_.\-]+)\$/g,
  /\[(?:Show\w+Name\w*|GetCountry|GetCulture\w*|GetReligion\w*|GetLocation\w*|GetEstateName\w*|Get\w+Name\w*|ShowBiasValue)\('([A-Za-z0-9_.\-]+)'\)/g,
  /\[([A-Za-z0-9_]+)\|[A-Za-z]+\]/g,
];

/**
 * Given a set of seed localization keys and the full localization map (usually English or Korean),
 * transitively discovers all referenced $key$, [Show...Name('id')], and [concept|e] keys
 * so the pruned per-language JSON resolves rich EU5 formatted strings completely.
 */
export function expandReferencedLocKeys(
  seedKeys: Set<string>,
  referenceMap: LocalizationMap
): Set<string> {
  const result = new Set<string>(seedKeys);
  const queue = Array.from(seedKeys);
  let head = 0;

  while (head < queue.length) {
    const key = queue[head++];
    const text = referenceMap[key];
    if (!text) continue;

    for (const pattern of REF_PATTERNS) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        const ref = match[1];
        const refLower = ref.toLowerCase();
        const candidates = [ref, refLower, `${ref}_name`, `${refLower}_name`, `concept_${refLower}`, `MODIFIER_TYPE_NAME_${ref}`];
        for (const cand of candidates) {
          if (cand in referenceMap && !result.has(cand)) {
            result.add(cand);
            queue.push(cand);
          }
        }
      }
    }
  }

  return result;
}

export function pruneLocalization(
  fullMap: LocalizationMap,
  keepKeys: Set<string>,
  fallbackMap?: LocalizationMap
): LocalizationMap {
  const out: LocalizationMap = {};
  for (const key of keepKeys) {
    if (key in fullMap) {
      out[key] = fullMap[key];
    } else if (fallbackMap && key in fallbackMap) {
      // Only include fallback when writing non-English or let frontend fallback to English
      // Keeping it omitted saves duplicate bytes across 10 languages!
    }
  }
  return out;
}
