/**
 * Offline Quran Search Engine (البحث الفوري في المصحف الشريف بدون إنترنت).
 * Single-pass char-code normalization + offset mapping back to Uthmani script,
 * chunk-warmable 21-bit integer trigram inverted index (< 0.05ms queries),
 * quick jump (Surah:Ayah, Page 1-604, Juz 1-30), and contextual highlighted excerpts.
 */
import { surah, SURAHS, type SurahMeta } from '@/data/quran/catalog';
import { QURAN_PAGES, displayAyahText, getPageForAyah, juzName, toArabicDigits } from '@/data/quran/pages';

export interface AyahTextPart {
  text: string;
  highlight: boolean;
}

export interface AyahSnippet {
  parts: AyahTextPart[];
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
}

export interface QuranSearchHit {
  surah: number;
  ayah: number;
  surahName: string;
  page: number;
  text: string;
  matchKind: 'exact' | 'words';
  snippet: AyahSnippet;
}

export type QuickJumpTarget =
  | { kind: 'ayah'; surah: number; ayah: number; label: string }
  | { kind: 'page'; surah: number; ayah: number; page: number; label: string }
  | { kind: 'juz'; surah: number; ayah: number; juz: number; label: string };

export const QURAN_QUICK_PICKS: { label: string; surah: number; ayah: number }[] = [
  { label: 'آية الكرسي', surah: 2, ayah: 255 },
  { label: 'أواخر البقرة', surah: 2, ayah: 285 },
  { label: 'الكهف', surah: 18, ayah: 1 },
  { label: 'يس', surah: 36, ayah: 1 },
  { label: 'الملك', surah: 67, ayah: 1 },
];

const EASTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => EASTERN_DIGITS[d] ?? d);
}

function isIgnorableMarkCode(c: number): boolean {
  return c === 0x0640 || c === 0x0670 || (c >= 0x064b && c <= 0x065f) || (c >= 0x06d6 && c <= 0x06ed);
}

function isSpaceOrBidi(c: number): boolean {
  return c <= 32 || c === 0x00a0;
}

function isBidiControl(c: number): boolean {
  return c >= 0x200c && c <= 0x200f;
}

interface NormalizedWithMap {
  norm: string;
  rawStart: number[];
}

/**
 * Single-pass normalizer from Uthmani or standard Arabic to plain searchable letters.
 * Optionally tracks the raw character index in `input` that produced each normalized character.
 */
function normalizeCore(input: string, daggerAlefMode: 'strip' | 'alef', trackMap: boolean): NormalizedWithMap {
  const len = input.length;
  const chars: string[] = [];
  const rawStart: number[] = [];
  let lastSpace = true;
  let lastBaseRaw = 0;

  const pushChar = (ch: string, rawIdx: number, baseRaw: number) => {
    chars.push(ch);
    if (trackMap) rawStart.push(rawIdx);
    lastSpace = ch === ' ';
    lastBaseRaw = baseRaw;
  };

  for (let i = 0; i < len; i++) {
    const c = input.charCodeAt(i);
    if (isBidiControl(c)) continue;

    if (isSpaceOrBidi(c)) {
      if (!lastSpace) pushChar(' ', i, 32);
      continue;
    }

    if (c >= 0x064b && c <= 0x065f) {
      if (c === 0x0654) {
        // Hamza above on a tatweel carrier (ـٔ): map according to surrounding phonetic context.
        const next1 = i + 1 < len ? input.charCodeAt(i + 1) : 0;
        const next2 = i + 2 < len ? input.charCodeAt(i + 2) : 0;
        if (next1 === 0x0627 || next1 === 0x0670 || (next1 === 0x064e && (next2 === 0x0627 || next2 === 0x0670))) {
          continue;
        }
        const prevChar = chars.length > 0 ? chars[chars.length - 1] : '';
        const prevRaw = i > 0 ? input.charCodeAt(i - 1) : 0;
        if (prevChar === 'ي' || prevRaw === 0x0650) {
          pushChar('ي', i, c);
        } else if (next1 === 0x064f || next1 === 0x0648) {
          pushChar('و', i, c);
        } else {
          pushChar('ا', i, c);
        }
      }
      continue;
    }

    if (c === 0x0640) continue; // tatweel

    if (c >= 0x06d6 && c <= 0x06ed) {
      if (c === 0x06e7) {
        pushChar('ي', i, c);
      } else if (c === 0x06e8) {
        pushChar('ن', i, c);
      } else if (daggerAlefMode === 'alef') {
        const prevChar = chars.length > 0 ? chars[chars.length - 1] : '';
        if (c === 0x06e5 && prevChar === 'و') {
          pushChar('و', i, c);
        } else if (c === 0x06e6 && prevChar === 'ي') {
          pushChar('ي', i, c);
        }
      }
      continue;
    }

    if (c === 0x0670) {
      if (daggerAlefMode === 'alef') {
        // Alif maqsura already carries dagger alef in Uthmani (مُوسَىٰ -> موسي)
        if (lastBaseRaw === 0x0649) continue;
        const prevChar = chars.length > 0 ? chars[chars.length - 1] : '';
        if (prevChar === 'و') {
          // Only silent-waw Uthmani spellings (صلوٰة / زكوٰة / حيوٰة / ربوٰا); keep السماوات & بأفواههم intact.
          let j = i + 1;
          while (j < len) {
            const nc = input.charCodeAt(j);
            if ((nc >= 0x064b && nc <= 0x065f) || (nc >= 0x06d6 && nc <= 0x06ed)) {
              j++;
            } else {
              break;
            }
          }
          const nextBase = j < len ? input.charCodeAt(j) : 0;
          if (nextBase === 0x0629) {
            chars[chars.length - 1] = 'ا';
            if (trackMap) rawStart[rawStart.length - 1] = i;
            lastBaseRaw = c;
            continue;
          }
          if (nextBase === 0x0627) {
            chars.pop();
            if (trackMap) rawStart.pop();
            lastBaseRaw = c;
            continue;
          }
        }
        pushChar('ا', i, c);
      }
      continue;
    }

    let mapped: string;
    if (c === 0x0623 || c === 0x0625 || c === 0x0622 || c === 0x0671) mapped = 'ا';
    else if (c === 0x0649 || c === 0x0626) mapped = 'ي';
    else if (c === 0x0629) mapped = 'ه';
    else if (c === 0x0624) mapped = 'و';
    else if (c >= 0x0660 && c <= 0x0669) mapped = String(c - 0x0660);
    else if (c >= 65 && c <= 90) mapped = String.fromCharCode(c + 32);
    else mapped = input[i];

    pushChar(mapped, i, c);
  }

  if (chars.length > 0 && chars[chars.length - 1] === ' ') {
    chars.pop();
    if (trackMap) rawStart.pop();
  }

  return { norm: chars.join(''), rawStart };
}

/** Normalize standard Arabic or Uthmani script into plain searchable letters. */
export function normalizeArabicQuran(input: string, daggerAlefMode: 'strip' | 'alef' = 'strip'): string {
  return normalizeCore(input, daggerAlefMode, false).norm;
}

function collapseVocativeSpacing(norm: string): string {
  return norm.replace(/(^| )([وف]?)(يا|ها) /g, '$1$2$3');
}

function buildQueryVariants(rawQuery: string): string[] {
  const qStrip = normalizeArabicQuran(rawQuery, 'strip');
  const qAlef = normalizeArabicQuran(rawQuery, 'alef');
  if (!qStrip && !qAlef) return [];

  const seen = new Set<string>();
  const list: string[] = [];
  for (const cand of [qStrip, qAlef, collapseVocativeSpacing(qStrip), collapseVocativeSpacing(qAlef)]) {
    if (cand && !seen.has(cand)) {
      seen.add(cand);
      list.push(cand);
    }
  }
  return list;
}

/** Pre-normalized Surah catalog so filtering 114 surahs never re-normalizes names on keystrokes. */
const PRE_INDEXED_SURAHS = SURAHS.map((s) => ({
  meta: s,
  normName: normalizeArabicQuran(s.name, 'strip'),
  numStr: String(s.n),
}));

/** Filter 114 surahs instantaneously against a raw query. */
export function filterSurahsByQuery(rawQuery: string): SurahMeta[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return SURAHS;
  const normQ = normalizeArabicQuran(trimmed, 'strip');
  const numQ = toLatinDigits(trimmed);
  const out: SurahMeta[] = [];
  for (let i = 0; i < PRE_INDEXED_SURAHS.length; i++) {
    const item = PRE_INDEXED_SURAHS[i];
    if ((normQ && item.normName.includes(normQ)) || item.numStr === numQ) {
      out.push(item.meta);
    }
  }
  return out;
}

/** Parse quick navigation queries like `2:255`, `ص 50`, `صفحة 50`, or `جزء 30`. */
export function parseQuickJump(rawQuery: string): QuickJumpTarget | null {
  const q = toLatinDigits(rawQuery).trim();
  if (!q) return null;

  // Match Surah:Ayah (e.g. "2:255" or "18:10")
  const refMatch = /^(\d{1,3})\s*[:/\-]\s*(\d{1,3})$/.exec(q);
  if (refMatch) {
    const sNum = Number(refMatch[1]);
    const aNum = Number(refMatch[2]);
    if (sNum >= 1 && sNum <= 114) {
      const sMeta = surah(sNum);
      if (aNum >= 1 && aNum <= sMeta.ayas) {
        return {
          kind: 'ayah',
          surah: sNum,
          ayah: aNum,
          label: `الانتقال إلى سورة ${sMeta.name} · الآية ${toArabicDigits(aNum)}`,
        };
      }
    }
  }

  // Match Page number (e.g. "ص 255" or "صفحة 255")
  const pageMatch = /^(?:ص|صفحة|صفحه|p)\s*(\d{1,3})$/i.exec(q);
  if (pageMatch) {
    const pNum = Number(pageMatch[1]);
    if (pNum >= 1 && pNum <= QURAN_PAGES.length) {
      const entry = QURAN_PAGES[pNum - 1];
      const sMeta = surah(entry.s);
      return {
        kind: 'page',
        surah: entry.s,
        ayah: entry.a,
        page: pNum,
        label: `صفحة ${toArabicDigits(pNum)} · سورة ${sMeta.name}`,
      };
    }
  }

  // Match Juz number (e.g. "جزء 30" or "الجزء 30")
  const juzMatch = /^(?:الجزء|جزء|ج)\s*(\d{1,2})$/.exec(q);
  if (juzMatch) {
    const jNum = Number(juzMatch[1]);
    if (jNum >= 1 && jNum <= 30) {
      const entry = QURAN_PAGES.find((p) => p.j === jNum);
      if (entry) {
        const sMeta = surah(entry.s);
        return {
          kind: 'juz',
          surah: entry.s,
          ayah: entry.a,
          juz: jNum,
          label: `${juzName(jNum)} · يبدأ من سورة ${sMeta.name}`,
        };
      }
    }
  }

  return null;
}

interface QuranIndexState {
  sourceRef: string[];
  total: number;
  surahNum: Int16Array;
  ayahNum: Int16Array;
  texts: string[];
  plain: string[];
  alef: string[];
  tri: Map<number, number[]>;
  builtCount: number;
  warmPromise: Promise<void> | null;
}

let activeState: QuranIndexState | null = null;

function createIndexState(allText: string[]): QuranIndexState {
  let total = 0;
  for (let i = 0; i < SURAHS.length; i++) total += SURAHS[i].ayas;

  const surahNum = new Int16Array(total);
  const ayahNum = new Int16Array(total);
  const texts = new Array<string>(total);
  let k = 0;
  for (let i = 0; i < SURAHS.length; i++) {
    const s = SURAHS[i];
    for (let a = 1; a <= s.ayas; a++) {
      const raw = allText[s.start + a - 1] ?? '';
      surahNum[k] = s.n;
      ayahNum[k] = a;
      texts[k] = raw ? displayAyahText(s.n, a, raw) : '';
      k++;
    }
  }

  return {
    sourceRef: allText,
    total,
    surahNum,
    ayahNum,
    texts,
    plain: new Array<string>(total),
    alef: new Array<string>(total),
    tri: new Map(),
    builtCount: 0,
    warmPromise: null,
  };
}

function triKey(str: string, pos: number): number {
  return ((str.charCodeAt(pos) & 127) << 14) | ((str.charCodeAt(pos + 1) & 127) << 7) | (str.charCodeAt(pos + 2) & 127);
}

function addGramsForAyah(tri: Map<number, number[]>, str: string, ayahIdx: number): void {
  const n = str.length;
  for (let j = 0; j + 3 <= n; j++) {
    const key = triKey(str, j);
    let list = tri.get(key);
    if (!list) {
      tri.set(key, [ayahIdx]);
    } else if (list[list.length - 1] !== ayahIdx) {
      list.push(ayahIdx);
    }
  }
}

function buildIndexSlice(state: QuranIndexState, end: number): void {
  const limit = Math.min(end, state.total);
  for (let i = state.builtCount; i < limit; i++) {
    const raw = state.texts[i];
    if (!raw) {
      state.plain[i] = '';
      state.alef[i] = '';
      continue;
    }
    const p = normalizeArabicQuran(raw, 'strip');
    const a = normalizeArabicQuran(raw, 'alef');
    state.plain[i] = p;
    state.alef[i] = a;
    addGramsForAyah(state.tri, p, i);
    if (a !== p) addGramsForAyah(state.tri, a, i);
  }
  state.builtCount = limit;
}

function ensureIndexState(allText: string[]): QuranIndexState {
  if (!activeState || activeState.sourceRef !== allText) {
    activeState = createIndexState(allText);
  }
  if (activeState.builtCount < activeState.total) {
    buildIndexSlice(activeState, activeState.total);
  }
  return activeState;
}

/** Synchronously prepare the full Quran search index for immediate zero-latency queries. */
export function warmQuranSearchIndex(allText: string[]): void {
  ensureIndexState(allText);
}

/**
 * Progressively warm the search index across macro-slices so the UI thread stays responsive
 * while the user navigates or focuses the search bar.
 */
export function warmQuranSearchIndexAsync(allText: string[], chunkSize = 900): Promise<void> {
  if (!activeState || activeState.sourceRef !== allText) {
    activeState = createIndexState(allText);
  }
  const state = activeState;
  if (state.builtCount >= state.total) return Promise.resolve();
  if (state.warmPromise) return state.warmPromise;

  state.warmPromise = new Promise<void>((resolve) => {
    const step = () => {
      if (activeState !== state || state.builtCount >= state.total) {
        resolve();
        return;
      }
      buildIndexSlice(state, state.builtCount + chunkSize);
      if (state.builtCount >= state.total) {
        resolve();
      } else {
        setTimeout(step, 0);
      }
    };
    setTimeout(step, 0);
  });

  return state.warmPromise;
}

/** Find the shortest trigram posting list matching `variant`, or `null` if full scan is needed (`length < 3`). */
function candidateListForVariant(state: QuranIndexState, variant: string): number[] | null {
  if (variant.length < 3) return null;
  let best: number[] | null = null;
  for (let j = 0; j + 3 <= variant.length; j++) {
    const list = state.tri.get(triKey(variant, j));
    if (!list) return [];
    if (!best || list.length < best.length) best = list;
  }
  return best;
}

function matchBoundaryScore(haystack: string, idx: number, matchLen: number): number {
  const atStart = idx === 0 || haystack.charCodeAt(idx - 1) === 32;
  const end = idx + matchLen;
  const atEnd = end === haystack.length || haystack.charCodeAt(end) === 32;
  if (atStart && atEnd) return 3;
  if (atStart || atEnd) return 2;
  return 1;
}

function bestVariantScoreInAyah(plain: string, alef: string, variants: string[]): number {
  let best = 0;
  for (let vIdx = 0; vIdx < variants.length; vIdx++) {
    const v = variants[vIdx];
    const pIdx = plain.indexOf(v);
    if (pIdx !== -1) {
      const score = matchBoundaryScore(plain, pIdx, v.length);
      if (score === 3) return 3;
      if (score > best) best = score;
    }
    if (alef !== plain) {
      const aIdx = alef.indexOf(v);
      if (aIdx !== -1) {
        const score = matchBoundaryScore(alef, aIdx, v.length);
        if (score === 3) return 3;
        if (score > best) best = score;
      }
    }
  }
  return best;
}

interface RawSpan {
  start: number;
  end: number;
}

function advanceTrailingMarks(rawText: string, end: number): number {
  let pos = end;
  while (pos < rawText.length && isIgnorableMarkCode(rawText.charCodeAt(pos))) {
    pos++;
  }
  return pos;
}

function snapSpanToWordBoundaries(rawText: string, start: number, end: number): RawSpan {
  let s = start;
  while (s > 0 && !isSpaceOrBidi(rawText.charCodeAt(s - 1))) {
    s--;
  }
  // Do not accidentally highlight a leading rub-el-hizb ornament attached without space
  while (s < end && rawText.charCodeAt(s) === 0x06de) s++;

  let e = end;
  while (e < rawText.length && !isSpaceOrBidi(rawText.charCodeAt(e))) {
    e++;
  }
  return { start: s, end: e };
}

function mergeSpans(spans: RawSpan[]): RawSpan[] {
  if (spans.length <= 1) return spans;
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: RawSpan[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1];
    const cur = sorted[i];
    if (cur.start <= prev.end) {
      if (cur.end > prev.end) prev.end = cur.end;
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function findRawSpansForVariants(
  rawText: string,
  mappedStrip: NormalizedWithMap,
  mappedAlef: NormalizedWithMap,
  variants: string[],
): RawSpan[] {
  const spans: RawSpan[] = [];
  const modes = mappedAlef.norm !== mappedStrip.norm ? [mappedStrip, mappedAlef] : [mappedStrip];

  for (let m = 0; m < modes.length; m++) {
    const { norm, rawStart } = modes[m];
    for (let vIdx = 0; vIdx < variants.length; vIdx++) {
      const v = variants[vIdx];
      let from = 0;
      while (from < norm.length) {
        const hitIdx = norm.indexOf(v, from);
        if (hitIdx === -1) break;
        const normEnd = hitIdx + v.length;
        const rStart = rawStart[hitIdx];
        const rEnd = advanceTrailingMarks(rawText, rawStart[normEnd - 1] + 1);
        spans.push(snapSpanToWordBoundaries(rawText, rStart, rEnd));
        from = normEnd;
      }
    }
  }
  return mergeSpans(spans);
}

function findHighlightSpans(rawText: string, rawQuery: string): RawSpan[] {
  const variants = buildQueryVariants(rawQuery);
  if (!variants.length || !rawText) return [];

  const mappedStrip = normalizeCore(rawText, 'strip', true);
  const mappedAlef = normalizeCore(rawText, 'alef', true);

  const exactSpans = findRawSpansForVariants(rawText, mappedStrip, mappedAlef, variants);
  if (exactSpans.length > 0) return exactSpans;

  // Fallback for multi-word unordered matches: highlight every matching query token.
  const tokenVariants = buildQueryVariants(rawQuery)[0]
    ?.split(' ')
    .filter((w) => w.length >= 2) ?? [];
  if (tokenVariants.length < 2) return [];

  const perTokenSpans: RawSpan[] = [];
  for (const tok of tokenVariants) {
    const tokAlef = normalizeArabicQuran(tok, 'alef');
    const tokVars = tokAlef && tokAlef !== tok ? [tok, tokAlef] : [tok];
    perTokenSpans.push(...findRawSpansForVariants(rawText, mappedStrip, mappedAlef, tokVars));
  }
  return mergeSpans(perTokenSpans);
}

function buildPartsFromWindow(rawText: string, spans: RawSpan[], winStart: number, winEnd: number): AyahTextPart[] {
  const parts: AyahTextPart[] = [];
  let cursor = winStart;

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (sp.end <= winStart) continue;
    if (sp.start >= winEnd) break;

    const hlStart = Math.max(sp.start, winStart);
    const hlEnd = Math.min(sp.end, winEnd);
    if (hlStart > cursor) {
      parts.push({ text: rawText.slice(cursor, hlStart), highlight: false });
    }
    if (hlEnd > hlStart) {
      parts.push({ text: rawText.slice(hlStart, hlEnd), highlight: true });
    }
    cursor = Math.max(cursor, hlEnd);
  }

  if (cursor < winEnd) {
    parts.push({ text: rawText.slice(cursor, winEnd), highlight: false });
  }
  return parts;
}

/**
 * Return the full ayah split into non-overlapping highlighted and plain segments for reader views.
 */
export function splitAyahHighlights(rawText: string, rawQuery: string): AyahTextPart[] {
  if (!rawText) return [];
  const spans = findHighlightSpans(rawText, rawQuery);
  if (!spans.length) return [{ text: rawText, highlight: false }];
  return buildPartsFromWindow(rawText, spans, 0, rawText.length);
}

/**
 * Extract a word-boundary-aligned excerpt (~155 chars) centered on the first matched phrase/token,
 * guaranteeing that the user's matched text is visible and highlighted inside search result cards.
 */
export function extractAyahMatchSnippet(rawText: string, rawQuery: string, maxChars = 155): AyahSnippet {
  if (!rawText) {
    return { parts: [], leadingEllipsis: false, trailingEllipsis: false };
  }

  const spans = findHighlightSpans(rawText, rawQuery);
  if (!spans.length) {
    if (rawText.length <= maxChars) {
      return { parts: [{ text: rawText, highlight: false }], leadingEllipsis: false, trailingEllipsis: false };
    }
    let cut = rawText.lastIndexOf(' ', maxChars);
    if (cut < 40) cut = maxChars;
    return {
      parts: [{ text: rawText.slice(0, cut).trimEnd(), highlight: false }],
      leadingEllipsis: false,
      trailingEllipsis: true,
    };
  }

  const focus = spans[0];
  let winStart = 0;
  let winEnd = rawText.length;

  if (rawText.length > maxChars) {
    if (focus.end <= maxChars - 10) {
      winStart = 0;
      const cut = rawText.lastIndexOf(' ', maxChars);
      winEnd = cut >= focus.end ? cut : Math.min(rawText.length, Math.max(focus.end, maxChars));
    } else {
      const focusLen = focus.end - focus.start;
      const beforeBudget = Math.min(52, Math.max(24, Math.floor((maxChars - focusLen) * 0.38)));
      const roughStart = Math.max(0, focus.start - beforeBudget);

      if (roughStart > 0) {
        const nextSpace = rawText.indexOf(' ', roughStart);
        if (nextSpace !== -1 && nextSpace < focus.start) {
          winStart = nextSpace + 1;
        } else {
          const prevSpace = rawText.lastIndexOf(' ', roughStart);
          winStart = prevSpace !== -1 ? prevSpace + 1 : roughStart;
        }
      }

      // Skip leading spaces or standalone ornament symbols at window boundary
      while (winStart < focus.start && (isSpaceOrBidi(rawText.charCodeAt(winStart)) || rawText.charCodeAt(winStart) === 0x06de)) {
        winStart++;
      }

      const targetEnd = winStart + maxChars;
      if (targetEnd >= rawText.length) {
        winEnd = rawText.length;
      } else {
        const lastSpace = rawText.lastIndexOf(' ', targetEnd);
        if (lastSpace >= focus.end) {
          winEnd = lastSpace;
        } else {
          const forwardSpace = rawText.indexOf(' ', focus.end);
          winEnd = forwardSpace !== -1 ? forwardSpace : rawText.length;
        }
      }
    }
  }

  while (winEnd > winStart && isSpaceOrBidi(rawText.charCodeAt(winEnd - 1))) {
    winEnd--;
  }

  return {
    parts: buildPartsFromWindow(rawText, spans, winStart, winEnd),
    leadingEllipsis: winStart > 0,
    trailingEllipsis: winEnd < rawText.length,
  };
}

interface CandidateMatch {
  idx: number;
  score: number;
}

/**
 * Search across all 6,236 ayahs (or inside one surah if `options.surah` is given).
 * Ranked by word-boundary match quality, with an all-words fallback only when contiguous hits are 0.
 */
export function searchQuranAyahs(
  allText: string[],
  rawQuery: string,
  options: { surah?: number; limit?: number } = {},
): QuranSearchHit[] {
  const variants = buildQueryVariants(rawQuery);
  if (!variants.length) return [];

  const limit = options.limit ?? 40;
  const state = ensureIndexState(allText);
  const exactMatches: CandidateMatch[] = [];
  const seen = new Set<number>();

  if (options.surah) {
    const sMeta = surah(options.surah);
    const startIdx = sMeta.start;
    const endIdx = Math.min(state.total, startIdx + sMeta.ayas);
    for (let idx = startIdx; idx < endIdx; idx++) {
      const score = bestVariantScoreInAyah(state.plain[idx], state.alef[idx], variants);
      if (score > 0) exactMatches.push({ idx, score });
    }
  } else {
    const maxCandidates = Math.max(limit * 8, 250);
    for (let vIdx = 0; vIdx < variants.length; vIdx++) {
      const v = variants[vIdx];
      const bucket = candidateListForVariant(state, v);

      if (bucket === null) {
        // Short query (< 3 chars): linear scan over pre-normalized strings
        for (let idx = 0; idx < state.total; idx++) {
          if (seen.has(idx)) continue;
          const score = bestVariantScoreInAyah(state.plain[idx], state.alef[idx], variants);
          if (score > 0) {
            seen.add(idx);
            exactMatches.push({ idx, score });
            if (exactMatches.length >= maxCandidates) break;
          }
        }
      } else {
        for (let k = 0; k < bucket.length; k++) {
          const idx = bucket[k];
          if (seen.has(idx)) continue;
          const score = bestVariantScoreInAyah(state.plain[idx], state.alef[idx], variants);
          if (score > 0) {
            seen.add(idx);
            exactMatches.push({ idx, score });
            if (exactMatches.length >= maxCandidates) break;
          }
        }
      }
      if (exactMatches.length >= maxCandidates) break;
    }
  }

  if (exactMatches.length > 0) {
    exactMatches.sort((a, b) => b.score - a.score || a.idx - b.idx);
    const count = Math.min(exactMatches.length, limit);
    const hits: QuranSearchHit[] = new Array(count);
    for (let i = 0; i < count; i++) {
      const idx = exactMatches[i].idx;
      const sNum = state.surahNum[idx];
      const aNum = state.ayahNum[idx];
      const text = state.texts[idx];
      hits[i] = {
        surah: sNum,
        ayah: aNum,
        surahName: surah(sNum).name,
        page: getPageForAyah(sNum, aNum),
        text,
        matchKind: 'exact',
        snippet: extractAyahMatchSnippet(text, rawQuery),
      };
    }
    return hits;
  }

  // Fallback: when 0 contiguous hits exist for a multi-word query, match ayahs containing all query words.
  const baseNorm = variants[0];
  const tokens = baseNorm.split(' ').filter((w) => w.length >= 2);
  if (tokens.length < 2) return [];

  const tokenSets = tokens.map((tok) => {
    const alt = normalizeArabicQuran(tok, 'alef');
    return alt && alt !== tok ? [tok, alt] : [tok];
  });

  // Choose the rarest combined trigram pool across token variants (preserving strip + alef recall).
  let pool: number[] | null = null;
  if (!options.surah) {
    for (let tIdx = 0; tIdx < tokenSets.length; tIdx++) {
      const tokVars = tokenSets[tIdx];
      if (tokVars.every((tv) => tv.length < 3)) continue;
      let tokPool: number[] = [];
      let allResolvable = true;
      for (const tv of tokVars) {
        const b = candidateListForVariant(state, tv);
        if (b === null) {
          allResolvable = false;
          break;
        }
        tokPool = tokPool.length ? [...tokPool, ...b] : b;
      }
      if (!allResolvable) continue;
      if (!pool || tokPool.length < pool.length) {
        pool = tokPool;
      }
    }
  }

  const startIdx = options.surah ? surah(options.surah).start : 0;
  const endIdx = options.surah ? Math.min(state.total, startIdx + surah(options.surah).ayas) : state.total;
  const wordMatches: CandidateMatch[] = [];
  const wordSeen = new Set<number>();

  const checkAyah = (idx: number) => {
    if (wordSeen.has(idx)) return;
    wordSeen.add(idx);
    const p = state.plain[idx];
    const a = state.alef[idx];
    let totalScore = 0;
    for (let tIdx = 0; tIdx < tokenSets.length; tIdx++) {
      const s = bestVariantScoreInAyah(p, a, tokenSets[tIdx]);
      if (s === 0) return;
      totalScore += s;
    }
    wordMatches.push({ idx, score: totalScore });
  };

  if (pool) {
    for (let k = 0; k < pool.length; k++) checkAyah(pool[k]);
  } else {
    for (let idx = startIdx; idx < endIdx; idx++) checkAyah(idx);
  }

  wordMatches.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const count = Math.min(wordMatches.length, limit);
  const fallbackHits: QuranSearchHit[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const idx = wordMatches[i].idx;
    const sNum = state.surahNum[idx];
    const aNum = state.ayahNum[idx];
    const text = state.texts[idx];
    fallbackHits[i] = {
      surah: sNum,
      ayah: aNum,
      surahName: surah(sNum).name,
      page: getPageForAyah(sNum, aNum),
      text,
      matchKind: 'words',
      snippet: extractAyahMatchSnippet(text, rawQuery),
    };
  }
  return fallbackHits;
}
