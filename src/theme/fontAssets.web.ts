/**
 * Font files for web: lossless WOFF2 copies of the @expo-google-fonts TTFs, about a third of the size.
 * The keys must match `fontAssets.ts`, since `fontFamilyFor()` returns them as family names.
 */
export const CORE_FONT_ASSETS = {
  IBMPlexSansArabic_400Regular: require('../../assets/fonts/IBMPlexSansArabic_400Regular.woff2'),
  IBMPlexSansArabic_500Medium: require('../../assets/fonts/IBMPlexSansArabic_500Medium.woff2'),
  IBMPlexSansArabic_600SemiBold: require('../../assets/fonts/IBMPlexSansArabic_600SemiBold.woff2'),
  IBMPlexSansArabic_700Bold: require('../../assets/fonts/IBMPlexSansArabic_700Bold.woff2'),
  Amiri_400Regular: require('../../assets/fonts/Amiri_400Regular.woff2'),
  Amiri_700Bold: require('../../assets/fonts/Amiri_700Bold.woff2'),
};

export const QURAN_FONT_ASSETS = {
  AmiriQuran_400Regular: require('../../assets/fonts/AmiriQuran_400Regular.woff2'),
};

/** Only loaded on native. */
export const EXTRA_FONT_ASSETS = {};
