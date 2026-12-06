/** القرآن الكريم — `s.quran`: continue card, tajweed, tabs السور / العلامات / الحفظ, 114 surahs. */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, TextInput, View } from 'react-native';

import { PlayGlyph } from '@/components/core/PlayGlyph';
import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { Diamond, DiamondBullet, EmptyState, Segmented, Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { Hero } from '@/components/layout/Hero';
import { Column, useTopPad } from '@/components/layout/Screen';
import { getJuzList, loadText, QURAN_PAGES, reciterName, surah, SURAHS, toArabicDigits, type JuzEntry, type SurahMeta } from '@/data/quran';
import { ICON } from '@/data/structural';
import { HIFZ_LABELS, useHifzColors } from '@/features/quran/hifz';
import { dayTotals } from '@/features/quran/log';
import { QuranDownloadSheet, type QuranDownloadTarget } from '@/features/quran/QuranDownloadSheet';
import { normalizeArabicQuran, parseQuickJump, QURAN_QUICK_PICKS, searchQuranAyahs, toLatinDigits } from '@/features/quran/search';
import { playbackSpeedFromLabel, playQueue, setRate, useAudio } from '@/services/audio';
import {
  buildJuzTracks,
  downloadedRecitersForJuz,
  downloadedRecitersForSurah,
  downloadsSupported,
  formatAyahRanges,
  formatDownloadedReciters,
} from '@/services/downloads';
import { useApp, type FolderName } from '@/state/app-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';
import { dayKey } from '@/utils/date';

type Tab = 'surah' | 'juz' | 'marks' | 'hifz';
const JUZ_LIST = getJuzList();

export default function Quran() {
  const { t, gc, pc, r, cs, font } = useTheme();
  const { isWebWide, isWebDesktop, colW } = useLayout();
  const numCols = isWebDesktop ? 3 : isWebWide ? 2 : 1;
  const router = useRouter();
  const top = useTopPad();
  const [tab, setTab] = useState<Tab>('surah');
  const [folder, setFolder] = useState<'الكل' | FolderName | 'الآيات'>('الكل');
  const [q, setQ] = useState('');
  const [pageJump, setPageJump] = useState('');
  const [allQuranText, setAllQuranText] = useState<string[] | null>(null);
  const fold = useApp((s) => s.fold);
  const cycleFold = useApp((s) => s.cycleFold);
  const lastRead = useApp((s) => s.lastRead);
  const quranBookmark = useApp((s) => s.quranBookmark);
  const starAyahs = useApp((s) => s.starAyahs);
  const hifz = useApp((s) => s.hifz);
  const downloads = useApp((s) => s.downloads);
  const activeReciter = useApp((s) => s.setting('reciter'));
  const setting = useApp((s) => s.setting);
  const setSetting = useApp((s) => s.setSetting);
  const [dlTarget, setDlTarget] = useState<QuranDownloadTarget | null>(null);

  const playJuzWithReciter = (juzNum: number, recId: string) => {
    const jEntry = JUZ_LIST.find((j) => j.juz === juzNum);
    setSetting('reciter', recId);
    setRate(playbackSpeedFromLabel(setting('speed')));
    playQueue(buildJuzTracks(recId, juzNum, setting('quality')), 0, {
      autoNext: setting('autoNext'),
      repeat: 1,
    });
    if (jEntry) {
      router.push({
        pathname: '/reader/[surah]',
        params: { surah: String(jEntry.surah), ayah: String(jEntry.ayah), juz: String(juzNum) },
      });
    }
  };
  const hifzColors = useHifzColors();
  const todayAyahs = useApp((s) => dayTotals(s.quranLog, dayKey()).ayahs);
  const playingTrack = useAudio((s) => s.queue[s.index]);
  const isPlayingAudio = useAudio((s) => s.playing);
  const liveAudioPos = useMemo(() => {
    if (!playingTrack?.id?.startsWith('ayah:')) return null;
    const parts = playingTrack.id.split(':');
    const sNum = Number(parts[1]) || 0;
    const aNum = Number(parts[2]) || 0;
    if (sNum < 1 || sNum > 114 || aNum < 1) return null;
    return { surah: sNum, ayah: aNum, artist: playingTrack.artist };
  }, [playingTrack]);

  const activePos = quranBookmark ?? lastRead ?? { surah: 1, ayah: 1 };
  const hasBookmark = !!quranBookmark;
  const ls = surah(activePos.surah);

  const trimmedQ = q.trim();
  const normQ = useMemo(() => normalizeArabicQuran(trimmedQ), [trimmedQ]);
  const quickJump = useMemo(() => parseQuickJump(trimmedQ), [trimmedQ]);
  const needsFullText = normQ.length >= 2 && !quickJump;

  useEffect(() => {
    if (!needsFullText || allQuranText) return;
    let alive = true;
    loadText()
      .then((arr) => {
        if (alive) setAllQuranText(arr);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [needsFullText, allQuranText]);

  const ayahHits = useMemo(() => {
    if (!needsFullText || !allQuranText) return [];
    return searchQuranAyahs(allQuranText, trimmedQ, { limit: 30 });
  }, [needsFullText, allQuranText, trimmedQ]);

  const starredAyahKeys = Object.keys(starAyahs);
  const filteredSurahs = useMemo(() => {
    if (!trimmedQ) return SURAHS;
    return SURAHS.filter((s) => normalizeArabicQuran(s.name).includes(normQ) || String(s.n) === trimmedQ);
  }, [trimmedQ, normQ]);

  const data: (SurahMeta | JuzEntry)[] =
    tab === 'surah'
      ? filteredSurahs
      : tab === 'juz'
        ? JUZ_LIST
        : tab === 'marks'
          ? SURAHS.filter((s) => fold[s.n] && (folder === 'الكل' || fold[s.n] === folder))
          : SURAHS;

  const header = (
    <View style={{ gap: 14, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt font="display" size={32} weight={700} accessibilityRole="header">
          القرآن الكريم
        </Txt>
        <Txt size={14} color={t.muted}>
          114 سورة · متاح للجميع
        </Txt>
      </View>

      {/* شريط البحث في السور والآيات والأجزاء والصفحات */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: cs.backgroundColor,
          borderColor: cs.borderColor,
          borderWidth: cs.borderWidth,
          boxShadow: cs.boxShadow,
          borderRadius: r(16),
          paddingHorizontal: 14,
          height: 48,
        }}>
        <Icon d={ICON.search} size={17} color={t.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="ابحث عن آية أو سورة، أو اكتب 2:255 / ص 50 / جزء 30"
          placeholderTextColor={t.muted}
          accessibilityLabel="ابحث في القرآن الكريم"
          style={{ flex: 1, fontFamily: font('ui'), fontSize: 15, color: t.ink, height: 44, textAlign: 'right' }}
        />
        {!!q && (
          <Press onPress={() => setQ('')} label="مسح البحث" style={{ padding: 4 }}>
            <Icon d={ICON.close} size={16} color={t.muted} />
          </Press>
        )}
      </View>

      {/* مختصرات قرآنية سريعة عند عدم البحث */}
      {!trimmedQ && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {QURAN_QUICK_PICKS.map((pk) => (
            <Press
              key={`${pk.surah}:${pk.ayah}`}
              onPress={() =>
                router.push({ pathname: '/reader/[surah]', params: { surah: String(pk.surah), ayah: String(pk.ayah) } })
              }
              label={pk.label}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 99,
                backgroundColor: t.soft,
                borderWidth: 1,
                borderColor: t.line,
              }}>
              <Txt size={12} weight={600} color={t.primary}>
                {pk.label}
              </Txt>
            </Press>
          ))}
        </View>
      )}

      {/* بطاقة القفز السريع (سورة:آية / صفحة / جزء) */}
      {quickJump && (
        <Card
          variant="app"
          pad={14}
          onPress={() =>
            router.push({
              pathname: '/reader/[surah]',
              params: { surah: String(quickJump.surah), ayah: String(quickJump.ayah) },
            })
          }
          label={quickJump.label}
          style={{ backgroundColor: t.goldSoft, borderWidth: 1.5, borderColor: gc, borderRadius: r(16), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={12} weight={700} color={t.goldInk}>
              انتقال مباشر
            </Txt>
            <Txt font="display" size={19} weight={700} color={t.ink}>
              {quickJump.label}
            </Txt>
          </View>
          <Icon d={ICON.forward} size={18} color={t.goldInk} sw={2.2} directional />
        </Card>
      )}

      {/* نتائج البحث في الآيات */}
      {needsFullText && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt size={14} weight={700} color={pc}>
              نتائج الآيات ({ayahHits.length}{ayahHits.length >= 30 ? '+' : ''})
            </Txt>
            {!allQuranText && <ActivityIndicator size="small" color={pc} />}
          </View>
          {ayahHits.map((hit) => (
            <Card
              key={`${hit.surah}:${hit.ayah}`}
              variant="app"
              radius={16}
              pad={12}
              onPress={() =>
                router.push({
                  pathname: '/reader/[surah]',
                  params: { surah: String(hit.surah), ayah: String(hit.ayah) },
                })
              }
              label={`سورة ${hit.surahName} آية ${hit.ayah}`}
              style={{ gap: 6, borderWidth: 1, borderColor: t.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt size={13} weight={700} color={pc}>
                  سورة {hit.surahName} · الآية {toArabicDigits(hit.ayah)}
                </Txt>
                <Txt size={11} color={t.muted} weight={600}>
                  ص {toArabicDigits(hit.page)}
                </Txt>
              </View>
              <Txt font="quran" size={20} lh={1.9} color={t.ink} numberOfLines={3}>
                {hit.text}
              </Txt>
            </Card>
          ))}
          {allQuranText && ayahHits.length === 0 && filteredSurahs.length === 0 && (
            <EmptyState>لم يُعثر على آية أو سورة مطابقة لـ «{trimmedQ}».</EmptyState>
          )}
        </View>
      )}
      {liveAudioPos && (
        <Card
          variant="app"
          radius={18}
          pad={14}
          onPress={() =>
            router.push({
              pathname: '/reader/[surah]',
              params: { surah: String(liveAudioPos.surah), ayah: String(liveAudioPos.ayah) },
            })
          }
          label="الانتقال إلى الآية التي تتلى الآن"
          style={{
            backgroundColor: t.goldSoft,
            borderWidth: 1.5,
            borderColor: gc,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <Icon d={ICON.headphones} size={20} color={t.goldInk} sw={2} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt size={12} weight={700} color={t.goldInk}>
                {isPlayingAudio ? 'تلاوة جارية الآن' : 'تلاوة متوقفة مؤقتًا'}
              </Txt>
              <Txt font="display" size={18} weight={700} color={t.ink} numberOfLines={1}>
                سورة {surah(liveAudioPos.surah).name} · الآية {toArabicDigits(liveAudioPos.ayah)}
              </Txt>
            </View>
          </View>
          <Txt size={13} weight={700} color={t.primary}>
            لموضع التلاوة ⤢
          </Txt>
        </Card>
      )}
      <Hero radius={26} pad={20} gap={14} diamond={{ size: 150, left: -46, top: -46, color: 'rgba(196,166,106,.5)' }} secondDiamond={{ size: 96, left: -20, top: -20, color: 'rgba(196,166,106,.35)' }}>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {hasBookmark && <Icon d={ICON.bookmark} size={16} color={gc} sw={2} />}
            <Txt size={14} weight={700} color={gc}>
              {hasBookmark ? 'علامتك المرجعية (فاصل القراءة)' : 'تابع القراءة'}
            </Txt>
          </View>
          <Txt font="display" size={35} weight={700} lh={1.4} color="#FFFFFF">
            سورة {ls.name}
          </Txt>
          <Txt size={14} color="#CFE0DA">
            الآية {activePos.ayah} من {ls.ayas} · {ls.type}
            {quranBookmark?.page ? ` · صفحة ${toArabicDigits(quranBookmark.page)}` : ''}
          </Txt>
        </View>
        <ProgressBar value={(activePos.ayah / ls.ayas) * 100} light height={5} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Press
            onPress={() => router.push({ pathname: '/reader/[surah]', params: { surah: String(activePos.surah), ayah: String(activePos.ayah) } })}
            label={hasBookmark ? 'متابعة من فاصل القراءة' : 'استئناف القراءة'}
            style={{ height: 46, borderRadius: r(14), backgroundColor: '#FAF8F2', paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {hasBookmark ? <Icon d={ICON.bookmark} size={16} color={pc} sw={2} /> : <PlayGlyph size={12} color={pc} />}
            <Txt size={16} weight={700} color={pc}>
              {hasBookmark ? 'متابعة من الفاصل 🔖' : 'استئناف'}
            </Txt>
          </Press>
          <Txt size={14} color="#CFE0DA" style={{ flexShrink: 1 }}>
            القارئ: {reciterName(activeReciter)}
          </Txt>
        </View>
      </Hero>
      <Press
        onPress={() => router.navigate('/quran/khatmah')}
        label="ختمة القرآن الكريم"
        style={{ backgroundColor: t.goldSoft, borderRadius: r(18), paddingHorizontal: 16, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <DiamondBullet color={gc} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt size={17} weight={700} color={t.goldInk}>
            ختمة القرآن الكريم
          </Txt>
          <Txt size={14} color={t.goldInk} style={{ opacity: 0.85 }}>
            خطط الختم ومتابعة الورد ودعاء ختم القرآن
          </Txt>
        </View>
        <Icon d={ICON.forward} size={18} color={t.goldInk} sw={2.2} directional />
      </Press>
      <Press
        onPress={() => router.navigate('/quran/tajweed')}
        label="تعلّم التجويد"
        style={{ backgroundColor: t.goldSoft, borderRadius: r(18), paddingHorizontal: 16, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <DiamondBullet color={gc} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt size={17} weight={700} color={t.goldInk}>
            تعلّم التجويد
          </Txt>
          <Txt size={14} color={t.goldInk} style={{ opacity: 0.85 }}>
            دروس قصيرة بالاستماع والتطبيق
          </Txt>
        </View>
        <Icon d={ICON.forward} size={18} color={t.goldInk} sw={2.2} directional />
      </Press>
      <Press
        onPress={() => router.navigate('/quran/vocab')}
        label="مفردات وغريب القرآن"
        style={{ backgroundColor: t.goldSoft, borderRadius: r(18), paddingHorizontal: 16, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <DiamondBullet color={gc} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt size={17} weight={700} color={t.goldInk}>
            مفردات وغريب القرآن
          </Txt>
          <Txt size={14} color={t.goldInk} style={{ opacity: 0.85 }}>
            بيان الكلمات المركزية بالآيات والتفاسير وأقوال السلف
          </Txt>
        </View>
        <Icon d={ICON.forward} size={18} color={t.goldInk} sw={2.2} directional />
      </Press>
      <Press
        onPress={() => router.navigate('/quran/log')}
        label="سجل القراءة"
        style={{ backgroundColor: t.soft, borderRadius: r(18), paddingHorizontal: 16, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <DiamondBullet color={pc} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt size={17} weight={700} color={t.primary}>
            سجل القراءة
          </Txt>
          <Txt size={14} color={t.muted}>
            {todayAyahs > 0 ? `قرأت اليوم ${todayAyahs} آية` : 'ما قرأته واستمعت إليه كل يوم'}
          </Txt>
        </View>
        <Icon d={ICON.forward} size={18} color={t.primary} sw={2.2} directional />
      </Press>
      {downloadsSupported && (
        <Press
          onPress={() => setDlTarget({ kind: 'surah', surah: activePos.surah })}
          label="تنزيل تلاوات القرآن الكريم بدون إنترنت"
          style={{
            backgroundColor: t.card,
            borderWidth: 1,
            borderColor: gc,
            borderRadius: r(16),
            paddingVertical: 11,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              backgroundColor: t.goldSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon d={ICON.download} size={18} color={t.goldInk} sw={2} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt size={14} weight={700} color={t.ink}>
              تنزيل السور والأجزاء للاستماع بدون إنترنت
            </Txt>
            <Txt size={12} color={t.muted}>
              {(() => {
                const dlCount = downloads.filter((d) => d.id.startsWith('q:') || d.id.startsWith('j:')).length;
                return dlCount > 0
                  ? `${dlCount} ${dlCount === 1 ? 'ملف منزّل' : 'ملفات منزّلة'} · اضغط «تنزيل» بجانب أي سورة أو جزء`
                  : `القارئ الحالي: ${reciterName(activeReciter)} · جودة عالية 128kbps`;
              })()}
            </Txt>
          </View>
          <Txt size={12.5} weight={700} color={t.goldInk}>
            سورة {ls.name} ⤢
          </Txt>
        </Press>
      )}
      <Segmented
        options={[
          { value: 'surah', label: 'السور' },
          { value: 'juz', label: 'الأجزاء' },
          { value: 'marks', label: 'المحفوظات ★' },
          { value: 'hifz', label: 'الحفظ' },
        ]}
        value={tab}
        onChange={setTab}
        label="عرض القرآن"
      />
      {tab === 'juz' && (
        <Card variant="app" pad={12} style={{ gap: 8, borderRadius: r(18) }}>
          <Txt size={14} weight={700} color={t.ink}>
            الانتقال المباشر لصفحة في المصحف (١ – ٦٠٤)
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              value={pageJump}
              onChangeText={setPageJump}
              keyboardType="number-pad"
              placeholder="اكتب رقم الصفحة، مثلاً ٤٤٠..."
              placeholderTextColor={t.muted}
              style={{
                flex: 1,
                backgroundColor: t.bg,
                borderWidth: 1,
                borderColor: t.line,
                borderRadius: r(12),
                paddingHorizontal: 12,
                height: 40,
                fontFamily: font('ui'),
                fontSize: 14,
                color: t.ink,
                textAlign: 'right',
              }}
            />
            <Press
              onPress={() => {
                const pNum = Number(toLatinDigits(pageJump.trim()));
                if (Number.isInteger(pNum) && pNum >= 1 && pNum <= QURAN_PAGES.length) {
                  const target = QURAN_PAGES[pNum - 1];
                  setPageJump('');
                  router.push({ pathname: '/reader/[surah]', params: { surah: String(target.s), ayah: String(target.a) } });
                }
              }}
              label="فتح الصفحة"
              style={{ height: 40, paddingHorizontal: 16, borderRadius: r(12), backgroundColor: pc, justifyContent: 'center' }}>
              <Txt size={14} weight={700} color="#FFFFFF">
                افتح
              </Txt>
            </Press>
          </View>
        </Card>
      )}
      {tab === 'hifz' && (
        <Hero radius={20} pad={16} gap={4} diamond={null} lattice={false} onPress={() => router.push({ pathname: '/coach/[surah]', params: { surah: String(activePos.surah) } })} label="مدرب الحفظ · ابدأ جلسة حفظ">
          <Txt size={14} weight={600} color={gc}>
            مدرب الحفظ
          </Txt>
          <Txt font="display" size={24} weight={700} color="#FFFFFF">
            ابدأ جلسة حفظ
          </Txt>
          <Txt size={14} color="#CFE0DA">
            إخفاء الآيات، تكرار، ثم تقييم ذاتي · سورة {ls.name}
          </Txt>
        </Hero>
      )}
      {tab === 'marks' && (
        <View style={{ gap: 10 }}>
          {/* فاصل القراءة (العلامة المرجعية) */}
          <Card
            variant="app"
            pad={14}
            onPress={() =>
              router.push({
                pathname: '/reader/[surah]',
                params: {
                  surah: String(activePos.surah),
                  ayah: String(activePos.ayah),
                },
              })
            }
            label="متابعة القراءة من العلامة المرجعية"
            style={{
              backgroundColor: hasBookmark ? t.goldSoft : t.soft,
              borderWidth: 1.5,
              borderColor: hasBookmark ? gc : t.line,
              borderRadius: r(18),
              gap: 6,
            }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon d={ICON.bookmark} size={18} color={hasBookmark ? (pc === t.primary ? t.goldInk : '#4A3610') : t.primary} filled={hasBookmark} sw={2.2} />
                <Txt size={14} weight={700} color={hasBookmark ? t.goldInk : t.primary}>
                  {hasBookmark ? 'فاصل القراءة الحالي (العلامة المرجعية)' : 'آخر موضع قراءة'}
                </Txt>
              </View>
              <View style={{ backgroundColor: '#FAF8F2', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Txt size={12} weight={700} color={pc}>
                  متابعة ⤢
                </Txt>
              </View>
            </View>
            <Txt font="display" size={22} weight={700} color={hasBookmark ? t.goldInk : t.ink}>
              سورة {surah(activePos.surah).name} · الآية {toArabicDigits(activePos.ayah)}
            </Txt>
            <Txt size={13} color={t.muted}>
              {quranBookmark?.page
                ? `مصحف المدينة · صفحة ${toArabicDigits(quranBookmark.page)} — اضغط للمتابعة الفورية`
                : 'اضغط لمتابعة القراءة من موضع وقوفك مباشرة'}
            </Txt>
          </Card>

          {/* فلاتر المحفوظات */}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(['الكل', 'للحفظ', 'للمراجعة', 'الآيات'] as const).map((c) => (
              <Chip key={c} label={c} outline active={folder === c} onPress={() => setFolder(c)} height={36} />
            ))}
          </View>

          {/* قائمة الآيات المميزة بنجمة إذا اختار الآيات أو الكل وكان هناك آيات مميزة */}
          {(folder === 'الآيات' || folder === 'الكل') && starredAyahKeys.length > 0 && (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Txt size={15} weight={700} color={t.ink}>
                الآيات المحفوظة بنجمة ★ ({starredAyahKeys.length})
              </Txt>
              {starredAyahKeys.map((key) => {
                const item = starAyahs[key];
                if (!item) return null;
                const sMeta = surah(item.surah);
                return (
                  <Card
                    key={key}
                    variant="app"
                    radius={16}
                    pad={12}
                    onPress={() =>
                      router.push({
                        pathname: '/reader/[surah]',
                        params: { surah: String(item.surah), ayah: String(item.ayah) },
                      })
                    }
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                      <Txt size={16} color={gc}>
                        ★
                      </Txt>
                      <Txt font="display" size={17} weight={700} color={t.ink}>
                        سورة {sMeta.name} · الآية {toArabicDigits(item.ayah)}
                      </Txt>
                    </View>
                    <Txt size={13} weight={600} color={t.primary}>
                      قراءة وتفسير ⤢
                    </Txt>
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      )}
      {tab === 'marks' && !data.length && starredAyahKeys.length === 0 && (
        <EmptyState>لا توجد سور أو آيات في المحفوظات. اضغط ★ بجانب أي سورة أو آية لحفظها هنا.</EmptyState>
      )}
      {tab === 'hifz' && (
        <Txt size={14} color={t.muted}>
          اختر سورة لتبدأ جلسة حفظها، أو غيّر حالتها من «المحفوظات» في حسابي.
        </Txt>
      )}
    </View>
  );

  return (
    <Column fullWidth={isWebWide}>
      <FlatList
        key={`quran-cols-${numCols}`}
        numColumns={numCols}
        columnWrapperStyle={numCols > 1 ? { gap: 12 } : undefined}
        style={{ flex: 1, width: '100%' }}
        data={data}
        keyExtractor={(item) => ('juz' in item ? `juz-${item.juz}` : `surah-${item.n}`)}
        ListHeaderComponent={header}
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: isWebWide ? 32 : 20,
          paddingBottom: isWebWide ? 40 : 20,
          width: '100%',
          maxWidth: isWebWide ? colW : undefined,
          alignSelf: 'center',
        }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={({ item }) => {
          const cellStyle = numCols > 1 ? { flex: 1, maxWidth: numCols === 3 ? ('33%' as const) : ('49.5%' as const) } : undefined;
          if ('juz' in item) {
            const juzReciters = downloadedRecitersForJuz(downloads, item.juz);
            const juzDl = juzReciters.length > 0;
            const juzActiveDl = juzReciters.includes(activeReciter);
            const juzReciterLabel = formatDownloadedReciters(juzReciters);
            return (
              <View style={cellStyle}>
              <Card
                variant="app"
                flat
                radius={18}
                pad={0}
                style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Press
                  onPress={() => router.push({ pathname: '/reader/[surah]', params: { surah: String(item.surah), ayah: String(item.ayah), juz: String(item.juz) } })}
                  label={`${item.name} · صفحة ${item.page}`}
                  style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Diamond n={item.juz} color={gc} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt font="display" size={21} weight={700} lh={1.3}>
                      {item.name}
                    </Txt>
                    <Txt size={13} color={t.muted}>
                      يبدأ من سورة {item.surahName} (الآية {toArabicDigits(item.ayah)}) · ص {toArabicDigits(item.page)}
                    </Txt>
                    {juzDl && (
                      <Txt size={12} weight={700} color={juzActiveDl ? t.goldInk : t.primary}>
                        ✓ منزّل بصوت: {juzReciterLabel}
                      </Txt>
                    )}
                  </View>
                </Press>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {juzDl && (
                    <Press
                      onPress={() => {
                        if (juzReciters.length === 1) playJuzWithReciter(item.juz, juzReciters[0]);
                        else setDlTarget({ kind: 'juz', juz: item.juz });
                      }}
                      label={`تشغيل ${item.name} بدون نت`}
                      style={{
                        height: 34,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        backgroundColor: pc,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                      <PlayGlyph size={11} color="#FFFFFF" />
                      <Txt size={12} weight={700} color="#FFFFFF">
                        تشغيل
                      </Txt>
                    </Press>
                  )}
                  {downloadsSupported && (
                    <Press
                      onPress={() => setDlTarget({ kind: 'juz', juz: item.juz })}
                      label={`تنزيل ${item.name} باختيار الشيخ`}
                      style={{
                        height: 34,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: juzActiveDl ? gc : juzDl ? t.primary : t.line,
                        backgroundColor: juzActiveDl ? t.goldSoft : t.soft,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                      {juzDl ? (
                        <Txt size={12} weight={700} color={juzActiveDl ? t.goldInk : t.primary}>
                          ✓ قراء
                        </Txt>
                      ) : (
                        <>
                          <Icon d={ICON.download} size={14} color={pc} sw={2.2} />
                          <Txt size={12} weight={700} color={pc}>
                            تنزيل
                          </Txt>
                        </>
                      )}
                    </Press>
                  )}
                </View>
              </Card>
              </View>
            );
          }
          const s = item;
          const marked = !!fold[s.n];
          const hv = hifz[s.n] ?? 0;
          const surahCovs = downloadedRecitersForSurah(downloads, s.n);
          const surahDlAny = surahCovs.length > 0;
          const activeCov = surahCovs.find((c) => c.reciterId === activeReciter);
          const surahActiveDl = Boolean(activeCov);
          const anyComplete = surahCovs.some((c) => c.complete);
          const firstCov = activeCov ?? surahCovs[0];
          const reciterLabel = formatDownloadedReciters(surahCovs.map((c) => c.reciterId));
          return (
            <View style={cellStyle}>
            <Card variant="app" flat radius={18} pad={0} style={{ paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Diamond n={s.n} color={gc} />
              <Press
                onPress={() =>
                  tab === 'hifz'
                    ? router.push({ pathname: '/coach/[surah]', params: { surah: String(s.n) } })
                    : router.push({ pathname: '/reader/[surah]', params: { surah: String(s.n) } })
                }
                label={`سورة ${s.name} · ${s.type} · ${s.ayas} آية`}
                style={{ flex: 1, gap: 2 }}>
                <Txt font="display" size={23} weight={700} lh={1.3}>
                  سورة {s.name}
                </Txt>
                <Txt size={14} color={t.muted}>
                  {s.type} · {s.ayas} آية{fold[s.n] ? ` · ${fold[s.n]}` : ''}
                </Txt>
                {surahDlAny && (
                  <Txt size={12} weight={700} color={surahActiveDl ? t.goldInk : t.primary}>
                    {`✓ منزّل${!anyComplete && firstCov ? ` (${formatAyahRanges(firstCov.ranges)})` : ''} · بصوت: ${reciterLabel}`}
                  </Txt>
                )}
              </Press>
              {tab === 'hifz' ? (
                <Pill label={HIFZ_LABELS[hv]} bg={hifzColors[hv].bg} fg={hifzColors[hv].fg} size={13} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {downloadsSupported && (
                    <Press
                      onPress={() => setDlTarget({ kind: 'surah', surah: s.n })}
                      label={`تنزيل سورة ${s.name} باختيار الشيخ`}
                      style={{
                        height: 34,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: surahActiveDl ? gc : surahDlAny ? t.primary : t.line,
                        backgroundColor: surahActiveDl ? t.goldSoft : t.soft,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                      {surahDlAny ? (
                        <Txt size={12} weight={700} color={surahActiveDl ? t.goldInk : t.primary}>
                          {anyComplete ? '✓ منزّل' : '✓ جزئي'}
                        </Txt>
                      ) : (
                        <>
                          <Icon d={ICON.download} size={14} color={pc} sw={2.2} />
                          <Txt size={12} weight={700} color={pc}>
                            تنزيل
                          </Txt>
                        </>
                      )}
                    </Press>
                  )}
                  <Press
                    onPress={() => cycleFold(s.n)}
                    accessibilityRole="button"
                    label={marked ? `علامة مرجعية: ${fold[s.n]} — اضغط للتغيير` : 'إضافة علامة مرجعية'}
                    style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt size={22} color={marked ? gc : t.muted}>
                      {marked ? '★' : '☆'}
                    </Txt>
                  </Press>
                </View>
              )}
            </Card>
            </View>
          );
        }}
      />
      <QuranDownloadSheet
        visible={dlTarget !== null}
        target={dlTarget}
        onUseReciter={(recId) => {
          if (!dlTarget) return;
          if (dlTarget.kind === 'juz') {
            playJuzWithReciter(dlTarget.juz, recId);
          } else {
            router.push({
              pathname: '/reader/[surah]',
              params: { surah: String(dlTarget.surah), autoplay: '1' },
            });
          }
        }}
        onClose={() => setDlTarget(null)}
      />
    </Column>
  );
}
