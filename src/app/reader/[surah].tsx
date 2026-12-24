/**
 * قارئ السورة — `s.reader`: verified Uthmani text (Tanzil), ayah tracking while reciting,
 * ayah sheet (تفسير / استماع بتكرار / تجويد), paper mode, offline downloads.
 * يدعم نمطين للقراءة:
 * 1) صفحات المصحف (عرض متصل بنظام صفحات مصحف المدينة 604 صفحات)
 * 2) آيات مجزأة (عرض كل آية في بطاقة مستقلة)
 */
import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState, FlatList, Linking, Platform, ScrollView, TextInput, View, type ListViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlayGlyph } from '@/components/core/PlayGlyph';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { FillIn } from '@/components/core/motion';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { ChoiceChips, Diamond, EvidenceActions, PendingSlot, Segmented, Skeleton } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { Hero } from '@/components/layout/Hero';
import { BackLink, Column, useTopPad } from '@/components/layout/Screen';
import {
  ayahAudioUrl,
  displayAyahText,
  getCachedQuranText,
  getPagesForSurah,
  juzName,
  RECITERS,
  reciterName,
  reciterShortName,
  surah,
  SURAHS,
  toArabicDigits,
  useAyahs,
  type SurahMeta,
  type SurahPageSegment,
} from '@/data/quran';
import {
  getNotesForAyah,
  getQuranNoteTheme,
  QURAN_NOTE_KINDS,
  QURAN_NOTE_LABELS,
  type QuranNoteKind,
} from '@/data/quranNotesData';
import { ICON } from '@/data/structural';
import { jump, playbackSpeedFromLabel, playQueue, setRate, setRepeat, stop, toggle, useAudio, type Track } from '@/services/audio';
import {
  buildJuzTracks,
  downloadedRecitersForSurah,
  downloadsSupported,
  formatAyahRanges,
  juzDownloadId,
  localAyahUri,
  surahDownloadId,
  type SurahOfflineCoverage,
} from '@/services/downloads';
import { QuranDownloadSheet, type QuranDownloadTarget } from '@/features/quran/QuranDownloadSheet';
import { useOnline } from '@/services/network';
import { useApp } from '@/state/app-store';
import { useContent } from '@/state/content-store';
import { useUi } from '@/state/ui-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';
import { TAFSIRS, getTafsirInfo, useAyahTafsir } from '@/services/tafsir';
import {
  ayahFractionInSegment,
  computeWindowStart,
  expandWindowBackwards,
  nextFollowedPageIndex,
  nextScrollOffsetEstimate,
  targetListIndexForAyah,
} from '@/features/quran/jump';
import { HighlightedQuranText } from '@/features/quran/HighlightedQuranText';
import { searchQuranAyahs, splitAyahHighlights, toLatinDigits, type AyahSnippet } from '@/features/quran/search';


/** Quran log sampling interval, and how long without scrolling before the time stops counting. */
const TICK_S = 5;
const IDLE_MS = 2 * 60_000;

export function generateStaticParams() {
  return SURAHS.map((s) => ({ surah: String(s.n) }));
}

/** بطاقة صفحة المصحف الشريف في نمط الصفحات المتصلة (مغلفة بـ memo لمنع إعادة التصيير عند التمرير) */
const MushafPageItem = memo(function MushafPageItem({
  segment,
  ayahs,
  surahMeta,
  sel,
  hitAyah,
  highlightQuery,
  nowAyah,
  playing,
  onAyahPress,
  sepia,
  dark,
  showNotes,
  ayahNotes,
  card,
  fontSize,
  lineHeightRatio,
  minHeight,
  onMeasureHeight,
  t,
  gc,
  r,
}: {
  segment: SurahPageSegment;
  ayahs: string[];
  surahMeta: SurahMeta;
  sel: number | null;
  hitAyah?: number | null;
  highlightQuery?: string;
  nowAyah: number | null;
  playing: boolean;
  onAyahPress: (a: number) => void;
  sepia: boolean;
  dark: boolean;
  showNotes: boolean;
  ayahNotes: Record<string, { color?: QuranNoteKind; text?: string; at: number }>;
  card: string;
  fontSize: number;
  lineHeightRatio: number;
  minHeight?: number;
  onMeasureHeight?: (h: number) => void;
  t: any;
  gc: string;
  r: (n: number) => number;
}) {
  const pageAyahs = useMemo(() => {
    const list: { num: number; text: string }[] = [];
    for (let a = segment.startAyah; a <= segment.endAyah; a++) {
      list.push({ num: a, text: displayAyahText(surahMeta.n, a, ayahs[a - 1] ?? '') });
    }
    return list;
  }, [segment.startAyah, segment.endAyah, ayahs, surahMeta.n]);

  const frameBorderColor = sepia ? 'rgba(180,140,75,0.45)' : 'rgba(196,166,106,0.4)';
  const innerBorderColor = sepia ? 'rgba(180,140,75,0.25)' : 'rgba(196,166,106,0.2)';

  return (
    <View
      onLayout={onMeasureHeight ? (e) => onMeasureHeight(e.nativeEvent.layout.height) : undefined}
      style={{
        backgroundColor: card,
        borderRadius: r(20),
        borderWidth: 1.5,
        borderColor: frameBorderColor,
        padding: 14,
        marginHorizontal: 0,
        marginBottom: 16,
        minHeight,
        justifyContent: 'space-between',
      }}>
      {/* رأس الصفحة: اسم السورة | الجزء | رقم الصفحة */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: 8,
          borderBottomWidth: 1,
          borderColor: innerBorderColor,
          marginBottom: 10,
        }}>
        <Txt size={13} weight={600} color={gc}>
          سورة {surahMeta.name}
        </Txt>
        <Txt size={12} weight={600} color={t.muted}>
          {juzName(segment.juz)}
        </Txt>
        <Txt size={13} weight={600} color={gc}>
          صفحة {toArabicDigits(segment.page)}
        </Txt>
      </View>

      {/* الإطار الداخلي لآيات المصحف */}
      <View
        style={{
          flexGrow: 1,
          borderWidth: 1,
          borderColor: innerBorderColor,
          borderRadius: r(12),
          padding: 12,
          justifyContent: segment.page <= 2 ? 'center' : 'flex-start',
        }}>
        {/* ترويسة السورة والبسملة إذا كانت السورة تبدأ في هذه الصفحة */}
        {segment.hasBasmala && (
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View
              style={{
                width: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: sepia ? '#EADDC0' : t.goldSoft,
                borderWidth: 1.5,
                borderColor: gc,
                borderRadius: r(10),
                paddingVertical: 7,
                paddingHorizontal: 16,
                marginBottom: 10,
              }}>
              <Txt font="display" size={20} weight={700} color={t.goldInk}>
                سُورَةُ {surahMeta.name}
              </Txt>
              <Txt size={12} color={t.goldInk} style={{ opacity: 0.9 }}>
                {surahMeta.type} · {toArabicDigits(surahMeta.ayas)} آية
              </Txt>
            </View>
            <Txt font="quran" size={24} weight={600} color={gc} align="center" style={{ marginTop: 2 }}>
              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
            </Txt>
          </View>
        )}

        {/* النص القرآني المتصل للصفحة */}
        <Txt
          font="quran"
          size={fontSize}
          lh={lineHeightRatio}
          fixed
          align={segment.page <= 2 ? 'center' : 'justify'}
          style={{ writingDirection: 'rtl' }}>
          {pageAyahs.map((item) => {
            const isSel = sel === item.num;
            const isNow = nowAyah === item.num && playing;
            const showHl = hitAyah === item.num && Boolean(highlightQuery);
            const curatedNotes = showNotes ? getNotesForAyah(surahMeta.n, item.num) : [];
            const userNote = showNotes ? ayahNotes[`${surahMeta.n}:${item.num}`] : undefined;
            const noteKind = userNote?.color ?? curatedNotes[0]?.kind ?? null;
            const noteStyle = noteKind ? getQuranNoteTheme(noteKind, dark, sepia) : null;
            return (
              <Txt
                key={item.num}
                font="quran"
                size={fontSize}
                fixed
                onPress={() => onAyahPress(item.num)}
                color={isSel ? (sepia ? '#1C402E' : t.primary) : isNow ? (sepia ? '#8B6A2B' : t.goldInk) : t.ink}
                style={{
                  backgroundColor: isSel
                    ? (sepia ? 'rgba(42,92,67,0.18)' : t.soft)
                    : isNow
                      ? (sepia ? 'rgba(196,166,106,0.3)' : t.goldSoft)
                      : noteStyle
                        ? noteStyle.bg
                        : 'transparent',
                }}>
                {showHl && highlightQuery ? (
                  <HighlightedQuranText inline parts={splitAyahHighlights(item.text, highlightQuery)} size={fontSize} fixed />
                ) : (
                  item.text
                )}
                <Txt font="quran" size={Math.max(16, fontSize - 2)} fixed weight={700} color={noteStyle ? noteStyle.accent : gc}>
                  {`\u00A0﴿${toArabicDigits(item.num)}﴾${noteStyle ? '•' : ''} `}
                </Txt>
              </Txt>
            );
          })}
        </Txt>
      </View>

      {/* ذيل الصفحة: رقم صفحة المصحف */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: 8,
          marginTop: 10,
          borderTopWidth: 1,
          borderColor: innerBorderColor,
          gap: 6,
        }}>
        <Txt size={12} color={gc}>—</Txt>
        <Txt size={13} weight={700} color={gc}>
          {toArabicDigits(segment.page)}
        </Txt>
        <Txt size={12} color={gc}>—</Txt>
      </View>
    </View>
  );
});

const AyahCardItem = memo(function AyahCardItem({
  surahNum,
  ayahNum,
  text,
  isSel,
  isHit,
  highlightQuery,
  isNow,
  showNotes,
  userNote,
  dark,
  sepia,
  card,
  fontSize,
  onPress,
  onMeasureHeight,
  t,
  gc,
  r,
}: {
  surahNum: number;
  ayahNum: number;
  text: string;
  isSel: boolean;
  isHit?: boolean;
  highlightQuery?: string;
  isNow: boolean;
  showNotes: boolean;
  userNote?: { color?: QuranNoteKind; text?: string };
  dark: boolean;
  sepia: boolean;
  card: string;
  fontSize: number;
  onPress: (a: number) => void;
  onMeasureHeight?: (h: number) => void;
  t: any;
  gc: string;
  r: (n: number) => number;
}) {
  const curated = showNotes ? getNotesForAyah(surahNum, ayahNum) : [];
  const activeKind = userNote?.color ?? curated[0]?.kind ?? null;
  const noteStyle = activeKind ? getQuranNoteTheme(activeKind, dark, sepia) : null;
  return (
    <Press
      onLayout={onMeasureHeight ? (e) => onMeasureHeight(e.nativeEvent.layout.height) : undefined}
      onPress={() => onPress(ayahNum)}
      label={`الآية ${ayahNum}`}
      style={{
        backgroundColor: isSel ? t.soft : isNow ? t.goldSoft : noteStyle ? noteStyle.bg : card,
        borderWidth: isSel || isNow ? 2 : 1,
        borderColor: isSel ? t.primary : isNow ? gc : noteStyle ? noteStyle.border : t.line,
        borderRightWidth: noteStyle ? 4 : isSel || isNow ? 2 : 1,
        borderRightColor: noteStyle ? noteStyle.accent : isSel ? t.primary : isNow ? gc : t.line,
        borderRadius: r(20),
        padding: 14,
        gap: 10,
      }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Diamond n={ayahNum} size={34} color={noteStyle ? noteStyle.accent : gc} />
        {isHit && highlightQuery ? (
          <HighlightedQuranText
            parts={splitAyahHighlights(displayAyahText(surahNum, ayahNum, text), highlightQuery)}
            size={fontSize}
            lh={2.08}
            fixed
            selectable
            style={{ flex: 1, paddingTop: 2 }}
          />
        ) : (
          <Txt font="quran" size={fontSize} lh={2.08} fixed style={{ flex: 1, paddingTop: 2 }} selectable>
            {displayAyahText(surahNum, ayahNum, text)}
          </Txt>
        )}
      </View>
      {showNotes && (curated.length > 0 || userNote?.text) && (
        <View style={{ gap: 6, paddingTop: 2 }}>
          {curated.slice(0, 2).map((cn) => {
            const st = getQuranNoteTheme(cn.kind, dark, sepia);
            return (
              <View key={cn.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <View style={{ backgroundColor: st.chipBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                  <Txt size={13} weight={700} color={st.accent}>
                    ◆ {st.shortLabel}
                  </Txt>
                </View>
                <Txt size={13} weight={600} color={st.accent} numberOfLines={1} style={{ flex: 1 }}>
                  {cn.title}
                </Txt>
              </View>
            );
          })}
          {userNote?.text ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ backgroundColor: noteStyle?.chipBg ?? t.goldSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                <Txt size={13} weight={700} color={noteStyle?.accent ?? t.goldInk}>
                  ✎ ملاحظتي
                </Txt>
              </View>
              <Txt size={13} color={t.ink} numberOfLines={1} style={{ flex: 1 }}>
                {userNote.text}
              </Txt>
            </View>
          ) : null}
        </View>
      )}
    </Press>
  );
});

/** عرض محتوى تفسير الآية مع إمكانية التبديل السريع بين أمهات كتب التفسير الستة */
function AyahTafsirContent({
  surah,
  ayah,
  surahName,
  defaultTafsir,
  onSelectTafsir,
  publishedTafsir,
  t,
  r,
}: {
  surah: number;
  ayah: number;
  surahName: string;
  defaultTafsir: string;
  onSelectTafsir: (name: string) => void;
  publishedTafsir?: { tafsir: string; source: string; ayahs: Record<string, string> } | null;
  t: any;
  r: (n: number) => number;
}) {
  const [activeTafsirId, setActiveTafsirId] = useState(getTafsirInfo(defaultTafsir).id);
  const { text, loading, error, retry, tafsirInfo } = useAyahTafsir(surah, ayah, activeTafsirId);

  const displayText = text ?? (publishedTafsir?.ayahs[String(ayah)] ?? null);

  return (
    <View style={{ gap: 12 }}>
      {/* شريط اختيار كتاب التفسير من التفاسير الستة المعتمدة */}
      <View style={{ gap: 6 }}>
        <Txt size={13} weight={600} color={t.muted}>
          اختر كتاب التفسير:
        </Txt>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -4 }}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {TAFSIRS.map((tInfo) => {
            const isSelected = tInfo.id === activeTafsirId;
            return (
              <Press
                key={tInfo.id}
                onPress={() => {
                  setActiveTafsirId(tInfo.id);
                  onSelectTafsir(tInfo.name);
                }}
                label={tInfo.name}
                style={{
                  paddingHorizontal: 14,
                  height: 36,
                  borderRadius: 99,
                  backgroundColor: isSelected ? t.primary : t.soft,
                  borderWidth: 1,
                  borderColor: isSelected ? t.primary : t.line,
                  justifyContent: 'center',
                }}>
                <Txt size={13} weight={600} color={isSelected ? '#FFFFFF' : t.ink}>
                  {tInfo.shortName}
                </Txt>
              </Press>
            );
          })}
        </ScrollView>
      </View>

      {/* ترويسة التفسير الحالي والمصدر */}
      <View style={{ backgroundColor: t.goldSoft, borderRadius: r(14), padding: 10, gap: 2 }}>
        <Txt size={15} weight={700} color={t.goldInk}>
          {tafsirInfo.name} · {tafsirInfo.source}
        </Txt>
        <Txt size={13} color={t.goldInk} style={{ opacity: 0.85 }}>
          {tafsirInfo.author}
        </Txt>
      </View>

      {/* نص التفسير المعتمد */}
      {loading ? (
        <View style={{ gap: 8, paddingVertical: 10 }}>
          <Skeleton height={20} />
          <Skeleton height={20} />
          <Skeleton height={20} />
          <Skeleton height={14} style={{ width: '70%' }} />
        </View>
      ) : error && !displayText ? (
        <View style={{ backgroundColor: t.errBg, borderRadius: r(14), padding: 14, gap: 8 }}>
          <Txt size={15} color={t.errInk} lh={1.8}>
            تعذّر تحميل تفسير هذه الآية بدون اتصال، وتفسير هذه الآية غير محفوظ محلياً بعد.
          </Txt>
          <Button variant="secondary" onPress={retry} style={{ alignSelf: 'flex-start', borderColor: t.errInk, minHeight: 36 }}>
            <Txt size={15} weight={600} color={t.errInk}>
              إعادة المحاولة
            </Txt>
          </Button>
        </View>
      ) : displayText ? (
        <View style={{ gap: 10 }}>
          <Txt size={17} lh={2} color={t.ink} selectable>
            {displayText}
          </Txt>
          <EvidenceActions
            where={`تفسير سورة ${surahName} · الآية ${ayah} (${tafsirInfo.name})`}
            data={{ text: displayText, source: `${tafsirInfo.name} · ${tafsirInfo.source}` }}
          />
          <NotebookSaveButton
            noteText={`تفسير سورة ${surahName} (الآية ${ayah}) — ${tafsirInfo.name}:\n${displayText}\n\n— المصدر: ${tafsirInfo.source}`}
            itemLabel="التفسير"
            share
          />
        </View>
      ) : (
        <PendingSlot>تفسير هذه الآية غير متوفر حالياً في هذا الكتاب.</PendingSlot>
      )}
    </View>
  );
}

export default function Reader() {
  useKeepAwake();
  const params = useLocalSearchParams<{ surah: string; ayah?: string; juz?: string; autoplay?: string; q?: string }>();
  const n = Math.max(1, Math.min(114, Number(params.surah) || 1));
  const initialJuzParam = Number(params.juz) || 0;
  const wantsAutoplay = params.autoplay === '1';
  const s = surah(n);
  const { ayahs: loaded, error: textError, retry } = useAyahs(n);
  const ayahs = useMemo(() => loaded ?? [], [loaded]);
  const router = useRouter();
  const { t, gc, r, dark, font } = useTheme();
  const insets = useSafeAreaInsets();
  const top = useTopPad(0);
  const online = useOnline();
  const rt = useApp((st) => st.rt);
  const set = useApp((st) => st.set);
  const fold = useApp((st) => st.fold);
  const cycleFold = useApp((st) => st.cycleFold);
  const quranBookmark = useApp((st) => st.quranBookmark);
  const setQuranBookmark = useApp((st) => st.setQuranBookmark);
  const starAyahs = useApp((st) => st.starAyahs);
  const toggleStarAyah = useApp((st) => st.toggleStarAyah);
  const ayahNotes = useApp((st) => st.ayahNotes ?? {});
  const setAyahNote = useApp((st) => st.setAyahNote);
  const setting = useApp((st) => st.setting);
  const setSetting = useApp((st) => st.setSetting);
  const downloads = useApp((st) => st.downloads);
  const flash = useUi((st) => st.flash);
  const quranFontSize = 25;
  const quranLineHeight = 2.12;
  const [listHeight, setListHeight] = useState(0);
  const pageHeightsRef = useRef<Record<number, number>>({});
  const pendingAyahScrollRef = useRef<{ segmentPage: number; ayah: number } | null>(null);
  const reciter = useApp((st) => st.setting('reciter'));
  const defaultTafsir = useApp((st) => st.setting('tafsir'));
  const savedQuranMode = useApp((st) => st.setting('quranMode'));
  const quranBright = useApp((st) => st.setting('quranBright'));
  const showQuranNotes = useApp((st) => st.setting('quranNotes'));
  const savedBrightnessRef = useRef<number | null>(null);
  const lastFollowedPageRef = useRef<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      let cancelled = false;

      const restore = async () => {
        try {
          if (Platform.OS === 'android') {
            await Brightness.restoreSystemBrightnessAsync();
          } else if (savedBrightnessRef.current !== null) {
            await Brightness.setBrightnessAsync(savedBrightnessRef.current);
          }
        } catch {}
        savedBrightnessRef.current = null;
      };

      if (quranBright) {
        (async () => {
          try {
            if (savedBrightnessRef.current === null) {
              savedBrightnessRef.current = await Brightness.getBrightnessAsync();
            }
            const perm = await Brightness.requestPermissionsAsync();
            if (!cancelled && (perm.status === 'granted' || Platform.OS === 'ios')) {
              await Brightness.setBrightnessAsync(0.95);
            }
          } catch {}
        })();
      } else {
        restore();
      }

      return () => {
        cancelled = true;
        restore();
      };
    }, [quranBright]),
  );
  const [localMode, setLocalMode] = useState<'صفحات المصحف' | 'آيات مجزأة' | null>(null);
  const quranMode = localMode ?? savedQuranMode;
  const isPageMode = quranMode === 'صفحات المصحف';

  const sepia = rt === 'sepia' && !dark;
  const bg = sepia ? '#F1E6CF' : t.bg;
  const card = sepia ? '#F8EFDB' : t.card;

  const pageSegments = useMemo(() => getPagesForSurah(n), [n]);
  const rawAyahParam = Array.isArray(params.ayah) ? params.ayah[0] : params.ayah;
  const rawQueryParam = Array.isArray(params.q) ? params.q[0] : params.q;
  const initialHighlightQuery = rawQueryParam?.trim() ?? '';
  const paramAyah = Number(rawAyahParam) || 0;
  const activeQueueAyah = (() => {
    if (paramAyah > 0) return 0;
    const au = useAudio.getState();
    const id0 = au.queue[au.index]?.id;
    return id0?.startsWith(`ayah:${n}:`) ? Number(id0.split(':')[2]) || 0 : 0;
  })();
  const initialTargetAyah = paramAyah || activeQueueAyah;

  const [sel, setSel] = useState<number | null>(null);
  const [highlightQuery, setHighlightQuery] = useState(initialHighlightQuery);
  const [hitAyah, setHitAyah] = useState<number | null>(() =>
    initialTargetAyah > 1 || (initialTargetAyah === 1 && Boolean(initialHighlightQuery)) ? initialTargetAyah : null,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [surahQuery, setSurahQuery] = useState('');
  const deferredSurahQuery = useDeferredValue(surahQuery);
  const [focusMode, setFocusMode] = useState(false);
  const [reciterOpen, setReciterOpen] = useState(false);
  // Published tafsir for this surah (loaded lazily; undefined = not fetched, null = none published).
  const tafsir = useContent((st) => st.tafsir[n]);
  const loadTafsir = useContent((st) => st.loadTafsir);
  useEffect(() => {
    if (sel !== null && tafsir === undefined) loadTafsir(n).catch(() => {});
  }, [sel, tafsir, n, loadTafsir]);
  const [tab, setTab] = useState<'tafsir' | 'notes' | 'listen' | 'tajweed'>('tafsir');
  const [draftNotesByKey, setDraftNotesByKey] = useState<Record<string, string>>({});
  const draftKey = sel !== null ? `${n}:${sel}` : '';
  const draftNote = draftKey ? (draftNotesByKey[draftKey] ?? ayahNotes[draftKey]?.text ?? '') : '';
  const setDraftNote = (val: string) => {
    if (!draftKey) return;
    setDraftNotesByKey((prev) => ({ ...prev, [draftKey]: val }));
  };
  const [dlSheetTarget, setDlSheetTarget] = useState<QuranDownloadTarget | null>(null);
  const listRef = useRef<FlatList<any>>(null);
  const pendingPlayAyahRef = useRef<number | null>(null);
  const autoplayedRef = useRef(false);
  const isFocusedRef = useRef(false);

  const playingTrack = useAudio((st) => st.queue[st.index]);
  const playingId = playingTrack?.id;
  const playing = useAudio((st) => st.playing);
  const audioError = useAudio((st) => st.error);
  const repeat = useAudio((st) => st.repeat);
  const rate = useAudio((st) => st.rate);
  const lastShownAudioErrRef = useRef<string | null>(null);
  useEffect(() => {
    if (!audioError || !playingId?.startsWith('ayah:')) {
      lastShownAudioErrRef.current = null;
      return;
    }
    const key = `${playingId}:${audioError}`;
    if (lastShownAudioErrRef.current === key) return;
    lastShownAudioErrRef.current = key;
    flash('تعذّر تشغيل الآية. تحقّق من الاتصال أو أنزل السورة للاستماع بدون نت.');
  }, [audioError, flash, playingId]);
  const nowAyah = playingId?.startsWith(`ayah:${n}:`) ? Number(playingId.split(':')[2]) : null;
  const playingMetaSurah = typeof playingTrack?.meta?.surah === 'number' ? playingTrack.meta.surah : null;
  const playingMetaAyah = typeof playingTrack?.meta?.ayah === 'number' ? playingTrack.meta.ayah : 1;
  const playingMetaJuz = typeof playingTrack?.meta?.juz === 'number' ? playingTrack.meta.juz : null;

  const surahDlCovs = useMemo(() => downloadedRecitersForSurah(downloads, n), [downloads, n]);
  const covByReciter = useMemo(() => {
    const m = new Map<string, SurahOfflineCoverage>();
    for (const c of surahDlCovs) m.set(c.reciterId, c);
    return m;
  }, [surahDlCovs]);

  const isAyahDownloadedForReciter = useCallback(
    (recId: string, ayahNum: number): boolean => {
      const cov = covByReciter.get(recId);
      if (cov && (cov.complete || cov.ranges.some((rng) => ayahNum >= rng.from && ayahNum <= rng.to))) {
        return true;
      }
      return Boolean(localAyahUri(recId, n, ayahNum));
    },
    [covByReciter, n],
  );

  const activeCov = covByReciter.get(reciter);
  const downloaded = Boolean(activeCov) || Boolean(localAyahUri(reciter, n, 1));
  const hasAnyOfflineForSurah = surahDlCovs.length > 0 || downloaded;

  // مقاطع صفحات السورة وفق مصحف المدينة والتموضع المباشر للآية المطلوبة
  const [windowStart, setWindowStart] = useState(() => {
    if (initialTargetAyah > 1) {
      const idx = targetListIndexForAyah({ ayah: initialTargetAyah, isPageMode, pageSegments, totalAyahs: s.ayas });
      return computeWindowStart(idx);
    }
    return 0;
  });
  const windowStartRef = useRef(windowStart);
  useEffect(() => {
    windowStartRef.current = windowStart;
  }, [windowStart]);

  const [currentAyah, setCurrentAyah] = useState(initialTargetAyah > 1 ? initialTargetAyah : 1);
  const [currentPage, setCurrentPage] = useState(() => {
    if (initialTargetAyah > 1) {
      const seg = pageSegments.find((p) => initialTargetAyah >= p.startAyah && initialTargetAyah <= p.endAyah);
      if (seg) return seg.page;
    }
    return pageSegments[0]?.page ?? 1;
  });
  const scrollRetryRef = useRef<{ index: number; attempts: number; lastOffset: number; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const jumpedRouteRef = useRef('');
  const jumpLockUntilRef = useRef(0);
  const pendingModeJumpRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollRetryRef.current?.timer) clearTimeout(scrollRetryRef.current.timer);
    };
  }, []);

  const visiblePages = useMemo(
    () => (windowStart > 0 ? pageSegments.slice(windowStart) : pageSegments),
    [pageSegments, windowStart],
  );
  const visibleAyahs = useMemo(
    () => (windowStart > 0 ? ayahs.slice(windowStart) : ayahs),
    [ayahs, windowStart],
  );

  const computePageAyahOffset = useCallback(
    (fullIdx: number, targetAyah: number): number | null => {
      const seg = pageSegments[fullIdx];
      if (!seg) return null;
      const segH = pageHeightsRef.current[seg.page];
      if (!segH || segH <= 0) return null;
      const localIdx = fullIdx - windowStartRef.current;
      if (localIdx < 0) return null;
      const topPad = (focusMode ? Math.max(insets.top, 12) + 42 : 10) + (windowStartRef.current > 0 ? 46 : 0);
      let y = topPad;
      for (let i = 0; i < localIdx; i++) {
        const prevSeg = pageSegments[windowStartRef.current + i];
        const prevH = prevSeg ? pageHeightsRef.current[prevSeg.page] : undefined;
        if (!prevH || prevH <= 0) return null;
        y += prevH + 16;
      }
      const frac = ayahFractionInSegment(ayahs, seg, targetAyah);
      return Math.max(0, Math.round(y + frac * segH - (frac > 0.04 ? 28 : 8)));
    },
    [ayahs, focusMode, insets.top, pageSegments],
  );

  // Jump to the requested ayah cleanly (re-anchoring windowStart for instant O(1) far jumps).
  const jumpToAyah = useCallback(
    (a: number, animated = true) => {
      if (!ayahs.length) return;
      const fullIdx = targetListIndexForAyah({ ayah: a, isPageMode, pageSegments, totalAyahs: ayahs.length });
      if (fullIdx < 0) return;

      if (scrollRetryRef.current?.timer) clearTimeout(scrollRetryRef.current.timer);
      jumpLockUntilRef.current = Date.now() + 700;
      setCurrentAyah(a);
      const targetSeg = isPageMode ? pageSegments[fullIdx] : undefined;
      if (targetSeg) {
        setCurrentPage(targetSeg.page);
      }

      const nextStart = computeWindowStart(fullIdx);
      const localIdx = fullIdx - windowStartRef.current;

      if (localIdx < 0 || localIdx > 6) {
        if (targetSeg) {
          pendingAyahScrollRef.current = { segmentPage: targetSeg.page, ayah: a };
        }
        windowStartRef.current = nextStart;
        setWindowStart(nextStart);
        const targetAfterSlice = fullIdx - nextStart;
        const timer = setTimeout(() => {
          if (targetSeg) {
            const exact = computePageAyahOffset(fullIdx, a);
            if (exact !== null) {
              pendingAyahScrollRef.current = null;
              listRef.current?.scrollToOffset({ offset: exact, animated: false });
              return;
            }
          }
          if (targetAfterSlice <= 0) {
            if (!targetSeg || ayahFractionInSegment(ayahs, targetSeg, a) <= 0.02) {
              listRef.current?.scrollToOffset({ offset: 0, animated: false });
            }
          } else {
            listRef.current?.scrollToIndex({ index: targetAfterSlice, animated: false, viewPosition: 0.1 });
          }
        }, 40);
        scrollRetryRef.current = { index: Math.max(0, targetAfterSlice), attempts: 0, lastOffset: 0, timer };
        return;
      }

      if (targetSeg) {
        const exact = computePageAyahOffset(fullIdx, a);
        if (exact !== null) {
          pendingAyahScrollRef.current = null;
          listRef.current?.scrollToOffset({ offset: exact, animated });
          return;
        }
        pendingAyahScrollRef.current = { segmentPage: targetSeg.page, ayah: a };
      }

      if (localIdx === 0 && windowStartRef.current > 0) {
        if (!targetSeg || ayahFractionInSegment(ayahs, targetSeg, a) <= 0.02) {
          listRef.current?.scrollToOffset({ offset: 0, animated });
        }
        return;
      }

      const timer = setTimeout(() => {
        if (targetSeg) {
          const exact = computePageAyahOffset(fullIdx, a);
          if (exact !== null) {
            pendingAyahScrollRef.current = null;
            listRef.current?.scrollToOffset({ offset: exact, animated });
            return;
          }
        }
        listRef.current?.scrollToIndex({ index: localIdx, animated, viewPosition: 0.1 });
      }, 40);
      scrollRetryRef.current = { index: localIdx, attempts: 0, lastOffset: 0, timer };
    },
    [ayahs, computePageAyahOffset, isPageMode, pageSegments],
  );

  useEffect(() => {
    if (initialTargetAyah > 1) {
      set({ lastRead: { surah: n, ayah: initialTargetAyah } });
    }
  }, [n, initialTargetAyah, set]);

  useEffect(() => {
    if (!ayahs.length) return;
    const routeKey = `${n}:${initialTargetAyah}:${initialHighlightQuery}`;
    if (jumpedRouteRef.current === routeKey) return;
    jumpedRouteRef.current = routeKey;
    const timer = setTimeout(() => {
      setHighlightQuery(initialHighlightQuery);
      if (initialTargetAyah > 1) {
        setHitAyah(initialTargetAyah);
        jumpToAyah(initialTargetAyah, false);
      } else if (initialTargetAyah === 1 && initialHighlightQuery) {
        setHitAyah(1);
        windowStartRef.current = 0;
        setWindowStart(0);
      } else {
        setHitAyah(null);
        windowStartRef.current = 0;
        setWindowStart(0);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [n, initialTargetAyah, initialHighlightQuery, ayahs.length, jumpToAyah]);

  useEffect(() => {
    const a = pendingModeJumpRef.current;
    if (!a || a <= 1 || !ayahs.length) return;
    pendingModeJumpRef.current = null;
    const timer = setTimeout(() => {
      jumpToAyah(a, false);
    }, 0);
    return () => clearTimeout(timer);
  }, [isPageMode, ayahs.length, jumpToAyah]);

  const surahHits = useMemo((): { ayah: number; snippet: AyahSnippet }[] => {
    const raw = deferredSurahQuery.trim();
    if (!raw || !ayahs.length) return [];
    const numOnly = Number(toLatinDigits(raw));
    if (Number.isInteger(numOnly) && numOnly >= 1 && numOnly <= ayahs.length) {
      const txt = displayAyahText(n, numOnly, ayahs[numOnly - 1] ?? '');
      return [{ ayah: numOnly, snippet: { parts: [{ text: txt, highlight: false }], leadingEllipsis: false, trailingEllipsis: false } }];
    }
    const allCached = getCachedQuranText();
    if (allCached) {
      return searchQuranAyahs(allCached, raw, { surah: n, limit: 20 }).map((h) => ({
        ayah: h.ayah,
        snippet: h.snippet,
      }));
    }
    // Fallback for test environments where ayahs are mocked without loadText() cache
    const synthetic = Array<string>(s.start + ayahs.length).fill('');
    for (let i = 0; i < ayahs.length; i++) synthetic[s.start + i] = ayahs[i];
    return searchQuranAyahs(synthetic, raw, { surah: n, limit: 20 }).map((h) => ({
      ayah: h.ayah,
      snippet: h.snippet,
    }));
  }, [deferredSurahQuery, ayahs, n, s.start]);

  // Reset tracked recitation page when surah, mode, or active playback clears.
  useEffect(() => {
    lastFollowedPageRef.current = null;
  }, [n, isPageMode]);

  // Follow the recitation without pulling back to top while remaining on the same Mushaf page.
  useEffect(() => {
    if (!nowAyah || !playing) {
      if (!playing && !nowAyah) lastFollowedPageRef.current = null;
      return;
    }
    if (isPageMode) {
      const nextPageIdx = nextFollowedPageIndex({
        nowAyah,
        playing,
        pageSegments,
        lastFollowedPage: lastFollowedPageRef.current,
      });
      if (nextPageIdx !== null) {
        lastFollowedPageRef.current = nextPageIdx;
        const localIdx = nextPageIdx - windowStartRef.current;
        if (localIdx < 0 || localIdx > 6) {
          jumpToAyah(nowAyah, true);
        } else {
          listRef.current?.scrollToIndex({ index: localIdx, animated: true, viewPosition: 0.05 });
        }
      }
    } else if (ayahs.length > 0) {
      const clamped = Math.min(Math.max(0, nowAyah - 1), ayahs.length - 1);
      const localIdx = clamped - windowStartRef.current;
      if (localIdx < 0 || localIdx > 8) {
        jumpToAyah(nowAyah, true);
      } else {
        listRef.current?.scrollToIndex({ index: localIdx, animated: true, viewPosition: 0.3 });
      }
    }
  }, [nowAyah, playing, isPageMode, pageSegments, ayahs.length, jumpToAyah]);

  const tracksForReciter = useCallback(
    (recId: string, juzOverride?: number): Track[] => {
      const targetJuz = juzOverride ?? (initialJuzParam > 0 ? initialJuzParam : 0);
      if (targetJuz > 0) {
        return buildJuzTracks(recId, targetJuz, setting('quality'));
      }
      // If full surah isn't downloaded individually for this reciter, check if a downloaded Juz covers it
      // so continuous Juz playback (e.g. Juz 1: Al-Fatiha 1-7 -> Al-Baqarah 1-141) continues cleanly.
      const hasExactSurah = downloads.some((d) => d.id === surahDownloadId(recId, n));
      const recCov = covByReciter.get(recId);
      if (!hasExactSurah && recCov && recCov.juzList.length > 0 && n === 1) {
        return buildJuzTracks(recId, recCov.juzList[0], setting('quality'));
      }
      return ayahs.map((_, i) => ({
        id: `ayah:${n}:${i + 1}`,
        title: `سورة ${s.name} · الآية ${i + 1}`,
        artist: reciterName(recId),
        album: `سورة ${s.name}`,
        artworkUrl: 'https://images.unsplash.com/photo-1609599006353-e629aaabfeae?auto=format&fit=crop&w=600&q=80',
        uri: localAyahUri(recId, n, i + 1) ?? ayahAudioUrl(recId, n, i + 1, setting('quality')),
        meta: { surah: n, ayah: i + 1 },
      }));
    },
    [ayahs, covByReciter, downloads, initialJuzParam, n, s.name, setting],
  );

  const playWithReciter = useCallback(
    (recId: string, a: number, juzOverride?: number) => {
      const q = tracksForReciter(recId, juzOverride);
      const idx = Math.max(0, q.findIndex((tr) => tr.id === `ayah:${n}:${a}`));
      setRate(playbackSpeedFromLabel(setting('speed')));
      playQueue(q, idx, { autoNext: setting('autoNext'), repeat });
      set({ lastRead: { surah: n, ayah: a } });
    },
    [n, repeat, set, setting, tracksForReciter],
  );

  const selectReciter = (recId: string) => {
    setSetting('reciter', recId);
    setReciterOpen(false);
    const pendingAyah = pendingPlayAyahRef.current;
    pendingPlayAyahRef.current = null;
    if (pendingAyah !== null) {
      if (!online && !isAyahDownloadedForReciter(recId, pendingAyah)) {
        flash(`القارئ ${reciterName(recId)} غير منزّل بدون اتصال لهذه الآية.`);
        return;
      }
      flash(`تشغيل بصوت: ${reciterName(recId)}`);
      playWithReciter(recId, pendingAyah);
      return;
    }
    flash(`تم اختيار القارئ: ${reciterName(recId)}`);
    if (nowAyah && playing) {
      playWithReciter(recId, nowAyah, playingMetaJuz ?? undefined);
    }
  };

  const playFrom = useCallback(
    (a: number, juzOverride?: number) => {
      if (!online && !isAyahDownloadedForReciter(reciter, a)) {
        const offlineReady = RECITERS.filter((rItem) => isAyahDownloadedForReciter(rItem.id, a));
        if (offlineReady.length > 0) {
          pendingPlayAyahRef.current = a;
          setReciterOpen(true);
          flash('اختر القارئ المنزّل للتشغيل بدون نت.');
          return;
        }
        if (activeCov && activeCov.ranges.length > 0) {
          flash(`الآية ${toArabicDigits(a)} خارج الجزء المنزّل (المتاح: ${formatAyahRanges(activeCov.ranges)}).`);
          return;
        }
        flash('لا يوجد اتصال، وهذه السورة غير منزّلة لأي قارئ.');
        return;
      }
      playWithReciter(reciter, a, juzOverride);
    },
    [activeCov, flash, isAyahDownloadedForReciter, online, playWithReciter, reciter],
  );

  const onMain = () => {
    if (nowAyah) toggle();
    else playFrom(sel ?? hitAyah ?? currentAyah ?? 1);
  };

  // Auto-follow when continuous Juz playback crosses from one Surah to the next (e.g. Al-Fatiha 7 -> Al-Baqarah 1)
  useEffect(() => {
    if (
      !isFocusedRef.current ||
      !playing ||
      !playingMetaJuz ||
      playingMetaSurah === null ||
      playingMetaSurah === n
    ) {
      return;
    }
    router.replace({
      pathname: '/reader/[surah]',
      params: { surah: String(playingMetaSurah), ayah: String(playingMetaAyah), juz: String(playingMetaJuz) },
    });
  }, [n, playing, playingMetaAyah, playingMetaJuz, playingMetaSurah, router]);

  useEffect(() => {
    if (!wantsAutoplay || autoplayedRef.current || !ayahs.length) return;
    autoplayedRef.current = true;
    const startA = initialTargetAyah > 0 ? initialTargetAyah : 1;
    const timer = setTimeout(() => {
      playFrom(startA);
    }, 60);
    return () => clearTimeout(timer);
  }, [ayahs.length, initialTargetAyah, playFrom, wantsAutoplay]);

  // FlatList needs a stable callback; the surah number is read from a ref inside it.
  const nRef = useRef(n);
  useEffect(() => {
    nRef.current = n;
  }, [n]);
  // Ayahs on screen and the last scroll time, for the Quran log below.
  const visible = useRef<number[]>([]);
  const lastMove = useRef(0);
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    if (Date.now() < jumpLockUntilRef.current) return;
    const first = viewableItems[0];
    if (first?.item) {
      if (typeof first.item === 'string') {
        const base = windowStartRef.current;
        const a = base + (first.index != null ? first.index : 0) + 1;
        setCurrentAyah(a);
        useApp.getState().set({ lastRead: { surah: nRef.current, ayah: a } });
        visible.current = viewableItems.flatMap((v) => (v.index != null ? [base + v.index + 1] : []));
      } else {
        const seg = first.item as SurahPageSegment;
        setCurrentAyah(seg.startAyah);
        setCurrentPage(seg.page);
        useApp.getState().set({ lastRead: { surah: nRef.current, ayah: seg.startAyah } });
        const allVisibleAyahs: number[] = [];
        viewableItems.forEach((v) => {
          const sSeg = v.item as SurahPageSegment;
          if (sSeg?.startAyah && sSeg?.endAyah) {
            for (let a = sSeg.startAyah; a <= sSeg.endAyah; a++) allVisibleAyahs.push(a);
          }
        });
        visible.current = allVisibleAyahs;
      }
    }
    lastMove.current = Date.now();
  });

  // Quran log: every TICK_S seconds while this screen is open and the app in front, the ayahs on screen
  // count as read and the playing ayah as heard. Time counts only while the user scrolls or listens
  // (not while the phone is left open on the page). Saved once a minute and on leaving.
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      let pending = { read: new Set<number>(), heard: new Set<number>(), seconds: 0 };
      const flush = () => {
        if (!pending.read.size && !pending.heard.size && !pending.seconds) return;
        useApp.getState().logQuran(n, { read: [...pending.read], heard: [...pending.heard], seconds: pending.seconds });
        pending = { read: new Set(), heard: new Set(), seconds: 0 };
      };
      let ticks = 0;
      const opened = Date.now();
      const id = setInterval(() => {
        if (RNAppState.currentState !== 'active') return;
        const au = useAudio.getState();
        const id0 = au.queue[au.index]?.id;
        const heard = au.playing && id0?.startsWith(`ayah:${n}:`) ? Number(id0.split(':')[2]) : null;
        const listening = heard != null;
        const reading = Date.now() - Math.max(lastMove.current, opened) < IDLE_MS;
        if (reading) visible.current.forEach((a) => pending.read.add(a));
        if (heard != null) pending.heard.add(heard);
        if (reading || listening) pending.seconds += TICK_S;
        if (++ticks % 12 === 0) flush();
      }, TICK_S * 1000);
      const sub = RNAppState.addEventListener('change', (st) => st !== 'active' && flush());
      return () => {
        isFocusedRef.current = false;
        clearInterval(id);
        sub.remove();
        flush();
      };
    }, [n]),
  );

  const openDownloadSheet = () => {
    setDlSheetTarget({ kind: 'surah', surah: n });
  };

  const isBookmarkHere = quranBookmark?.surah === n && (
    isPageMode ? quranBookmark?.page === currentPage : quranBookmark?.ayah === currentAyah
  );

  const marked = !!fold[n];
  const currentJuz = pageSegments.find((p) => p.page === currentPage)?.juz ?? pageSegments[0]?.juz ?? 1;
  const pillStyle = (active: boolean) => ({
    height: 32,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: active ? gc : 'rgba(255,255,255,.38)',
    backgroundColor: active ? 'rgba(196,166,106,.28)' : 'rgba(255,255,255,.08)',
    borderRadius: 99,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 4,
  });

  const { isWebWide } = useLayout();

  const header = (
    <Hero
      radius={isWebWide ? 20 : 0}
      pad={0}
      diamond={{ size: 120, left: -40, top: -30 }}
      style={
        isWebWide
          ? {
              borderRadius: 20,
              paddingTop: 14,
              paddingBottom: 14,
              paddingHorizontal: 20,
              gap: 10,
              borderWidth: 1,
              borderColor: 'rgba(196,166,106,0.35)',
            }
          : {
              borderBottomLeftRadius: 20,
              borderBottomRightRadius: 20,
              paddingTop: top,
              paddingBottom: 12,
              paddingHorizontal: 16,
              gap: 10,
            }
      }>
      {/* الصف الأول: رجوع + اسم السورة والصفحة + بحث */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <BackLink label="القرآن" href="/quran" color={gc} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Txt font="display" size={24} weight={700} lh={1.25} color="#FFFFFF" accessibilityRole="header" numberOfLines={1}>
            سورة {s.name}
          </Txt>
          <Txt size={13} color="#CFE0DA" numberOfLines={1}>
            ص {toArabicDigits(currentPage)} · {juzName(currentJuz)} · {s.type}
          </Txt>
        </View>
        <Press
          onPress={() => setSearchOpen((v) => !v)}
          accessibilityRole="button"
          label="بحث في السورة"
          style={{
            width: 36,
            height: 36,
            borderWidth: 1,
            borderColor: searchOpen ? gc : 'rgba(255,255,255,.45)',
            backgroundColor: searchOpen ? 'rgba(196,166,106,.3)' : 'rgba(255,255,255,.08)',
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon d={ICON.search} size={16} color={searchOpen ? gc : '#FFFFFF'} sw={2.2} />
        </Press>
      </View>

      {/* الصف الثاني: شريط الأدوات المرن في صف نظيف */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Press
            onPress={() => {
              const next = isPageMode ? 'آيات مجزأة' : 'صفحات المصحف';
              if (currentAyah > 1) pendingModeJumpRef.current = currentAyah;
              setLocalMode(next);
              setSetting('quranMode', next);
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: isPageMode }}
            label="نمط قراءة القرآن"
            style={pillStyle(isPageMode)}>
            <Txt size={13} weight={600} color={isPageMode ? gc : '#FFFFFF'}>
              {isPageMode ? 'صفحات ✓' : 'مجزأة'}
            </Txt>
          </Press>
          <Press
            onPress={() => set({ rt: rt === 'sepia' ? 'default' : 'sepia' })}
            accessibilityRole="switch"
            accessibilityState={{ checked: rt === 'sepia' }}
            label="الوضع الورقي"
            style={pillStyle(rt === 'sepia')}>
            <Txt size={13} weight={600} color={rt === 'sepia' ? gc : '#FFFFFF'}>
              {rt === 'sepia' ? 'ورقي ✓' : 'ورقي'}
            </Txt>
          </Press>
          <Press
            onPress={() => {
              const segNow = pageSegments.find((p) => p.page === currentPage);
              const bookmarkAyah =
                sel && (!isPageMode || !segNow || (sel >= segNow.startAyah && sel <= segNow.endAyah))
                  ? sel
                  : currentAyah;
              setQuranBookmark(n, bookmarkAyah, currentPage);
              flash(`تم حفظ فاصل القراءة عند سورة ${s.name} · الآية ${bookmarkAyah}`);
            }}
            accessibilityRole="button"
            label="حفظ فاصل القراءة"
            style={pillStyle(isBookmarkHere)}>
            <FillIn
              on={isBookmarkHere}
              empty={<Icon d={ICON.bookmark} size={13} color="#FFFFFF" sw={2} />}
              full={<Icon d={ICON.bookmark} size={13} color={gc} filled sw={2} />}
            />
            <Txt size={13} weight={600} color={isBookmarkHere ? gc : '#FFFFFF'}>
              {isBookmarkHere ? 'الفاصل' : 'فاصل'}
            </Txt>
          </Press>
          <Press
            onPress={() => {
              const next = !quranBright;
              setSetting('quranBright', next);
              flash(next ? 'تم تفعيل الإضاءة العالية لقراءة القرآن' : 'تمت إعادة إضاءة الشاشة الافتراضية');
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: quranBright }}
            label="إضاءة عالية أثناء القراءة"
            style={pillStyle(quranBright)}>
            <Txt size={13} weight={600} color={quranBright ? gc : '#FFFFFF'}>
              {quranBright ? 'سطوع ✓' : 'سطوع'}
            </Txt>
          </Press>
          <Press
            onPress={() => {
              const next = !showQuranNotes;
              setSetting('quranNotes', next);
              flash(next ? 'تم إظهار الملاحظات الملوَّنة على الآيات' : 'تم إخفاء التلوين لقراءة خالصة');
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: showQuranNotes }}
            label="إظهار أو إخفاء الملاحظات الملونة"
            style={pillStyle(showQuranNotes)}>
            <Txt size={13} weight={600} color={showQuranNotes ? gc : '#FFFFFF'}>
              {showQuranNotes ? 'ملاحظات ✓' : 'ملاحظات'}
            </Txt>
          </Press>
          <Press
            onPress={() => {
              setSearchOpen(false);
              setFocusMode(true);
            }}
            accessibilityRole="button"
            label="وضع القراءة الغامر"
            style={pillStyle(false)}>
            <Txt size={13} weight={600} color="#FFFFFF">
              تركيز
            </Txt>
          </Press>
      </View>
      {searchOpen && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: 'rgba(255,255,255,0.12)',
              borderColor: 'rgba(196,166,106,0.55)',
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 12,
              height: 40,
            }}>
            <Icon d={ICON.search} size={15} color="#CFE0DA" />
            <TextInput
              value={surahQuery}
              onChangeText={setSurahQuery}
              placeholder="ابحث بكلمة أو رقم الآية داخل السورة..."
              placeholderTextColor="#B4CEC6"
              style={{ flex: 1, fontFamily: font('ui'), fontSize: 13, color: '#FFFFFF', textAlign: 'right' }}
              autoFocus
            />
            {!!surahQuery && (
              <Press onPress={() => setSurahQuery('')} label="مسح">
                <Icon d={ICON.close} size={14} color="#CFE0DA" />
              </Press>
            )}
          </View>
          {surahHits.length > 0 && (
            <ScrollView style={{ maxHeight: 200 }} contentContainerStyle={{ gap: 6 }}>
              {surahHits.map((h) => (
                <Press
                  key={h.ayah}
                  onPress={() => {
                    setHitAyah(h.ayah);
                    setHighlightQuery(surahQuery.trim());
                    setSearchOpen(false);
                    jumpToAyah(h.ayah);
                  }}
                  label={`الآية ${h.ayah}`}
                  style={{
                    backgroundColor: 'rgba(14, 42, 37, 0.85)',
                    borderRadius: 8,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderWidth: 1,
                    borderColor: 'rgba(196,166,106,0.35)',
                  }}>
                  <Txt size={13} weight={700} color={gc}>
                    الآية {toArabicDigits(h.ayah)}
                  </Txt>
                  <HighlightedQuranText
                    snippet={h.snippet}
                    size={16}
                    lh={1.8}
                    color="#FFFFFF"
                    highlightColor={gc}
                    highlightBg="rgba(196,166,106,0.28)"
                  />
                </Press>
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </Hero>
  );

  const onAyahCardPress = useCallback(
    (a: number) => {
      setSel(a);
      setTab('tafsir');
      set({ lastRead: { surah: n, ayah: a } });
    },
    [n, set, setSel, setTab],
  );
  return (
    <Column bg={bg} fullWidth={isWebWide}>
      <StatusBar style={focusMode ? (sepia || !dark ? 'dark' : 'light') : 'light'} hidden={focusMode} />
      {!focusMode &&
        (isWebWide ? (
          <View style={{ width: '100%', maxWidth: 960, alignSelf: 'center', paddingHorizontal: 32, paddingTop: 14, paddingBottom: 10 }}>
            {header}
          </View>
        ) : (
          header
        ))}
      {focusMode && (
        <Press
          onPress={() => setFocusMode(false)}
          accessibilityRole="button"
          label="إظهار أدوات القراءة"
          style={{
            position: 'absolute',
            top: Math.max(insets.top, 10) + 6,
            left: 16,
            zIndex: 20,
            paddingHorizontal: 12,
            height: 34,
            borderRadius: 99,
            backgroundColor: t.primary,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            opacity: 0.92,
          }}>
          <Icon d={ICON.close} size={13} color="#FFFFFF" sw={2.2} />
          <Txt size={13} weight={700} color="#FFFFFF">
            إظهار الأدوات
          </Txt>
        </Press>
      )}
      <FlatList
        key={isPageMode ? 'pages' : 'cards'}
        ref={listRef}
        data={!ayahs.length ? [] : isPageMode ? visiblePages : visibleAyahs}
        extraData={`${isPageMode}:${sepia}:${sel}:${hitAyah}:${highlightQuery}:${nowAyah}:${playing}`}
        keyExtractor={(item, i) => (isPageMode ? `page-${(item as SurahPageSegment).page}` : `ayah-${windowStart + i}`)}
        style={{ flex: 1, width: '100%' }}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 120 && Math.abs(h - listHeight) > 8) setListHeight(h);
        }}
        contentContainerStyle={{
          paddingTop: focusMode ? Math.max(insets.top, 12) + 42 : 10,
          paddingHorizontal: isWebWide ? 32 : isPageMode ? 12 : 16,
          paddingBottom: 24,
          gap: isPageMode ? 0 : 10,
          width: '100%',
          maxWidth: isWebWide ? 960 : undefined,
          alignSelf: 'center',
        }}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 25 }}
        maintainVisibleContentPosition={windowStart > 0 ? { minIndexForVisible: 0 } : undefined}
        onScrollToIndexFailed={(e) => {
          const prev = scrollRetryRef.current;
          const sameTarget = prev && prev.index === e.index;
          const attempts = sameTarget ? prev.attempts + 1 : 1;
          if (prev?.timer) clearTimeout(prev.timer);
          if (attempts > 12) return;

          const nextOffset = nextScrollOffsetEstimate({
            index: e.index,
            averageItemLength: e.averageItemLength,
            highestMeasuredFrameIndex: e.highestMeasuredFrameIndex,
            isPageMode,
            previousOffset: sameTarget ? prev.lastOffset : 0,
          });
          jumpLockUntilRef.current = Date.now() + 900;
          listRef.current?.scrollToOffset({ offset: nextOffset, animated: false });
          const timer = setTimeout(() => {
            listRef.current?.scrollToIndex({ index: e.index, animated: false, viewPosition: 0.1 });
          }, 120);
          scrollRetryRef.current = { index: e.index, attempts, lastOffset: nextOffset, timer };
        }}
        initialNumToRender={isPageMode ? 3 : 10}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews={false}
        ListHeaderComponent={
          ayahs.length > 0 && windowStart > 0 ? (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <Press
                onPress={() => {
                  const step = isPageMode ? 8 : 25;
                  setWindowStart((prev) => expandWindowBackwards(prev, step));
                }}
                label={isPageMode ? 'عرض الصفحات السابقة' : 'عرض الآيات السابقة'}
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: r(14),
                  backgroundColor: t.soft,
                  borderWidth: 1,
                  borderColor: t.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Txt size={13} weight={700} color={t.primary}>
                  {isPageMode ? '↑ عرض الصفحات السابقة' : '↑ عرض الآيات السابقة'}
                </Txt>
              </Press>
              <Press
                onPress={() => {
                  windowStartRef.current = 0;
                  setWindowStart(0);
                  setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), 20);
                }}
                label="الانتقال لأول السورة"
                style={{
                  height: 36,
                  paddingHorizontal: 14,
                  borderRadius: r(14),
                  backgroundColor: t.goldSoft,
                  borderWidth: 1,
                  borderColor: gc,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Txt size={13} weight={700} color={t.goldInk}>
                  أول السورة
                </Txt>
              </Press>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          textError ? (
            <View style={{ backgroundColor: t.errBg, borderRadius: r(14), padding: 14, gap: 8 }}>
              <Txt size={15} color={t.errInk} lh={1.8}>
                تعذّر تحميل نص المصحف.
              </Txt>
              <Button variant="secondary" onPress={retry} style={{ alignSelf: 'flex-start', borderColor: t.errInk, minHeight: 36 }}>
                <Txt size={15} weight={600} color={t.errInk}>
                  إعادة المحاولة
                </Txt>
              </Button>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {[1, 2, 3, 4, 5].map((k) => (
                <Skeleton key={k} height={62} />
              ))}
            </View>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 10, paddingTop: 6, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                size="sm"
                variant="secondary"
                disabled={n <= 1}
                onPress={() => router.replace({ pathname: '/reader/[surah]', params: { surah: String(n - 1) } })}
                style={{ flex: 1 }}>
                {n > 1 ? `‹ ${surah(n - 1).name}` : 'بداية المصحف'}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={n >= 114}
                onPress={() => router.replace({ pathname: '/reader/[surah]', params: { surah: String(n + 1) } })}
                style={{ flex: 1 }}>
                {n < 114 ? `${surah(n + 1).name} ›` : 'نهاية المصحف'}
              </Button>
            </View>
            <Txt size={13} color={t.muted} align="center" lh={1.6}>
              اضغط على أي آية لعرض التفسير والاستماع والتجويد ووضع الفاصل.
            </Txt>
            <Press onPress={() => Linking.openURL('https://tanzil.net')} label="مصدر النص: مشروع تنزيل" accessibilityRole="link" style={{ paddingVertical: 4 }}>
              <Txt size={13} color={t.muted} align="center" lh={1.6}>
                نص المصحف بالرسم العثماني من مشروع تنزيل (tanzil.net) — برخصة المشاع الإبداعي 3.0.
              </Txt>
            </Press>
          </View>
        }
        renderItem={({ item, index }) => {
          if (isPageMode) {
            const segment = item as SurahPageSegment;
            const activeSel = sel ?? hitAyah;
            const pageSel = activeSel && activeSel >= segment.startAyah && activeSel <= segment.endAyah ? activeSel : null;
            const pageHit = hitAyah && hitAyah >= segment.startAyah && hitAyah <= segment.endAyah ? hitAyah : null;
            const pageNow = nowAyah && nowAyah >= segment.startAyah && nowAyah <= segment.endAyah ? nowAyah : null;
            return (
              <MushafPageItem
                segment={segment}
                ayahs={ayahs}
                surahMeta={s}
                sel={pageSel}
                hitAyah={pageHit}
                highlightQuery={highlightQuery}
                nowAyah={pageNow}
                playing={!!pageNow && playing}
                onAyahPress={onAyahCardPress}
                sepia={sepia}
                dark={dark}
                showNotes={showQuranNotes}
                ayahNotes={ayahNotes}
                card={card}
                fontSize={quranFontSize}
                lineHeightRatio={quranLineHeight}
                minHeight={listHeight > 120 ? Math.max(320, listHeight - 28) : undefined}
                onMeasureHeight={(h) => {
                  pageHeightsRef.current[segment.page] = h;
                  const pending = pendingAyahScrollRef.current;
                  if (pending) {
                    const targetFullIdx = pageSegments.findIndex((p) => p.page === pending.segmentPage);
                    if (targetFullIdx >= 0) {
                      const exact = computePageAyahOffset(targetFullIdx, pending.ayah);
                      if (exact !== null) {
                        pendingAyahScrollRef.current = null;
                        jumpLockUntilRef.current = Date.now() + 700;
                        listRef.current?.scrollToOffset({ offset: exact, animated: false });
                      }
                    }
                  }
                }}
                t={t}
                gc={gc}
                r={r}
              />
            );
          }

          const a = windowStart + index + 1;
          const isHit = hitAyah === a;
          const isSel = sel === a || isHit;
          const isNow = nowAyah === a && playing;
          return (
            <AyahCardItem
              surahNum={n}
              ayahNum={a}
              text={item as string}
              isSel={isSel}
              isHit={isHit}
              highlightQuery={highlightQuery}
              isNow={isNow}
              showNotes={showQuranNotes}
              userNote={ayahNotes[`${n}:${a}`]}
              dark={dark}
              sepia={sepia}
              card={card}
              fontSize={quranFontSize}
              onPress={onAyahCardPress}
              t={t}
              gc={gc}
              r={r}
            />
          );
        }}
      />

      {/* مشغل الصوت السفلي — تحكم كامل بالتكرار (١×/٣×/٥×/∞) والسرعة والقارئ */}
      {!focusMode && (
        <View
          style={{
            backgroundColor: t.card,
            borderTopWidth: 1,
            borderColor: t.line,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 12) + 12,
          }}>
          <View
            style={{
              width: '100%',
              maxWidth: isWebWide ? 960 : undefined,
              alignSelf: 'center',
              paddingHorizontal: isWebWide ? 32 : 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
          <Press
            onPress={onMain}
            label={playing && nowAyah ? 'إيقاف مؤقت' : 'تشغيل'}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.btn, alignItems: 'center', justifyContent: 'center' }}>
            <PlayGlyph playing={!!(playing && nowAyah)} size={14} color={t.btnText} />
          </Press>
          <Press
            onPress={() => setReciterOpen(true)}
            accessibilityRole="button"
            label={`تغيير القارئ: ${reciterName(reciter)}`}
            style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Txt size={13} weight={700} numberOfLines={1} style={{ flexShrink: 1 }}>
                {nowAyah ? `الآية ${toArabicDigits(nowAyah)}` : sel ? `الآية ${toArabicDigits(sel)}` : 'تشغيل'} · {reciterShortName(reciter)}
              </Txt>
              <Txt size={13} weight={700} color={t.primary}>
                ▾
              </Txt>
              {activeCov ? (
                <Txt size={13} weight={700} color={t.goldInk}>
                  {activeCov.complete ? '✓ أوفلاين' : `✓ ${formatAyahRanges(activeCov.ranges)}`}
                </Txt>
              ) : !online && surahDlCovs.length > 0 ? (
                <Txt size={13} weight={700} color={t.goldInk} numberOfLines={1}>
                  منزّل: {reciterShortName(surahDlCovs[0].reciterId)}
                </Txt>
              ) : null}
            </View>
            <ProgressBar value={nowAyah ? (nowAyah / s.ayas) * 100 : 0} height={4} />
          </Press>
          {/* تكرار الآية ١× / ٣× / ٥× / ∞ */}
          <Press
            onPress={() => {
              const cycle = [1, 3, 5, 0];
              const next = cycle[(cycle.indexOf(repeat) + 1) % cycle.length];
              setRepeat(next);
            }}
            accessibilityRole="button"
            label="تكرار الآية"
            style={{
              height: 32,
              paddingHorizontal: 9,
              borderRadius: 8,
              backgroundColor: repeat !== 1 ? t.goldSoft : t.soft,
              borderWidth: 1,
              borderColor: repeat !== 1 ? gc : t.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Txt size={13} weight={700} color={repeat !== 1 ? t.goldInk : t.primary}>
              {repeat === 0 ? '∞' : `${toArabicDigits(repeat)}×`}
            </Txt>
          </Press>
          {/* سرعة التلاوة */}
          <Press
            onPress={() => {
              const speeds = [1, 1.25, 1.5, 0.75];
              const next = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
              setRate(next);
            }}
            accessibilityRole="button"
            label="سرعة التلاوة"
            style={{
              height: 32,
              paddingHorizontal: 8,
              borderRadius: 8,
              backgroundColor: rate !== 1 ? t.soft : t.bg,
              borderWidth: 1,
              borderColor: t.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Txt size={13} weight={700} color={t.ink} ltr>
              {rate}×
            </Txt>
          </Press>
          {(playing || nowAyah !== null || Boolean(playingTrack)) && (
            <Press
              onPress={() => stop()}
              label="إغلاق المشغل"
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon d={ICON.close} size={16} color={t.muted} sw={2.2} />
            </Press>
          )}
          {downloadsSupported && (
            <Press
              onPress={openDownloadSheet}
              label={downloaded ? 'إدارة تنزيل السورة أو الجزء' : 'تنزيل السورة أو الجزء باختيار الشيخ'}
              style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
              {downloaded ? (
                <Txt size={17} color={t.primary}>
                  ✓
                </Txt>
              ) : (
                <Icon d={ICON.download} size={20} color={t.primary} sw={2} />
              )}
            </Press>
          )}
          </View>
        </View>
      )}

      <BottomSheet visible={sel !== null} onClose={() => setSel(null)} maxHeight={0.75} label={`الآية ${sel ?? ''}`} scrim="rgba(10,24,21,0.45)">
        {sel !== null && (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Txt font="display" size={24} weight={700} accessibilityRole="header">
                الآية {toArabicDigits(sel)}
              </Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {/* وضع فاصل القراءة عند الآية */}
                <Press
                  onPress={() => {
                    const page = pageSegments.find((p) => sel >= p.startAyah && sel <= p.endAyah)?.page;
                    setQuranBookmark(n, sel, page);
                    flash(`تم حفظ فاصل القراءة عند سورة ${s.name} · الآية ${sel}`);
                  }}
                  accessibilityRole="button"
                  label="وضع فاصل القراءة عند هذه الآية"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 10,
                    height: 36,
                    borderRadius: r(14),
                    backgroundColor: quranBookmark?.surah === n && quranBookmark?.ayah === sel ? t.goldSoft : t.soft,
                    borderWidth: 1,
                    borderColor: quranBookmark?.surah === n && quranBookmark?.ayah === sel ? gc : t.line,
                  }}>
                  <FillIn
                    on={quranBookmark?.surah === n && quranBookmark?.ayah === sel}
                    empty={<Icon d={ICON.bookmark} size={15} color={t.primary} sw={2} />}
                    full={<Icon d={ICON.bookmark} size={15} color={t.goldInk} filled sw={2} />}
                  />
                  <Txt size={13} weight={700} color={quranBookmark?.surah === n && quranBookmark?.ayah === sel ? t.goldInk : t.primary}>
                    {quranBookmark?.surah === n && quranBookmark?.ayah === sel ? 'الفاصل هنا ✓' : 'حفظ كفاصل'}
                  </Txt>
                </Press>

                {/* تمييز الآية بنجمة للمحفوظات */}
                <Press
                  onPress={() => {
                    toggleStarAyah(n, sel);
                    const isStarred = !starAyahs[`${n}:${sel}`];
                    flash(isStarred ? `تمت إضافة الآية ${sel} إلى المحفوظات ★` : `أزيلت الآية ${sel} من المحفوظات`);
                  }}
                  accessibilityRole="button"
                  label="تمييز الآية بنجمة"
                  style={{
                    width: 38,
                    height: 36,
                    borderRadius: r(14),
                    backgroundColor: starAyahs[`${n}:${sel}`] ? t.goldSoft : t.soft,
                    borderWidth: 1,
                    borderColor: starAyahs[`${n}:${sel}`] ? gc : t.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <FillIn
                    on={!!starAyahs[`${n}:${sel}`]}
                    empty={<Txt size={17} color={t.muted}>☆</Txt>}
                    full={<Txt size={17} color={gc}>★</Txt>}
                  />
                </Press>

                {/* حفظ السورة كاملة */}
                <Press
                  onPress={() => {
                    cycleFold(n);
                    const willMark = !fold[n];
                    flash(willMark ? `أضيفت سورة ${s.name} إلى المحفوظات ★` : `أزيلت سورة ${s.name} من المحفوظات`);
                  }}
                  accessibilityRole="button"
                  label={marked ? `سورة محفوظة: ${fold[n]}` : 'حفظ السورة'}
                  style={{
                    height: 36,
                    paddingHorizontal: 8,
                    borderRadius: r(14),
                    backgroundColor: marked ? t.goldSoft : t.soft,
                    borderWidth: 1,
                    borderColor: marked ? gc : t.line,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}>
                  <Txt size={15} color={marked ? gc : t.muted}>
                    {marked ? '★' : '☆'}
                  </Txt>
                  <Txt size={13} color={marked ? t.goldInk : t.muted}>
                    {marked ? fold[n] : 'سورة'}
                  </Txt>
                </Press>
              </View>
            </View>
            <Txt font="quran" size={22} lh={2.1} color={t.ink}>
              {ayahs[sel - 1]}
            </Txt>
            <NotebookSaveButton
              compact
              share
              category="قرآن"
              noteText={`﴿${ayahs[sel - 1]}﴾\n\n— سورة ${s.name} · الآية ${sel}`}
              itemLabel="الآية"
            />
            {(() => {
              const selCurated = getNotesForAyah(n, sel);
              const selUser = ayahNotes[`${n}:${sel}`];
              const badgeKind = selUser?.color ?? selCurated[0]?.kind ?? null;
              if (!badgeKind && !selUser?.text) return null;
              const badgeTheme = badgeKind ? getQuranNoteTheme(badgeKind, dark, sepia) : null;
              return (
                <Press
                  onPress={() => setTab('notes')}
                  label="عرض ملاحظات وتنبيهات الآية"
                  style={{
                    backgroundColor: badgeTheme?.bg ?? t.goldSoft,
                    borderWidth: 1,
                    borderColor: badgeTheme?.border ?? gc,
                    borderRadius: r(14),
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}>
                  <Txt size={13} weight={700} color={badgeTheme?.accent ?? t.goldInk} numberOfLines={1} style={{ flex: 1 }}>
                    {selCurated[0] ? `◆ ${selCurated[0].title}` : '✎ لديك ملاحظة وتلوين على هذه الآية'}
                  </Txt>
                  <Txt size={13} weight={700} color={badgeTheme?.accent ?? t.goldInk}>
                    {selCurated.length > 1 ? `(${selCurated.length}) عرض ‹` : 'عرض ‹'}
                  </Txt>
                </Press>
              );
            })()}
            <Segmented
              options={[
                { value: 'tafsir', label: 'تفسير' },
                { value: 'notes', label: 'ملاحظات' },
                { value: 'listen', label: 'استماع' },
                { value: 'tajweed', label: 'تجويد' },
              ]}
              value={tab}
              onChange={setTab}
              height={40}
              label="أقسام الآية"
            />
            {!online && tab !== 'tajweed' && tab !== 'notes' && !(tab === 'listen' && (hasAnyOfflineForSurah || isAyahDownloadedForReciter(reciter, sel))) ? (
              <View style={{ backgroundColor: t.errBg, borderRadius: r(14), padding: 14, gap: 8 }}>
                <Txt size={15} color={t.errInk} lh={1.8}>
                  تعذّر تحميل هذا القسم بدون اتصال.
                </Txt>
                <Press onPress={() => flash(online ? 'تمت إعادة الاتصال' : 'ما زال الاتصال منقطعًا')} label="إعادة المحاولة" style={{ alignSelf: 'flex-start', borderWidth: 1.5, borderColor: t.errInk, borderRadius: r(8), paddingHorizontal: 14, height: 36, justifyContent: 'center' }}>
                  <Txt size={15} weight={600} color={t.errInk}>
                    إعادة المحاولة
                  </Txt>
                </Press>
              </View>
            ) : tab === 'notes' ? (
              <View style={{ gap: 14 }}>
                {(() => {
                  const curatedList = getNotesForAyah(n, sel);
                  const userNote = ayahNotes[`${n}:${sel}`];
                  return (
                    <>
                      {/* بطاقات الملاحظات العلمية الموثقة على الآية */}
                      {curatedList.length > 0 ? (
                        <View style={{ gap: 10 }}>
                          <Txt size={15} weight={700} color={t.primary}>
                            فوائد وملاحظات علمية موثّقة:
                          </Txt>
                          {curatedList.map((cn) => {
                            const st = getQuranNoteTheme(cn.kind, dark, sepia);
                            return (
                              <View
                                key={cn.id}
                                style={{
                                  backgroundColor: st.bg,
                                  borderWidth: 1,
                                  borderColor: st.border,
                                  borderRightWidth: 4,
                                  borderRightColor: st.accent,
                                  borderRadius: r(14),
                                  padding: 12,
                                  gap: 6,
                                }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                  <View style={{ backgroundColor: st.chipBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                                    <Txt size={13} weight={700} color={st.accent}>
                                      {st.label}
                                    </Txt>
                                  </View>
                                  <Txt size={13} color={t.muted} numberOfLines={1} style={{ flex: 1, textAlign: 'left' }}>
                                    {cn.source}
                                  </Txt>
                                </View>
                                <Txt size={15} weight={700} color={t.ink}>
                                  {cn.title}
                                </Txt>
                                <Txt size={15} lh={1.85} color={t.body}>
                                  {cn.summary}
                                </Txt>
                                {cn.termId ? (
                                  <Press
                                    onPress={() => {
                                      setSel(null);
                                      router.navigate('/quran/vocab');
                                    }}
                                    label="عرض المصطلح في مفردات القرآن"
                                    style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                                    <Txt size={13} weight={700} color={st.accent}>
                                      افتح التفصيل في غريب القرآن ←
                                    </Txt>
                                  </Press>
                                ) : null}
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        <View style={{ backgroundColor: t.soft, borderRadius: r(14), padding: 12 }}>
                          <Txt size={13} color={t.muted} lh={1.7}>
                            يمكنك تمييز هذه الآية بلون محدد وكتابة فائدتك أو ملاحظتك الشخصية لحفظها والرجوع إليها أثناء التلاوة.
                          </Txt>
                        </View>
                      )}

                      {/* تلوين وملاحظة المستخدم الشخصية */}
                      <View
                        style={{
                          backgroundColor: t.card,
                          borderWidth: 1,
                          borderColor: t.line,
                          borderRadius: r(14),
                          padding: 14,
                          gap: 10,
                        }}>
                        <Txt size={15} weight={700} color={t.ink}>
                          تلوين الآية وملاحظتي الخاصة:
                        </Txt>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                          {QURAN_NOTE_KINDS.map((kind) => {
                            const st = getQuranNoteTheme(kind, dark, sepia);
                            const selected = userNote?.color === kind;
                            return (
                              <Press
                                key={kind}
                                onPress={() => {
                                  setAyahNote(n, sel, { color: selected ? null : kind });
                                  flash(selected ? 'أُزيل تلوين الآية' : `مُيّزت الآية بلون ${QURAN_NOTE_LABELS[kind].label}`);
                                }}
                                label={`تمييز بلون ${st.label}`}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 6,
                                  paddingHorizontal: 10,
                                  height: 34,
                                  borderRadius: r(8),
                                  backgroundColor: selected ? st.chipBg : t.bg,
                                  borderWidth: selected ? 1.5 : 1,
                                  borderColor: selected ? st.accent : t.line,
                                }}>
                                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: st.dot }} />
                                <Txt size={13} weight={selected ? 700 : 500} color={selected ? st.accent : t.ink}>
                                  {st.shortLabel}
                                </Txt>
                              </Press>
                            );
                          })}
                          {userNote?.color ? (
                            <Press
                              onPress={() => {
                                setAyahNote(n, sel, { color: null });
                                flash('أُزيل اللون الشخصي للآية');
                              }}
                              label="إزالة اللون"
                              style={{
                                paddingHorizontal: 10,
                                height: 34,
                                borderRadius: r(8),
                                backgroundColor: t.bg,
                                borderWidth: 1,
                                borderColor: t.line,
                                justifyContent: 'center',
                              }}>
                              <Txt size={13} color={t.muted}>
                                إزالة اللون
                              </Txt>
                            </Press>
                          ) : null}
                        </View>

                        <TextInput
                          value={draftNote}
                          onChangeText={setDraftNote}
                          placeholder="اكتب فائدة تفسيرية أو تدبراً أو تنبيهاً خاصاً بهذه الآية..."
                          placeholderTextColor={t.muted}
                          multiline
                          style={{
                            minHeight: 74,
                            backgroundColor: t.bg,
                            borderWidth: 1,
                            borderColor: t.line,
                            borderRadius: r(14),
                            padding: 10,
                            fontFamily: font('ui'),
                            fontSize: 15,
                            color: t.ink,
                            textAlign: 'right',
                            textAlignVertical: 'top',
                          }}
                        />

                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Button
                            size="sm"
                            onPress={() => {
                              setAyahNote(n, sel, {
                                color: userNote?.color ?? 'tafsir',
                                text: draftNote,
                              });
                              if (draftKey) {
                                setDraftNotesByKey((prev) => {
                                  const next = { ...prev };
                                  delete next[draftKey];
                                  return next;
                                });
                              }
                              flash('حُفظت ملاحظتك على الآية ✓');
                            }}
                            style={{ flex: 1 }}>
                            حفظ الملاحظة
                          </Button>
                          {(userNote?.color || userNote?.text) ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onPress={() => {
                                if (draftKey) {
                                  setDraftNotesByKey((prev) => {
                                    const next = { ...prev };
                                    delete next[draftKey];
                                    return next;
                                  });
                                }
                                setAyahNote(n, sel, null);
                                flash('حُذفت الملاحظة الخاصة بالآية');
                              }}>
                              حذف
                            </Button>
                          ) : null}
                        </View>

                        <Press
                          onPress={() => {
                            setSel(null);
                            router.navigate('/quran/notes' as Href);
                          }}
                          label="عرض فهرس جميع ملاحظات المصحف"
                          style={{ paddingTop: 4, alignSelf: 'flex-start' }}>
                          <Txt size={13} weight={700} color={t.primary}>
                            فهرس كل ملاحظاتي وبصائر المصحف ←
                          </Txt>
                        </Press>
                      </View>
                    </>
                  );
                })()}
              </View>
            ) : tab === 'tafsir' ? (
              <AyahTafsirContent
                surah={n}
                ayah={sel}
                surahName={s.name}
                defaultTafsir={defaultTafsir}
                onSelectTafsir={(name) => setSetting('tafsir', name as any)}
                publishedTafsir={tafsir}
                t={t}
                r={r}
              />
            ) : tab === 'listen' ? (
              <View style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 }}>
                  <Press onPress={() => (nowAyah ? jump(1) : setSel(Math.min(s.ayas, sel + 1)))} label="الآية التالية" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon d={ICON.prevTrack} size={26} color={t.muted} sw={1.8} directional />
                  </Press>
                  <Press
                    onPress={() => (nowAyah === sel ? toggle() : playFrom(sel))}
                    label={playing && nowAyah === sel ? 'إيقاف مؤقت' : `تشغيل الآية ${sel}`}
                    style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.btn, alignItems: 'center', justifyContent: 'center' }}>
                    <PlayGlyph playing={playing && nowAyah === sel} size={15} color={t.btnText} />
                  </Press>
                  <Press onPress={() => (nowAyah ? jump(-1) : setSel(Math.max(1, sel - 1)))} label="الآية السابقة" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon d={ICON.nextTrack} size={26} color={t.muted} sw={1.8} directional />
                  </Press>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt size={15} color={t.muted} style={{ width: 54 }}>
                    التكرار
                  </Txt>
                  <View style={{ flex: 1 }}>
                    <ChoiceChips options={[1, 3, 5].map((x) => ({ value: x, label: `×${x}` }))} value={repeat} onChange={setRepeat} radius={r(10)} height={38} borderWidth={1} flex />
                  </View>
                </View>
                {downloads.some((d) => d.id === juzDownloadId(reciter, currentJuz)) && (
                  <Press
                    onPress={() => {
                      const targetStart = sel ?? 1;
                      setSel(null);
                      playFrom(targetStart, currentJuz);
                    }}
                    label={`تشغيل ${juzName(currentJuz)} كاملاً`}
                    style={{
                      backgroundColor: t.goldSoft,
                      borderWidth: 1,
                      borderColor: gc,
                      borderRadius: r(14),
                      paddingVertical: 8,
                      paddingHorizontal: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}>
                    <PlayGlyph size={11} color={t.goldInk} />
                    <Txt size={13} weight={700} color={t.goldInk}>
                      تشغيل {juzName(currentJuz)} كاملاً متصلاً
                    </Txt>
                  </Press>
                )}
                <Press
                  onPress={() => {
                    pendingPlayAyahRef.current = sel;
                    setSel(null);
                    setReciterOpen(true);
                  }}
                  label="تغيير القارئ"
                  style={{ minHeight: 32 }}>
                  <Txt size={15} color={t.muted}>
                    القارئ: {reciterName(reciter)}
                    {isAyahDownloadedForReciter(reciter, sel) ? ' (منزّل ✓)' : ''} ·{' '}
                    <Txt size={15} color={t.primary} weight={600}>
                      تغيير القارئ
                    </Txt>
                  </Txt>
                </Press>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <Txt size={17} lh={1.9} color={t.body}>
                  أحكام التجويد في هذه الآية تظهر هنا بألوان توضيحية مع اسم الحكم وشرحه المختصر، بعد المراجعة العلمية.
                </Txt>
                <Button
                  onPress={() => {
                    setSel(null);
                    router.navigate('/quran/tajweed');
                  }}
                  style={{ backgroundColor: t.goldSoft, minHeight: 46 }}
                  radius={r(14)}>
                  <Txt size={15} weight={700} color={t.goldInk}>
                    افتح دروس التجويد
                  </Txt>
                </Button>
              </View>
            )}
          </>
        )}
      </BottomSheet>

      <BottomSheet
        visible={reciterOpen}
        onClose={() => {
          pendingPlayAyahRef.current = null;
          setReciterOpen(false);
        }}
        maxHeight={0.76}
        label="اختيار القارئ"
        scrim="rgba(10,24,21,0.45)">
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt font="display" size={24} weight={700} accessibilityRole="header">
              اختر القارئ
            </Txt>
            <Txt size={13} color={surahDlCovs.length > 0 ? t.goldInk : t.muted} weight={surahDlCovs.length > 0 ? 700 : 400}>
              {surahDlCovs.length > 0 ? `${surahDlCovs.length} منزّل للسورة` : 'تلاوات متصلة لكل السور'}
            </Txt>
          </View>
          {!online && (
            <View style={{ backgroundColor: t.goldSoft, borderRadius: r(14), paddingVertical: 8, paddingHorizontal: 12 }}>
              <Txt size={13} weight={700} color={t.goldInk}>
                {surahDlCovs.length > 0
                  ? 'لا يوجد اتصال — اختر أحد القراء المنزّلين بالأسفل للتشغيل بدون نت.'
                  : 'لا يوجد اتصال بالإنترنت، ولا يوجد تنزيل محلي لهذه السورة بعد.'}
              </Txt>
            </View>
          )}
          <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
            {[...RECITERS]
              .sort((a, b) => {
                const aDl = covByReciter.has(a.id) ? 0 : 1;
                const bDl = covByReciter.has(b.id) ? 0 : 1;
                return aDl - bDl;
              })
              .map((rec) => {
                const active = rec.id === reciter;
                const cov = covByReciter.get(rec.id);
                const covText = cov
                  ? cov.complete
                    ? cov.juzList.length
                      ? `✓ منزّل بدون نت (${cov.juzList.map(juzName).join('، ')})`
                      : '✓ منزّل بدون نت (السورة كاملة)'
                    : `✓ منزّل بدون نت · الآيات ${formatAyahRanges(cov.ranges)} (${cov.juzList.map(juzName).join('، ')})`
                  : !online
                    ? 'غير منزّل — يحتاج اتصالاً'
                    : null;
                return (
                  <Press
                    key={rec.id}
                    onPress={() => selectReciter(rec.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    label={rec.name}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderRadius: r(14),
                      backgroundColor: active ? t.soft : cov ? t.card : t.card,
                      borderWidth: active || cov ? 1.5 : 1,
                      borderColor: active ? t.primary : cov ? gc : t.line,
                      opacity: !online && !cov ? 0.6 : 1,
                    }}>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon d={ICON.speaker} size={18} color={active ? t.primary : cov ? t.goldInk : t.muted} sw={2} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Txt size={15} weight={active || cov ? 700 : 500} color={active ? t.primary : t.ink}>
                          {rec.name}
                        </Txt>
                        {covText && (
                          <Txt size={13} weight={cov ? 700 : 400} color={cov ? t.goldInk : t.muted}>
                            {covText}
                          </Txt>
                        )}
                      </View>
                    </View>
                    {active && (
                      <Txt size={15} weight={700} color={t.primary}>
                        ✓
                      </Txt>
                    )}
                  </Press>
                );
              })}
          </ScrollView>
        </View>
      </BottomSheet>

      <QuranDownloadSheet
        visible={dlSheetTarget !== null}
        target={dlSheetTarget}
        altTarget={dlSheetTarget?.kind === 'surah' ? { kind: 'juz', juz: currentJuz } : { kind: 'surah', surah: n }}
        onChangeTarget={setDlSheetTarget}
        onUseReciter={(recId) => {
          setSetting('reciter', recId);
          const targetJuz = dlSheetTarget?.kind === 'juz' ? dlSheetTarget.juz : undefined;
          const startA = sel ?? currentAyah ?? 1;
          playWithReciter(recId, startA, targetJuz);
        }}
        onClose={() => setDlSheetTarget(null)}
      />
    </Column>
  );
}
