/**
 * PagedBookReader — قارئ الموسوعات والكتب الكبرى المجزأة (البداية والنهاية).
 * Mobile-First, Virtualized Chunk Streaming, Instant Volume & Chapter Jump, Notes & Offline Cache.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { ReportLink } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Screen, useTopPad } from '@/components/layout/Screen';
import { ICON } from '@/data/structural';
import { BookText, MEASURE, READING_FS } from '@/features/library/readerType';
import { useScrollAnchor } from '@/hooks/useScrollAnchor';
import { deleteDownload, downloadErrorMessage, downloadsSupported } from '@/services/downloads';
import {
  downloadVolumeOffline,
  getEncyclopediaIndex,
  getVolumeChunk,
  volumeDownloadId,
  type EncyclopediaIndex,
  type VolumeChapter,
  type VolumePayload,
} from '@/services/encyclopedia';
import type { LibraryItem } from '@/state/content-store';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';
import { cleanBookTitle, consolidateChapters, formatChapterBlocks } from '@/utils/bookFormatter';

interface PosState {
  vol: number;
  chapterIndex: number;
}

export function PagedBookReader({ item }: { item: LibraryItem }) {
  const { t, r, lhBook, cs, font, dark, pc } = useTheme();
  const top = useTopPad(0);

  const bookKey = item.id || 'bidayah';
  const storageKeyPos = `baseerah_encyclopedia_pos_${bookKey}`;
  const baseUrl = useMemo(() => (item.indexUrl ? item.indexUrl.replace(/\/index\.json$/, '') : undefined), [item.indexUrl]);

  const bookFs = useApp((s) => s.bookFs);
  const rt = useApp((s) => s.rt);
  const set = useApp((s) => s.set);
  const addNote = useApp((s) => s.addNote);
  const downloads = useApp((s) => s.downloads);
  const flash = useUi((s) => s.flash);
  const [dlBusy, setDlBusy] = useState(false);
  const openReport = useUi((s) => s.openReport);
  const insets = useSafeAreaInsets();

  const sepia = rt === 'sepia' && !dark;
  const bg = sepia ? '#F1E6CF' : t.bg;
  const surface = sepia ? 'transparent' : t.card;

  // Master Index state
  const [index, setIndex] = useState<EncyclopediaIndex | null>(null);
  const [indexLoading, setIndexLoading] = useState(true);
  const [indexTry, setIndexTry] = useState(0);

  // Active Reading State
  const [activeVol, setActiveVol] = useState<number>(1);
  const [volPayload, setVolPayload] = useState<VolumePayload | null>(null);
  const [volLoading, setVolLoading] = useState<boolean>(true);
  const [volFailed, setVolFailed] = useState(false);
  const [volTry, setVolTry] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(0);

  // One-volume books are named as a book, never as «المجلد 1».
  const oneVol = index?.totalVolumes === 1;
  const volName = oneVol ? 'الكتاب' : `المجلد ${activeVol}`;
  const place = oneVol ? item.title : `${item.title} · مجلد ${activeVol}`;

  // Modals for Table of Contents
  const [volModalOpen, setVolModalOpen] = useState(false);
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [chapterQuery, setChapterQuery] = useState('');

  // Search & Highlights
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hl, setHl] = useState<Record<number, boolean>>({});

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const anchor = useScrollAnchor(scrollRef);

  useEffect(() => {
    anchor.resetBlocks();
  }, [activeVol, activeChapterIdx, anchor]);

  // 1. Restore the last position, then load the master index. A failed index must not lose the
  // position: nothing is loaded or saved until `indexLoading` ends with the position restored.
  useEffect(() => {
    let alive = true;
    (async () => {
      const [idx, savedPos] = await Promise.all([
        getEncyclopediaIndex(item.indexUrl, bookKey).catch(() => null),
        AsyncStorage.getItem(storageKeyPos).catch(() => null),
      ]);
      if (!alive) return;
      setIndex(idx);
      if (savedPos) {
        try {
          const pos = JSON.parse(savedPos) as PosState;
          if (pos.vol >= 1 && pos.vol <= (idx?.totalVolumes || 20)) {
            setActiveVol(pos.vol);
            setActiveChapterIdx(Math.max(0, pos.chapterIndex || 0));
          }
        } catch {
          // ignore parse error
        }
      }
      setIndexLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [item.indexUrl, bookKey, storageKeyPos, indexTry]);

  // 2. Load Volume Chunk whenever activeVol changes
  useEffect(() => {
    if (indexLoading) return;
    let alive = true;
    (async () => {
      await Promise.resolve();
      if (!alive) return;
      setVolLoading(true);
      setVolFailed(false);
      setHl({});
      setQ('');
      try {
        const payload = await getVolumeChunk(activeVol, baseUrl, bookKey);
        if (alive) {
          setVolPayload(payload);
          setVolLoading(false);
          // Scroll to top of new volume
          scrollRef.current?.scrollTo({ y: 0, animated: false });
        }
      } catch {
        if (alive) {
          setVolPayload(null);
          setVolLoading(false);
          setVolFailed(true);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeVol, baseUrl, bookKey, indexLoading, volTry]);

  // 3. Save position on change
  useEffect(() => {
    if (indexLoading) return;
    const pos: PosState = { vol: activeVol, chapterIndex: activeChapterIdx };
    void AsyncStorage.setItem(storageKeyPos, JSON.stringify(pos));
  }, [activeVol, activeChapterIdx, indexLoading, storageKeyPos]);

  // Consolidate fragmented sub-entries into parent topical chapters & clean titles
  const chapters = useMemo(() => {
    if (!volPayload) return [];
    return consolidateChapters(volPayload.chapters);
  }, [volPayload]);

  const deferredChapterQuery = useDeferredValue(chapterQuery);
  const filteredChapters = useMemo(() => {
    const cq = deferredChapterQuery.trim().toLowerCase();
    return chapters
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !cq || c.title.toLowerCase().includes(cq));
  }, [chapters, deferredChapterQuery]);

  const currentChapter: VolumeChapter | undefined = chapters[activeChapterIdx] ?? chapters[0];
  // The open chapter's page, once the volume on screen is the chosen one.
  const curPage = !volLoading && volPayload?.volume === activeVol ? currentChapter?.page : undefined;

  // The library's «continue reading» card shows the printed page, so it waits for the volume.
  useEffect(() => {
    if (curPage === undefined) return;
    set({ lastBook: { id: item.id, title: oneVol ? item.title : `${item.title} (م ${activeVol})`, page: curPage } });
  }, [activeVol, curPage, item.id, item.title, oneVol, set]);

  // Clean noise tokens, reflow broken ~70-char lines, and classify headings from body prose
  const dq = useDeferredValue(q);
  const parasWithHit = useMemo(() => {
    if (!currentChapter) return [];
    const query = dq.trim().toLowerCase();
    const blocks = formatChapterBlocks(currentChapter.paragraphs, { reflow: true });
    return blocks.map((b, i) => ({
      ...b,
      index: i,
      isHit: query.length > 0 && b.text.toLowerCase().includes(query),
    }));
  }, [currentChapter, dq]);

  const totalHits = useMemo(() => parasWithHit.filter((p) => p.isHit).length, [parasWithHit]);

  // Highlights management
  const selectedCount = Object.values(hl).filter(Boolean).length;
  const sendHighlightsToNotes = () => {
    if (!currentChapter || !volPayload) return;
    const sourceInfo = `${item.title} · ${item.author || ''}${oneVol ? '' : ` · المجلد ${activeVol}`} (${currentChapter.title} · ص ${currentChapter.page})`;
    parasWithHit
      .filter((p) => hl[p.index])
      .forEach((p) => {
        addNote(`«${p.text.trim()}»\n\n— المصدر: ${sourceInfo}`, { category: 'كتب' });
      });
    setHl({});
    flash('أُضيفت الفائدة إلى دفتر الفوائد مع توثيق ' + (oneVol ? 'الباب والصفحة' : 'المجلد والصفحة'));
  };

  const handleNextChapter = () => {
    if (activeChapterIdx < chapters.length - 1) {
      setActiveChapterIdx(activeChapterIdx + 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else if (activeVol < (index?.totalVolumes ?? 20)) {
      setActiveVol(activeVol + 1);
      setActiveChapterIdx(0);
    }
  };

  const handlePrevChapter = () => {
    if (activeChapterIdx > 0) {
      setActiveChapterIdx(activeChapterIdx - 1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else if (activeVol > 1) {
      setActiveVol(activeVol - 1);
      setActiveChapterIdx(0);
    }
  };

  const smallBtn = {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderColor: t.line,
    backgroundColor: surface,
    borderRadius: r(12),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  if (indexLoading) {
    return (
      <Screen>
        <BackLink label="المكتبة" href="/library" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <ActivityIndicator size="large" color={pc} />
          <Txt size={15} color={t.muted}>
            جارٍ تهيئة فهرس {item.title}...
          </Txt>
        </View>
      </Screen>
    );
  }

  const volTitle = oneVol ? [item.source, index.edition].filter(Boolean).join(' · ') : (index?.volumes[activeVol - 1]?.title ?? `المجلد ${activeVol}`);
  const totalChaptersInVol = chapters.length || 1;
  const volDlId = volumeDownloadId(bookKey, activeVol);
  const volDownloaded = downloads.some((d) => d.id === volDlId);

  const handleToggleVolDownload = async () => {
    if (volDownloaded) {
      deleteDownload(volDlId);
      flash(`أُزيل ${volName} من التنزيلات`);
      return;
    }
    setDlBusy(true);
    const shortName = item.title.split('(')[0].trim();
    const res = await downloadVolumeOffline(activeVol, bookKey, shortName, baseUrl, index?.volumes[activeVol - 1]?.sizeKb);
    setDlBusy(false);
    flash(res.ok ? `تم تنزيل ${volName} للقراءة بلا اتصال` : downloadErrorMessage(res.error));
  };

  return (
    <Screen
      noTopPad
      scrollRef={scrollRef}
      onScroll={anchor.handleScroll}
      onContentSizeChange={anchor.handleContentSizeChange}
      padH={20}
      gap={14}
      contentStyle={{ width: '100%', maxWidth: MEASURE + 64, alignSelf: 'center' }}
      bg={sepia ? bg : undefined}
      header={
        <View style={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: 10, gap: 10, borderBottomWidth: 1, borderColor: t.line, backgroundColor: bg }}>
          {/* Top action row */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <BackLink label="المكتبة" href="/library" />
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {/* Search toggle */}
              <Press
                onPress={() => setSearchOpen(!searchOpen)}
                label={searchOpen ? 'إغلاق البحث' : 'بحث في الباب'}
                style={{ ...smallBtn, backgroundColor: searchOpen ? t.goldSoft : surface, borderColor: searchOpen ? t.goldInk : t.line }}>
                <Icon d={ICON.search} size={18} color={searchOpen ? t.goldInk : t.ink} sw={2.2} />
              </Press>

              {/* Volume Download button */}
              {downloadsSupported && (
                <Press
                  onPress={handleToggleVolDownload}
                  disabled={dlBusy}
                  label={`${volDownloaded ? 'إزالة تنزيل' : 'تنزيل'} ${oneVol ? 'الكتاب' : 'المجلد'}`}
                  style={{ ...smallBtn, width: undefined, paddingHorizontal: 10 }}>
                  <Txt size={13} weight={600} color={t.primary}>
                    {dlBusy ? '...' : volDownloaded ? 'منزّل ✓' : 'تنزيل'}
                  </Txt>
                </Press>
              )}

              {/* Volume Switcher button */}
              {!oneVol && (
                <Press
                  onPress={() => setVolModalOpen(true)}
                  disabled={!index}
                  label="اختيار المجلد"
                  style={{ ...smallBtn, width: undefined, paddingHorizontal: 12, backgroundColor: t.soft }}>
                  <Txt size={13} weight={700} color={t.primary}>
                    {index ? `مجلد ${activeVol} من ${index.totalVolumes} ▾` : `مجلد ${activeVol}`}
                  </Txt>
                </Press>
              )}

              {/* Font controls */}
              <Press
                onPress={() => {
                  const next = Math.max(0, bookFs - 1) as 0 | 1 | 2;
                  if (next === bookFs) return;
                  anchor.captureAnchor();
                  set({ bookFs: next });
                }}
                label="تصغير الخط"
                style={smallBtn}>
                <Txt size={15} fixed>
                  أ−
                </Txt>
              </Press>

              <Press
                onPress={() => {
                  const next = Math.min(2, bookFs + 1) as 0 | 1 | 2;
                  if (next === bookFs) return;
                  anchor.captureAnchor();
                  set({ bookFs: next });
                }}
                label="تكبير الخط"
                style={smallBtn}>
                <Txt size={20} fixed>
                  أ+
                </Txt>
              </Press>

              <Press onPress={() => openReport(place)} label="إبلاغ" style={smallBtn}>
                <Icon d={ICON.flag} size={18} color={t.muted} sw={2.2} />
              </Press>
            </View>
          </View>

          {/* Title & Volume summary */}
          <View style={{ gap: 2 }}>
            <Txt font="display" size={24} weight={700} accessibilityRole="header" numberOfLines={1}>
              {item.title}
            </Txt>
            <Txt size={13} color={t.muted} numberOfLines={oneVol ? 2 : 1}>
              {volTitle}
            </Txt>
          </View>

          {/* Quick Chapter Selector Bar */}
          <Press
            onPress={() => setChapterModalOpen(true)}
            disabled={curPage === undefined}
            label={oneVol ? 'فهرس أبواب الكتاب' : 'فهرس أبواب المجلد'}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 9,
              paddingHorizontal: 12,
              borderRadius: r(10),
              backgroundColor: surface,
              borderWidth: 1,
              borderColor: t.line,
            }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Icon d={ICON.book} size={16} color={t.primary} />
              <Txt size={13} weight={600} color={t.ink} numberOfLines={1} style={{ flex: 1 }}>
                {currentChapter ? currentChapter.title : 'اختر الباب...'}
              </Txt>
            </View>
            <Txt size={13} color={t.primary} weight={700}>
              {curPage === undefined ? 'فهرس الأبواب' : `فهرس الأبواب (${activeChapterIdx + 1}/${totalChaptersInVol}) ▾`}
            </Txt>
          </Press>

          {/* In-Chapter Search Input */}
          {searchOpen && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: cs.backgroundColor,
                borderColor: cs.borderColor,
                borderWidth: cs.borderWidth,
                borderRadius: r(12),
                paddingHorizontal: 10,
                height: 40,
              }}>
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="ابحث في نص هذا الباب…"
                placeholderTextColor={t.muted}
                style={{ flex: 1, minWidth: 0, fontFamily: font('ui'), fontSize: 13, color: t.ink, paddingHorizontal: 6, textAlign: 'right' }}
                autoFocus
              />
              {!!q && (
                <Press onPress={() => setQ('')} label="مسح">
                  <Icon d={ICON.close} size={16} color={t.muted} />
                </Press>
              )}
              {!!q.trim() && (
                <View style={{ paddingHorizontal: 8, backgroundColor: totalHits > 0 ? t.goldSoft : t.soft, borderRadius: 6, marginLeft: 6 }}>
                  <Txt size={13} weight={700} color={totalHits > 0 ? t.goldInk : t.muted}>
                    {totalHits} نتيجة
                  </Txt>
                </View>
              )}
            </View>
          )}
        </View>
      }
      footer={
        <>
          {/* Highlight selection bar */}
          {selectedCount > 0 && (
            <View style={{ backgroundColor: t.goldSoft, paddingVertical: 10, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt size={15} weight={600} color={t.goldInk} style={{ flex: 1 }}>
                {selectedCount} فقرة محددة
              </Txt>
              <Press onPress={sendHighlightsToNotes} label="حفظ في الفوائد" style={{ height: 38, paddingHorizontal: 14, borderRadius: 10, backgroundColor: t.btn, justifyContent: 'center' }}>
                <Txt size={13} weight={700} color={t.btnText}>
                  إلى دفتر الفوائد
                </Txt>
              </Press>
            </View>
          )}

          {/* Bottom chapter navigation bar */}
          <View style={{ backgroundColor: sepia ? bg : t.card, borderTopWidth: 1, borderColor: t.line, paddingVertical: 10, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Button
              size="sm"
              variant="secondary"
              onPress={handlePrevChapter}
              disabled={curPage === undefined || (activeVol === 1 && activeChapterIdx === 0)}
              style={{ flex: 1 }}>
              ‹ السابق
            </Button>

            <View style={{ alignItems: 'center', minWidth: 90 }}>
              {curPage !== undefined && (
                <>
                  <Txt size={13} color={t.muted}>
                    باب {activeChapterIdx + 1} من {totalChaptersInVol}
                  </Txt>
                  <Txt size={13} weight={700} color={t.primary}>
                    ص {curPage}
                  </Txt>
                </>
              )}
            </View>

            <Button
              size="sm"
              variant="primary"
              onPress={handleNextChapter}
              disabled={curPage === undefined || (activeVol >= (index?.totalVolumes ?? 20) && activeChapterIdx === totalChaptersInVol - 1)}
              style={{ flex: 1 }}>
              التالي ›
            </Button>
          </View>
        </>
      }>

      {(!index || volFailed) && !volLoading && (
        <View style={{ backgroundColor: t.errBg, borderRadius: r(16), padding: 14, marginTop: 14, gap: 8 }}>
          <Txt size={15} color={t.errInk} lh={1.8}>
            {volFailed ? `تعذّر تحميل ${volName}.` : 'تعذّر تحميل قائمة المجلدات.'} تحقّق من الاتصال ثم أعد المحاولة.
          </Txt>
          <Button
            variant="secondary"
            onPress={() => {
              if (!index) {
                setIndexLoading(true);
                setIndexTry((n) => n + 1);
              }
              if (volFailed) setVolTry((n) => n + 1);
            }}
            style={{ alignSelf: 'flex-start', borderColor: t.errInk, minHeight: 44 }}>
            <Txt size={15} weight={600} color={t.errInk}>
              إعادة المحاولة
            </Txt>
          </Button>
        </View>
      )}

      {/* Main Content Area */}
      {volFailed ? null : volLoading ? (
        <View style={{ paddingVertical: 60, alignItems: 'center', gap: 14 }}>
          <ActivityIndicator size="large" color={pc} />
          <Txt size={15} color={t.muted}>
            جارٍ استدعاء نصوص {volName}...
          </Txt>
        </View>
      ) : (
        <View
          onLayout={(e) => anchor.onContainerLayout(e.nativeEvent.layout.y)}
          style={{ gap: 14, paddingBottom: 24 }}>
          {/* Chapter Heading Banner */}
          <View style={{ paddingTop: 20, gap: 4 }}>
            <Txt size={13} color={t.muted}>
              {oneVol ? '' : `المجلد ${activeVol} · `}صفحة {currentChapter?.page ?? 1}
            </Txt>
            <Txt font="display" size={READING_FS[bookFs] + 5} weight={700} lh={1.5}>
              {currentChapter?.title}
            </Txt>
          </View>

          {/* Formatted Headings & Reading Paragraphs */}
          {parasWithHit.map((p) => {
            if (p.kind === 'heading') {
              return (
                <View
                  key={p.key}
                  onLayout={(e) => anchor.registerBlock(p.key, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
                  style={{
                    marginTop: p.index > 0 ? 12 : 2,
                    backgroundColor: p.isHit ? t.goldSoft : 'transparent',
                  }}>
                  <Txt font="display" size={READING_FS[bookFs] + 2} weight={700} color={t.primary} lh={1.5}>
                    {p.text}
                  </Txt>
                </View>
              );
            }

            if (p.kind === 'subheading') {
              return (
                <View
                  key={p.key}
                  onLayout={(e) => anchor.registerBlock(p.key, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
                  style={{
                    marginTop: p.index > 0 ? 8 : 0,
                    backgroundColor: p.isHit ? 'rgba(196, 166, 106, 0.22)' : 'transparent',
                    borderRadius: 6,
                  }}>
                  <Txt font="display" size={READING_FS[bookFs]} weight={700} color={t.primary} lh={1.5}>
                    {p.text}
                  </Txt>
                </View>
              );
            }

            const isSelected = !!hl[p.index];
            return (
              <Press
                key={p.key}
                onLayout={(e) => anchor.registerBlock(p.key, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
                onPress={() => setHl({ ...hl, [p.index]: !isSelected })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                label={`تحديد الفقرة ${p.index + 1}`}
                style={{
                  borderRadius: 10,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  marginHorizontal: -10,
                  backgroundColor: isSelected
                    ? t.goldSoft
                    : p.isHit
                    ? 'rgba(196, 166, 106, 0.22)'
                    : 'transparent',
                  borderWidth: isSelected ? 1.5 : 0,
                  borderColor: isSelected ? t.goldInk : 'transparent',
                }}>
                <BookText text={p.text} fs={READING_FS[bookFs]} lh={lhBook} />
              </Press>
            );
          })}

          <View style={{ alignItems: 'center', paddingTop: 20 }}>
            <ReportLink where={`${place} · باب ${currentChapter?.title}`} label="أبلغ عن ملاحظة أو خطأ في هذا الباب" />
          </View>
        </View>
      )}

      {/* Modal 1: Volumes Selector */}
      <Modal visible={volModalOpen} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: t.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '82%', paddingBottom: Math.max(24, insets.bottom + 14) }}>
            <View style={{ padding: 16, borderBottomWidth: 1, borderColor: t.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ gap: 2 }}>
                <Txt size={17} weight={700}>
                  فهرس أجزاء ومجلدات {item.title} ({index?.totalVolumes || 0} مجلداً)
                </Txt>
                <Txt size={13} color={t.muted}>
                  {[item.source || index?.edition, `${index?.totalPages || item.pages || 0} صفحة`].filter(Boolean).join(' · ')}
                </Txt>
              </View>
              <Press onPress={() => setVolModalOpen(false)} label="إغلاق">
                <Icon d={ICON.close} size={20} color={t.muted} />
              </Press>
            </View>

            <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
              {index?.volumes.map((v) => {
                const isCurrent = v.volume === activeVol;
                return (
                  <Press
                    key={v.volume}
                    onPress={() => {
                      setActiveVol(v.volume);
                      setActiveChapterIdx(0);
                      setVolModalOpen(false);
                    }}
                    label={`المجلد ${v.volume}`}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1.5,
                      borderColor: isCurrent ? pc : t.line,
                      backgroundColor: isCurrent ? t.soft : t.card,
                      gap: 4,
                    }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Txt size={15} weight={700} color={isCurrent ? pc : t.ink} style={{ flex: 1 }}>
                        {cleanBookTitle(v.title) || v.title}
                      </Txt>
                      <View style={{ backgroundColor: isCurrent ? pc : t.line, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                        <Txt size={13} weight={700} color={isCurrent ? t.onPrimary : t.muted}>
                          {v.pageCount} صفحة
                        </Txt>
                      </View>
                    </View>
                    <Txt size={13} color={t.muted}>
                      عدد الأبواب: {v.chaptersCount} باباً · الحجم: {v.sizeKb} KB
                    </Txt>
                  </Press>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Chapters in current volume Selector */}
      <Modal visible={chapterModalOpen} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: t.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%', paddingBottom: Math.max(24, insets.bottom + 14) }}>
            <View style={{ padding: 16, borderBottomWidth: 1, borderColor: t.line, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ gap: 2 }}>
                  <Txt size={17} weight={700}>
                    أبواب وفصول {volName}
                  </Txt>
                  <Txt size={13} color={t.muted}>
                    إجمالي الأبواب الموضوعية: {totalChaptersInVol} باباً
                  </Txt>
                </View>
                <Press
                  onPress={() => {
                    setChapterModalOpen(false);
                    setChapterQuery('');
                  }}
                  label="إغلاق">
                  <Icon d={ICON.close} size={20} color={t.muted} />
                </Press>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: r(10), paddingHorizontal: 10, height: 38, gap: 8 }}>
                <Icon d={ICON.search} size={15} color={t.muted} />
                <TextInput
                  value={chapterQuery}
                  onChangeText={setChapterQuery}
                  placeholder={oneVol ? 'ابحث في أبواب الكتاب...' : 'ابحث في أبواب المجلد...'}
                  placeholderTextColor={t.muted}
                  style={{ flex: 1, minWidth: 0, fontFamily: font('ui'), fontSize: 13, color: t.ink, textAlign: 'right' }}
                />
                {!!chapterQuery && (
                  <Press onPress={() => setChapterQuery('')} label="مسح">
                    <Icon d={ICON.close} size={14} color={t.muted} />
                  </Press>
                )}
              </View>
            </View>

            <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
              {filteredChapters.map(({ c, idx }) => {
                const isCurrent = idx === activeChapterIdx;
                return (
                  <Press
                    key={idx}
                    onPress={() => {
                      setActiveChapterIdx(idx);
                      setChapterModalOpen(false);
                      setChapterQuery('');
                      scrollRef.current?.scrollTo({ y: 0, animated: true });
                    }}
                    label={c.title}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isCurrent ? pc : t.line,
                      backgroundColor: isCurrent ? t.soft : t.card,
                    }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: isCurrent ? pc : t.line, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt size={13} weight={700} color={isCurrent ? t.onPrimary : t.ink}>
                          {idx + 1}
                        </Txt>
                      </View>
                      <Txt size={13} weight={600} color={isCurrent ? pc : t.ink} numberOfLines={2} style={{ flex: 1 }}>
                        {c.title}
                      </Txt>
                    </View>
                    <Txt size={13} color={t.muted} weight={600}>
                      ص {c.page}
                    </Txt>
                  </Press>
                );
              })}
              {filteredChapters.length === 0 && (
                <Txt size={13} color={t.muted} align="center" style={{ paddingVertical: 20 }}>
                  لا توجد أبواب تطابق «{chapterQuery}»
                </Txt>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
