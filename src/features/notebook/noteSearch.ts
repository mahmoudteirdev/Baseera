/**
 * Smart Arabic & Uthmani search helper for «دفتر الفوائد» (`Notebook`) and the inline Ayah picker.
 * Ignores tashkeel, hamzas, dagger alefs, Eastern/Western digits, and Quranic/Arabic punctuation,
 * supports exact phrase & multi-word matching across body/source/category, and maps highlights cleanly.
 */
import { surah } from '@/data/quran/catalog';
import { displayAyahText, getPageForAyah, toArabicDigits } from '@/data/quran/pages';
import {
  filterSurahsByQuery,
  normalizeArabicQuran,
  parseQuickJump,
  searchQuranAyahs,
  splitAyahHighlights,
  toLatinDigits,
  type AyahTextPart,
} from '@/features/quran/search';
import type { Note } from '@/state/app-store';

const PUNCT_MASK_RE = /[﴿﴾«»؛،.!؟:()[\]—\-/]/g;

/** Replace punctuation with single spaces of identical length so highlight offsets remain 1:1. */
function maskPunctuationPreserveLength(text: string): string {
  return text.replace(PUNCT_MASK_RE, ' ');
}

function buildSearchForms(raw: string): { plain: string; alef: string } {
  const masked = maskPunctuationPreserveLength(toLatinDigits(raw));
  return {
    plain: normalizeArabicQuran(masked, 'strip'),
    alef: normalizeArabicQuran(masked, 'alef'),
  };
}

export function normalizeNoteSearchText(raw: string): string {
  return buildSearchForms(raw).plain;
}

export interface ScoredNote {
  note: Note;
  score: number;
}

/**
 * Searches saved benefits using Arabic/Uthmani normalization across `text`, source, and `category`.
 * Ranks exact contiguous phrase matches above scattered multi-word matches while keeping pinned order
 * when no search query is entered.
 */
export function searchNotebookNotes(notes: Note[], rawQuery: string): Note[] {
  const qClean = maskPunctuationPreserveLength(rawQuery).trim();
  if (!qClean) return notes;

  const qForms = buildSearchForms(qClean);
  const qPlain = qForms.plain;
  const qAlef = qForms.alef;
  if (!qPlain && !qAlef) return notes;

  const tokens = qPlain.split(' ').filter((w) => w.length > 0);
  const scored: ScoredNote[] = [];

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const combined = `${n.category ?? ''} ${n.text}`;
    const hay = buildSearchForms(combined);

    let score = 0;
    if (
      (qPlain && hay.plain.includes(qPlain)) ||
      (qAlef && (hay.alef.includes(qAlef) || hay.plain.includes(qAlef) || hay.alef.includes(qPlain)))
    ) {
      score = n.pinned ? 200 : 100;
    } else if (tokens.length > 1) {
      let allMatch = true;
      for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
        const tok = tokens[tIdx];
        const tokAlef = normalizeArabicQuran(tok, 'alef');
        const matched =
          hay.plain.includes(tok) ||
          hay.alef.includes(tok) ||
          (tokAlef && (hay.plain.includes(tokAlef) || hay.alef.includes(tokAlef)));
        if (!matched) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) score = n.pinned ? 150 : 50;
    }

    if (score > 0) scored.push({ note: n, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.note.updatedAt ?? b.note.at) - (a.note.updatedAt ?? a.note.at);
  });

  return scored.map((s) => s.note);
}

/**
 * Splits note text into highlighted/plain segments using Arabic/Uthmani normalization while keeping
 * original punctuation (`﴿...﴾`, `«...»`, `،`) intact.
 */
export function splitNoteHighlights(rawText: string, rawQuery: string): AyahTextPart[] {
  if (!rawText) return [];
  const qMasked = maskPunctuationPreserveLength(rawQuery).trim();
  if (!qMasked) return [{ text: rawText, highlight: false }];

  const masked = maskPunctuationPreserveLength(rawText);
  const maskedParts = splitAyahHighlights(masked, qMasked);
  if (!maskedParts.some((p) => p.highlight)) {
    return [{ text: rawText, highlight: false }];
  }

  const out: AyahTextPart[] = [];
  let offset = 0;
  for (let i = 0; i < maskedParts.length; i++) {
    const len = maskedParts[i].text.length;
    const slice = rawText.slice(offset, offset + len);
    offset += len;
    if (!slice) continue;
    out.push({ text: slice, highlight: maskedParts[i].highlight });
  }
  if (offset < rawText.length) {
    out.push({ text: rawText.slice(offset), highlight: false });
  }
  return out;
}

export interface VersesPickerHit {
  surah: number;
  ayah: number;
  surahName: string;
  page: number;
  text: string;
  insertText: string;
}

/**
 * Resolves quick verse lookups for the Notebook Ayah picker:
 * supports `2:255`, Surah+Ayah like `البقرة 255` or `الكهف ١٠`, and full-text word queries.
 */
export function searchVersesForPicker(allText: string[] | null, rawQuery: string, limit = 8): VersesPickerHit[] {
  const trimmed = rawQuery.trim();
  if (!trimmed || !allText?.length) return [];

  const toHit = (sNum: number, aNum: number): VersesPickerHit => {
    const sMeta = surah(sNum);
    const rawAyah = allText[sMeta.start + aNum - 1] ?? '';
    const cleanAyah = displayAyahText(sNum, aNum, rawAyah);
    return {
      surah: sNum,
      ayah: aNum,
      surahName: sMeta.name,
      page: getPageForAyah(sNum, aNum),
      text: cleanAyah,
      insertText: `﴿${cleanAyah}﴾\n— المصدر: سورة ${sMeta.name} · الآية ${toArabicDigits(aNum)}`,
    };
  };

  // 1. Existing quick jumps (`2:255`, `ص 50`, `جزء 30`)
  const qj = parseQuickJump(trimmed);
  if (qj) {
    return [toHit(qj.surah, qj.ayah)];
  }

  // 2. Natural Surah name + Ayah number (e.g., "البقرة 255" or "سورة الكهف ١٠")
  const latin = toLatinDigits(trimmed).replace(/^(?:سورة\s+)/, '').trim();
  const surahAyahMatch = /^([^\d:]+?)\s+(?:آية\s+|ايه\s+|اية\s+)?(\d{1,3})$/.exec(latin);
  if (surahAyahMatch) {
    const sNamePart = surahAyahMatch[1].trim();
    const aNum = Number(surahAyahMatch[2]);
    const matchedSurahs = filterSurahsByQuery(sNamePart);
    const out: VersesPickerHit[] = [];
    for (let i = 0; i < matchedSurahs.length && out.length < limit; i++) {
      const sMeta = matchedSurahs[i];
      if (aNum >= 1 && aNum <= sMeta.ayas) {
        out.push(toHit(sMeta.n, aNum));
      }
    }
    if (out.length > 0) return out;
  }

  // 3. Full-text Quranic word/phrase search (>= 2 normalized characters)
  if (normalizeArabicQuran(trimmed, 'strip').length < 2) return [];
  return searchQuranAyahs(allText, trimmed, { limit }).map((h) => ({
    surah: h.surah,
    ayah: h.ayah,
    surahName: h.surahName,
    page: h.page,
    text: displayAyahText(h.surah, h.ayah, h.text),
    insertText: `﴿${displayAyahText(h.surah, h.ayah, h.text)}﴾\n— المصدر: سورة ${h.surahName} · الآية ${toArabicDigits(h.ayah)}`,
  }));
}
