/** Font files for Android and iOS (TTF). The web build uses the WOFF2 copies in `fontAssets.web.ts`. */
import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { Amiri_400Regular } from '@expo-google-fonts/amiri/400Regular';
import { Amiri_700Bold } from '@expo-google-fonts/amiri/700Bold';
import { ArefRuqaa_400Regular } from '@expo-google-fonts/aref-ruqaa/400Regular';
import { ArefRuqaa_700Bold } from '@expo-google-fonts/aref-ruqaa/700Bold';
import { NotoNaskhArabic_500Medium } from '@expo-google-fonts/noto-naskh-arabic/500Medium';
import { NotoNaskhArabic_700Bold } from '@expo-google-fonts/noto-naskh-arabic/700Bold';
import { Tajawal_500Medium } from '@expo-google-fonts/tajawal/500Medium';
import { Tajawal_700Bold } from '@expo-google-fonts/tajawal/700Bold';
import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran/400Regular';

export const CORE_FONT_ASSETS = {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
  Amiri_400Regular,
  Amiri_700Bold,
};

export const EXTRA_FONT_ASSETS = {
  ArefRuqaa_400Regular,
  ArefRuqaa_700Bold,
  NotoNaskhArabic_500Medium,
  NotoNaskhArabic_700Bold,
  Tajawal_500Medium,
  Tajawal_700Bold,
};

/** Mushaf text: preloaded with the core fonts on native, fetched on first use on web (see Txt). */
export const QURAN_FONT_ASSETS = {
  AmiriQuran_400Regular,
};
