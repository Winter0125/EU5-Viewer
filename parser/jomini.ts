export interface JominiEntry {
  key?: string;
  op?: string; // '=', '!=', '>', '>=', '<', '<=', '?='
  value: JominiValue;
  start: number;
  end: number;
}

export type JominiValue = string | JominiBlock;

export interface JominiBlock {
  kind: 'block';
  tag?: string; // e.g. 'rgb', 'hsv', 'hsv360'
  entries: JominiEntry[];
  start: number;
  end: number;
}

export function isBlock(v: JominiValue | undefined): v is JominiBlock {
  return typeof v === 'object' && v !== null && v.kind === 'block';
}

interface Token {
  type: 'ident' | 'string' | 'op' | 'lbrace' | 'rbrace';
  value: string;
  start: number;
  end: number;
}

const OP_CHARS = new Set(['=', '!', '<', '>', '?']);
const DELIM_CHARS = new Set(['{', '}', '=', '!', '<', '>', '?', '#', '"', ' ', '\t', '\r', '\n']);

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  const len = src.length;
  let i = 0;

  // Strip UTF-8 BOM if present
  if (len > 0 && src.charCodeAt(0) === 0xfeff) {
    i = 1;
  }

  while (i < len) {
    const ch = src[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i++;
      continue;
    }

    // Comment
    if (ch === '#') {
      while (i < len && src[i] !== '\n') i++;
      continue;
    }

    // Braces
    if (ch === '{') {
      tokens.push({ type: 'lbrace', value: '{', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === '}') {
      tokens.push({ type: 'rbrace', value: '}', start: i, end: i + 1 });
      i++;
      continue;
    }

    // Quoted string
    if (ch === '"') {
      const start = i;
      i++;
      let out = '';
      while (i < len && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < len) {
          const next = src[i + 1];
          if (next === 'n') out += '\n';
          else if (next === 't') out += '\t';
          else out += next;
          i += 2;
        } else {
          out += src[i];
          i++;
        }
      }
      if (i < len && src[i] === '"') i++;
      tokens.push({ type: 'string', value: out, start, end: i });
      continue;
    }

    // Operators: =, ==, !=, >=, <=, ?=, >, <
    if (OP_CHARS.has(ch)) {
      const start = i;
      if (i + 1 < len && src[i + 1] === '=') {
        tokens.push({ type: 'op', value: ch + '=', start, end: i + 2 });
        i += 2;
      } else {
        tokens.push({ type: 'op', value: ch, start, end: i + 1 });
        i++;
      }
      continue;
    }

    // Inline math expression @[ ... ]
    if (ch === '@' && i + 1 < len && src[i + 1] === '[') {
      const start = i;
      let depth = 0;
      while (i < len) {
        if (src[i] === '[') depth++;
        else if (src[i] === ']') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      tokens.push({ type: 'ident', value: src.slice(start, i), start, end: i });
      continue;
    }

    // Identifier / number / scoped ref (e.g. c:CHI, culture:korean, 1340.1.1, -0.5, scope:foo.bar)
    const start = i;
    while (i < len && !DELIM_CHARS.has(src[i])) {
      i++;
    }
    const word = src.slice(start, i);
    if (word.length > 0) {
      tokens.push({ type: 'ident', value: word, start, end: i });
    } else {
      // Safety advance on unexpected character
      i++;
    }
  }

  return tokens;
}

const COLOR_TAGS = new Set(['rgb', 'hsv', 'hsv360', 'hex', 'list']);

export function parseJomini(src: string): JominiBlock {
  const tokens = tokenize(src);
  let pos = 0;

  function parseBlock(startOffset: number, tag?: string): JominiBlock {
    const entries: JominiEntry[] = [];

    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'rbrace') {
        const endOffset = tok.end;
        pos++;
        return { kind: 'block', tag, entries, start: startOffset, end: endOffset };
      }

      // Case 1: anonymous block inside a list
      if (tok.type === 'lbrace') {
        pos++;
        const blk = parseBlock(tok.start);
        entries.push({ value: blk, start: tok.start, end: blk.end });
        continue;
      }

      // Case 2: key <op> value
      const next = tokens[pos + 1];
      if ((tok.type === 'ident' || tok.type === 'string') && next && next.type === 'op') {
        const key = tok.value;
        const op = next.value;
        const entryStart = tok.start;
        pos += 2;

        if (pos >= tokens.length) break;
        const valTok = tokens[pos];

        if (valTok.type === 'lbrace') {
          pos++;
          const blk = parseBlock(valTok.start);
          entries.push({ key, op, value: blk, start: entryStart, end: blk.end });
        } else if (
          valTok.type === 'ident' &&
          COLOR_TAGS.has(valTok.value.toLowerCase()) &&
          tokens[pos + 1]?.type === 'lbrace'
        ) {
          const colorTag = valTok.value;
          pos += 2;
          const blk = parseBlock(valTok.start, colorTag);
          entries.push({ key, op, value: blk, start: entryStart, end: blk.end });
        } else if (valTok.type === 'rbrace') {
          // Malformed empty assignment before '}'
          entries.push({ key, op, value: '', start: entryStart, end: next.end });
        } else {
          pos++;
          entries.push({ key, op, value: valTok.value, start: entryStart, end: valTok.end });
        }
        continue;
      }

      // Case 3: tagged block without op e.g. rgb { 1 2 3 }
      if (
        tok.type === 'ident' &&
        COLOR_TAGS.has(tok.value.toLowerCase()) &&
        next?.type === 'lbrace'
      ) {
        pos += 2;
        const blk = parseBlock(tok.start, tok.value);
        entries.push({ value: blk, start: tok.start, end: blk.end });
        continue;
      }

      // Case 4: bare list value (ident or string)
      pos++;
      entries.push({ value: tok.value, start: tok.start, end: tok.end });
    }

    return { kind: 'block', tag, entries, start: startOffset, end: src.length };
  }

  return parseBlock(0);
}

export function getEntry(block: JominiBlock, key: string): JominiEntry | undefined {
  return block.entries.find((e) => e.key === key);
}

export function getEntries(block: JominiBlock, key: string): JominiEntry[] {
  return block.entries.filter((e) => e.key === key);
}

export function getString(block: JominiBlock, key: string): string | undefined {
  const e = getEntry(block, key);
  if (!e || isBlock(e.value)) return undefined;
  return e.value;
}

export function getBlock(block: JominiBlock, key: string): JominiBlock | undefined {
  const e = getEntry(block, key);
  if (!e || !isBlock(e.value)) return undefined;
  return e.value;
}

export function getListStrings(block: JominiBlock): string[] {
  const result: string[] = [];
  for (const e of block.entries) {
    if (!e.key && typeof e.value === 'string') {
      result.push(e.value);
    }
  }
  return result;
}
