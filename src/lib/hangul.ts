const CHOSUNG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

const CHOSUNG_SET = new Set(CHOSUNG);

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

export function extractChosung(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= HANGUL_START && code <= HANGUL_END) {
      const idx = Math.floor((code - HANGUL_START) / 588);
      out += CHOSUNG[idx];
    } else {
      out += input[i].toLowerCase();
    }
  }
  return out;
}

export function isChosungOnlyQuery(query: string): boolean {
  const trimmed = query.replace(/\s+/g, '');
  if (!trimmed) return false;
  let hasChosung = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (CHOSUNG_SET.has(ch)) {
      hasChosung = true;
    } else if (ch.charCodeAt(0) >= HANGUL_START && ch.charCodeAt(0) <= HANGUL_END) {
      return false;
    }
  }
  return hasChosung;
}

export function matchesTextOrChosung(
  targetLower: string,
  targetChosung: string,
  queryLower: string,
  queryIsChosung: boolean
): boolean {
  if (!queryLower) return true;
  if (targetLower.includes(queryLower)) return true;
  if (queryIsChosung && targetChosung.includes(queryLower)) return true;
  return false;
}
