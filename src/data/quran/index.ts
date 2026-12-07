/**
 * Quran data — Tanzil Quran Text (Uthmani, v1.1), CC BY 3.0, verbatim (tanzil.net).
 * Metadata is small and bundled; the text ships as the original Tanzil .txt asset (copyright
 * block included) and is parsed once at runtime, so it never inflates the JavaScript bundle.
 * Recitation: per-ayah MP3s from the EveryAyah CDN (folder names verified to exist).
 */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { surah } from './catalog';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TEXT_ASSET = require('../../../assets/quran/quran-uthmani.txt');

let text: string[] | null = null;
let copyright = '';
let loading: Promise<string[]> | null = null;

/** Parse Tanzil "sura|aya|text" lines; `#` lines are the copyright block. */
export function parseTanzil(raw: string): { text: string[]; copyright: string } {
  const out: string[] = [];
  const notice: string[] = [];
  const len = raw.length;
  let start = 0;

  while (start < len) {
    let end = raw.indexOf('\n', start);
    if (end === -1) end = len;
    const lineEnd = end > start && raw.charCodeAt(end - 1) === 13 ? end - 1 : end;
    if (lineEnd > start) {
      if (raw.charCodeAt(start) === 35) {
        notice.push(raw.slice(start, lineEnd));
      } else {
        const line = raw.slice(start, lineEnd);
        if (line.trim()) {
          const p1 = line.indexOf('|');
          const p2 = p1 >= 0 ? line.indexOf('|', p1 + 1) : -1;
          out.push(p2 >= 0 ? line.slice(p2 + 1) : '');
        }
      }
    }
    start = end + 1;
  }
  return { text: out, copyright: notice.join('\n') };
}

export function loadText(): Promise<string[]> {
  if (text) return Promise.resolve(text);
  if (!loading) {
    loading = (async () => {
      const asset = Asset.fromModule(TEXT_ASSET);
      let raw: string;
      if (Platform.OS === 'web') raw = await (await fetch(asset.uri)).text();
      else {
        await asset.downloadAsync();
        raw = await new File(asset.localUri ?? asset.uri).text();
      }
      const parsed = parseTanzil(raw);
      if (parsed.text.length !== 6236) throw new Error('Quran text incomplete');
      text = parsed.text;
      copyright = parsed.copyright;
      return text;
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

export function getCachedQuranText(): string[] | null {
  return text;
}

export function tanzilCopyright(): string {
  return copyright;
}

export function ayahsFrom(all: string[], n: number): string[] {
  const s = surah(n);
  return all.slice(s.start, s.start + s.ayas);
}

/** Ayahs of a surah; `null` while the text loads, `error` if it could not be read. */
export function useAyahs(n: number): { ayahs: string[] | null; error: boolean; retry: () => void } {
  const [all, setAll] = useState<string[] | null>(text);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (text) return;
    let alive = true;
    loadText()
      .then((t) => alive && setAll(t))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [attempt]);
  return {
    ayahs: all ? ayahsFrom(all, n) : null,
    error,
    retry: () => {
      setError(false);
      setAttempt((a) => a + 1);
    },
  };
}

export * from './catalog';
export * from './pages';
