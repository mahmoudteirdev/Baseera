/**
 * Font registry (files: `fontAssets.ts` / `fontAssets.web.ts`). Only the weights the design uses are
 * bundled (HANDOFF §3: IBM Plex Sans Arabic 400–700 for UI; Amiri for headings; Aref Ruqaa for name medallions; Noto Naskh / Tajawal for
 * the alternate moods; Amiri Quran for the mushaf text).
 *
 * Android cannot synthesise weights for custom fonts, so every weight is its own family name and
 * `fontFamilyFor()` resolves (role, weight) → family.
 */
import type { DisplayFont } from './tokens';

export type FontRole = 'ui' | 'display' | 'calligraphy' | 'quran';
export type Weight = 400 | 500 | 600 | 700;

const UI: Record<Weight, string> = {
  400: 'IBMPlexSansArabic_400Regular',
  500: 'IBMPlexSansArabic_500Medium',
  600: 'IBMPlexSansArabic_600SemiBold',
  700: 'IBMPlexSansArabic_700Bold',
};

const DISPLAY: Record<DisplayFont, (w: Weight) => string> = {
  amiri: (w) => (w >= 600 ? 'Amiri_700Bold' : 'Amiri_400Regular'),
  plex: (w) => UI[w],
  naskh: (w) => (w >= 600 ? 'NotoNaskhArabic_700Bold' : 'NotoNaskhArabic_500Medium'),
  tajawal: (w) => (w >= 600 ? 'Tajawal_700Bold' : 'Tajawal_500Medium'),
};

export function fontFamilyFor(role: FontRole, weight: Weight, display: DisplayFont): string {
  switch (role) {
    case 'display':
      return DISPLAY[display](weight);
    case 'calligraphy':
      return weight >= 600 ? 'ArefRuqaa_700Bold' : 'ArefRuqaa_400Regular';
    case 'quran':
      return 'AmiriQuran_400Regular';
    default:
      return UI[weight];
  }
}
