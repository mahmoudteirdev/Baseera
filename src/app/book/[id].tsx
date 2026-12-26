/** قارئ الكتاب — `s.book`: font size, in-book search, highlight → دفتر الفوائد (with source), report, download, page progress. */
import { useLocalSearchParams } from 'expo-router';
import { memo, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';

import { Icon } from '@/components/core/Icon';
import { ReportLink, Segmented, Skeleton } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { BackLink, Screen, Title, useTopPad } from '@/components/layout/Screen';
import { BOOK_CATEGORIES, ICON } from '@/data/structural';
import { BottomSheet } from '@/components/overlays/BottomSheet';
import { BookCover } from '@/features/library/BookCover';
import { withoutNote } from '@/features/library/BookGrid';
import { BookText, MEASURE, READING_FS } from '@/features/library/readerType';
import { PagedBookReader } from '@/features/encyclopedia/PagedBookReader';
import { useScrollAnchor } from '@/hooks/useScrollAnchor';
import { folderId, useLibraryItem, type LibraryItem } from '@/services/content';
import { deleteDownload, downloadErrorMessage, downloadsSupported, readOfflineBook, saveOfflineBook } from '@/services/downloads';
import { useBack } from '@/services/navTrail';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';
import { useMounted } from '@/utils/useMounted';
import { cleanBookTitle, formatChapterBlocks, type BookBlockKind } from '@/utils/bookFormatter';

export default function Book() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { item: remoteItem, loading } = useLibraryItem(id ?? '');
  const [offlineItem, setOfflineItem] = useState<LibraryItem | null>(null);

  useEffect(() => {
    if (!remoteItem && id && !id.includes('bidayah')) {
      let alive = true;
      readOfflineBook(id).then((saved) => {
        if (alive && saved) setOfflineItem(saved);
      });
      return () => {
        alive = false;
      };
    }
  }, [remoteItem, id]);

  const mounted = useMounted(); // the static HTML is one template for every book
  const item = mounted ? (remoteItem ?? offlineItem ?? undefined) : undefined;

  if (item?.paged || (mounted && id === 'al-bidayah-wan-nihayah')) {
    const pagedItem: LibraryItem = item ?? {
      id: 'al-bidayah-wan-nihayah',
      kind: 'book',
      category: 'التاريخ الإسلامي',
      title: 'البداية والنهاية',
      author: 'الحافظ عماد الدين إسماعيل بن كثير (ت 774هـ)',
      source: 'دار هجر — تحقيق د. عبد الله بن عبد المحسن التركي',
      pages: 13078,
      size_mb: 21.5,
      paged: true,
      audio_url: null,
      chapters: [],
    };
    return <PagedBookReader item={pagedItem} />;
  }

  if (!item) {
    return (
      <Screen>
        <BackLink label="المكتبة" href="/library" />
        <Title>{loading || !mounted ? 'جارٍ التحميل…' : 'الكتاب غير متاح'}</Title>
      </Screen>
    );
  }

  return <RegularBookReader key={item.id} item={item} loading={loading} />;
}

/** The edition as recorded, without its web address. */
const editionText = (src?: string | null) => (src ?? '').replace(/\s*\((?:https?:\/\/)?shamela\.ws[^)]*\)/g, '').replace(/https?:\/\/\S+/g, '').trim();

/** Paragraphs added per step: a short book is drawn at once, a long one opens on its first pages and fills in below. */
const STEP = 150;

interface Para {
  key: string;
  chapter: string;
  text: string;
  kind: BookBlockKind;
  ci: number;
}

/** One paragraph, preceded by its chapter title when it opens one. Memoised: scrolling must not redraw a whole book. */
const BookPara = memo(function BookPara({ p, n, opens, fs, lh, marked, hit, active, onToggle, onPlace }: { p: Para; n: number; opens: boolean; fs: number; lh: number; marked: boolean; hit: boolean; active: boolean; onToggle: (key: string) => void; onPlace: (key: string, e: LayoutChangeEvent) => void }) {
  const { t } = useTheme();
  return (
    <View onLayout={(e) => onPlace(p.key, e)}>
      {opens && (
        <Txt font="display" size={fs + 5} weight={700} lh={1.5} accessibilityRole="header" style={{ marginTop: n > 1 ? 44 : 12, marginBottom: 12 }}>
          {p.chapter}
        </Txt>
      )}
      {p.kind !== 'body' ? (
        <Txt font="display" size={fs + (p.kind === 'heading' ? 2 : 0)} weight={700} color={t.primary} lh={1.5} style={{ marginTop: 16, marginBottom: 4 }}>
          {p.text}
        </Txt>
      ) : (
        <Press
          onPress={() => onToggle(p.key)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: marked }}
          label={`تحديد الفقرة ${n}`}
          style={{
            borderRadius: 12,
            paddingVertical: 8,
            paddingHorizontal: 10,
            marginHorizontal: -10,
            backgroundColor: marked || active ? t.goldSoft : hit ? 'rgba(196, 166, 106, 0.18)' : 'transparent',
            borderWidth: active ? 1.5 : 0,
            borderColor: active ? t.goldInk : 'transparent',
          }}>
          <BookText text={p.text} fs={fs} lh={lh} />
        </Press>
      )}
    </View>
  );
});

function RegularBookReader({ item, loading }: { item: LibraryItem; loading: boolean }) {
  const { t, r, lhBook, cs, font, dark } = useTheme();
  const { width, height, isWebDesktop } = useLayout();
  const top = useTopPad(0);
  const bookFs = useApp((s) => s.bookFs);
  const rt = useApp((s) => s.rt);
  const ls = useApp((s) => s.ls);
  const set = useApp((s) => s.set);
  const addNote = useApp((s) => s.addNote);
  const downloads = useApp((s) => s.downloads);
  const flash = useUi((s) => s.flash);
  const openReport = useUi((s) => s.openReport);

  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [activeHitIndex, setActiveHitIndex] = useState(0);
  const [hl, setHl] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [headerH, setHeaderH] = useState(64);
  // The page to return to, read once: saving progress overwrites it from the first scroll on.
  const [resumePage] = useState(() => {
    const last = useApp.getState().lastBook;
    return last?.id === item.id ? last.page : 1;
  });
  const resumed = useRef(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const paraOffsets = useRef<Record<string, number>>({});
  const anchor = useScrollAnchor(scrollRef);
  const saveProgressTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sepia = rt === 'sepia' && !dark;

  const mainTitle = useMemo(() => {
    const m = item.title.match(/^([^(]+)/);
    return m ? m[1].trim() : item.title;
  }, [item.title]);

  const paras = useMemo<Para[]>(
    () =>
      item.chapters.flatMap((c, ci) =>
        formatChapterBlocks(c.paragraphs).map((blk, bi) => ({
          key: `${ci}:${blk.key}:${bi}`,
          chapter: cleanBookTitle(c.title) || c.title,
          text: blk.text,
          kind: blk.kind,
          ci,
        })),
      ),
    [item]
  );

  const [shown, setShown] = useState(STEP);
  const complete = shown >= paras.length;
  useEffect(() => {
    if (complete) return;
    const id = setTimeout(() => startTransition(() => setShown((x) => x + STEP)), 0);
    return () => clearTimeout(id);
  }, [complete, shown]);

  // A paragraph asked for before it is drawn is scrolled to as soon as it has a place.
  const awaited = useRef<{ key: string; gap: number } | null>(null);
  const scrollToPara = useCallback((key: string, gap: number) => {
    const y = paraOffsets.current[key];
    awaited.current = typeof y === 'number' ? null : { key, gap };
    if (typeof y === 'number') scrollRef.current?.scrollTo({ y: Math.max(0, y - gap), animated: true });
  }, []);
  const { registerBlock } = anchor;
  const place = useCallback(
    (key: string, e: LayoutChangeEvent) => {
      const { y, height: h } = e.nativeEvent.layout;
      paraOffsets.current[key] = y;
      registerBlock(key, y, h);
      if (awaited.current?.key === key) scrollToPara(key, awaited.current.gap);
    },
    [registerBlock, scrollToPara],
  );
  const toggleHl = useCallback((key: string) => setHl((x) => ({ ...x, [key]: !x[key] })), []);

  const dq = useDeferredValue(q);
  const hits = useMemo(() => (dq.trim() ? paras.filter((p) => p.text.includes(dq.trim())) : []), [paras, dq]);
  const hitKeys = useMemo(() => new Set(hits.map((p) => p.key)), [hits]);

  // Jump to first hit when query changes
  useEffect(() => {
    if (hits.length > 0 && dq.trim()) {
      scrollToPara(hits[0].key, 90);
    }
  }, [hits, dq, scrollToPara]);

  const scrollToHit = (targetPara: (typeof paras)[0]) => {
    if (targetPara) scrollToPara(targetPara.key, 90);
  };

  const handleNextHit = () => {
    if (hits.length === 0) return;
    const next = (activeHitIndex + 1) % hits.length;
    setActiveHitIndex(next);
    scrollToHit(hits[next]);
  };

  const handlePrevHit = () => {
    if (hits.length === 0) return;
    const prev = (activeHitIndex - 1 + hits.length) % hits.length;
    setActiveHitIndex(prev);
    scrollToHit(hits[prev]);
  };

  useEffect(() => {
    set({ lastBook: { id: item.id, title: item.title, page: resumePage } });
    return () => {
      if (saveProgressTimeout.current) clearTimeout(saveProgressTimeout.current);
    };
  }, [item, set, resumePage]);

  const { back, isParent } = useBack(`/library/folder/${folderId('books', Math.max(0, BOOK_CATEGORIES.indexOf(item.category)))}`);
  const dlId = `b:${item.id}`;
  const dl = downloads.some((d) => d.id === dlId);
  const nHl = Object.values(hl).filter(Boolean).length;
  const source = `${item.title}${item.author ? ` — ${item.author}` : ''}${item.source ? ` · ${item.source}` : ''}`;

  // Authentic page count: ~1000 chars per mobile reading screen
  const totalChars = useMemo(() => paras.reduce((sum, p) => sum + p.text.length, 0), [paras]);
  const realPages = useMemo(() => {
    if (paras.length === 0) return 1;
    const byTextLength = Math.max(1, Math.ceil(totalChars / 1000));
    // If item.pages matches digital text within reason (<= 2.5x), respect it
    if (item.pages && item.pages > 0 && item.pages <= byTextLength * 2.5 && item.pages >= Math.floor(byTextLength * 0.4)) {
      return item.pages;
    }
    return byTextLength;
  }, [paras.length, totalChars, item.pages]);

  const page = progress <= 0 ? 1 : Math.min(realPages, Math.max(1, Math.ceil(progress * realPages)));

  const sendHl = () => {
    paras
      .filter((p) => hl[p.key])
      .forEach((p) => {
        addNote(`«${p.text.trim()}»\n\n— المصدر: ${source} · ${p.chapter}`, { category: 'كتب' });
      });
    setHl({});
    flash('أُضيف النص كاملًا إلى دفتر الفوائد مع توثيق المصدر');
  };

  const toggleDl = async () => {
    if (dl) {
      deleteDownload(dlId);
      flash('أُزيل الكتاب من التنزيلات');
      return;
    }
    const res = await saveOfflineBook(item);
    flash(res.ok ? 'نُزّل الكتاب للقراءة بلا اتصال' : downloadErrorMessage(res.error));
  };

  const openChapter = (ci: number) => {
    setTocOpen(false);
    const first = paras.find((p) => p.ci === ci);
    if (first) scrollToPara(first.key, 8);
  };
  const chapterStarts = paras.filter((p, i) => i === 0 || paras[i - 1].ci !== p.ci);
  const sideToc = isWebDesktop && chapterStarts.length > 1;
  const bg = sepia ? '#F1E6CF' : t.bg;
  const edition = editionText(item.source);
  const toc = chapterStarts.map((p) => (
    <Press key={p.ci} onPress={() => openChapter(p.ci)} label={p.chapter} accessibilityState={{ selected: p.ci === chapter }} style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 8 }}>
      <Txt size={15} lh={1.6} weight={p.ci === chapter ? 600 : 400} color={p.ci === chapter ? t.primary : t.muted}>
        {p.chapter}
      </Txt>
    </Press>
  ));

  const small = {
    width: 44,
    height: 44,
    borderRadius: r(12),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <Screen
      noTopPad
      scrollRef={scrollRef}
      padH={22}
      gap={4}
      bg={bg}
      contentStyle={{ width: '100%', maxWidth: MEASURE + 64, alignSelf: 'center' }}
      onScroll={(e) => {
        anchor.handleScroll(e);
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        const max = Math.max(1, contentSize.height - layoutMeasurement.height);
        const pr = Math.min(1, Math.max(0, contentOffset.y / max));
        const line = contentOffset.y + 120;
        let at = 0;
        for (const p of chapterStarts) if ((paraOffsets.current[p.key] ?? Infinity) <= line) at = p.ci;
        setChapter(at);
        if (!complete) return; // the page is a share of the full height, unknown until the whole book is drawn
        setProgress(pr);

        if (saveProgressTimeout.current) clearTimeout(saveProgressTimeout.current);
        saveProgressTimeout.current = setTimeout(() => {
          const curPage = pr <= 0 ? 1 : Math.min(realPages, Math.max(1, Math.ceil(pr * realPages)));
          set({ lastBook: { id: item.id, title: item.title, page: curPage } });
        }, 400);
      }}
      onContentSizeChange={(w, h) => {
        anchor.handleContentSizeChange(w, h);
        if (resumed.current || !paras.length || !complete || h <= height) return;
        resumed.current = true;
        if (resumePage > 1) {
          const max = h - (height - headerH - 56);
          requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: ((resumePage - 0.5) / realPages) * max, animated: false }));
        }
      }}
      overlay={
        <>
          {sideToc && (
            <View pointerEvents="box-none" style={{ position: 'absolute', top: headerH + 32, right: Math.max(32, (width - 1240) / 2 + 32), width: Math.min(230, (width - MEASURE - 64) / 2 - 40) }}>
              <ScrollView style={{ maxHeight: height - headerH - 130 }} showsVerticalScrollIndicator={false}>
                {toc}
              </ScrollView>
            </View>
          )}
          <BottomSheet visible={tocOpen} onClose={() => setTocOpen(false)} label="فهرس الكتاب" maxHeight={0.8}>
            <Txt size={20} weight={700} accessibilityRole="header">
              الفهرس
            </Txt>
            <View>{toc}</View>
          </BottomSheet>
          <BottomSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} label="إعدادات القراءة">
            <Txt size={20} weight={700} accessibilityRole="header">
              إعدادات القراءة
            </Txt>
            <Segmented
              label="حجم الخط"
              options={[
                { value: 0, label: 'خط صغير' },
                { value: 1, label: 'متوسط' },
                { value: 2, label: 'كبير' },
              ]}
              value={bookFs}
              onChange={(v) => {
                anchor.captureAnchor();
                set({ bookFs: v as 0 | 1 | 2 });
              }}
            />
            <Segmented
              label="تباعد الأسطر"
              options={[
                { value: 0, label: 'أسطر متقاربة' },
                { value: 1, label: 'متوسطة' },
                { value: 2, label: 'متباعدة' },
              ]}
              value={ls}
              onChange={(v) => {
                anchor.captureAnchor();
                set({ ls: v as 0 | 1 | 2 });
              }}
            />
            {!dark && (
              <Segmented
                label="خلفية القراءة"
                options={[
                  { value: 'plain', label: 'افتراضي' },
                  { value: 'sepia', label: 'ورقي' },
                ]}
                value={sepia ? 'sepia' : 'plain'}
                onChange={(v) => set({ rt: v as typeof rt })}
              />
            )}
            <View>
              {downloadsSupported && (
                <Press onPress={toggleDl} label={dl ? 'إزالة التنزيل' : 'تنزيل الكتاب'} style={{ minHeight: 52, justifyContent: 'center', borderTopWidth: 1, borderColor: t.line }}>
                  <Txt size={16}>{dl ? 'إزالة التنزيل' : 'تنزيل الكتاب للقراءة بلا اتصال'}</Txt>
                </Press>
              )}
              <Press
                onPress={() => {
                  setSettingsOpen(false);
                  openReport(`كتاب: ${item.title}`);
                }}
                label="إبلاغ عن ملاحظة"
                style={{ minHeight: 52, justifyContent: 'center', borderTopWidth: 1, borderColor: t.line }}>
                <Txt size={16}>إبلاغ عن خطأ أو ملاحظة</Txt>
              </Press>
            </View>
          </BottomSheet>
        </>
      }
      header={
        <View style={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 10, gap: 10, borderBottomWidth: 1, borderColor: t.line, backgroundColor: bg }} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
          {/* Top toolbar */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Press onPress={back} label={isParent ? `رجوع إلى ${item.category}` : 'رجوع'} style={small}>
              <Icon d={ICON.back} size={20} color={t.ink} directional />
            </Press>
            <Txt size={16} weight={600} accessibilityRole="header" numberOfLines={1} style={{ flex: 1, marginHorizontal: 4 }}>
              {mainTitle}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {/* Search toggle */}
              <Press
                onPress={() => setSearchOpen(!searchOpen)}
                label={searchOpen ? 'إغلاق البحث' : 'بحث داخل الكتاب'}
                style={{ ...small, backgroundColor: searchOpen ? t.soft : 'transparent' }}>
                <Icon d={ICON.search} size={20} color={searchOpen ? t.primary : t.ink} />
              </Press>

              {chapterStarts.length > 1 && !sideToc && (
                <Press onPress={() => setTocOpen(true)} label="فهرس الكتاب" style={small}>
                  <Icon d="M4 6h16 M4 12h16 M4 18h10" size={20} color={t.ink} />
                </Press>
              )}
              <Press onPress={() => setSettingsOpen(true)} label="إعدادات القراءة" style={small}>
                <Icon d={ICON.fontSize} size={20} color={t.ink} />
              </Press>
            </View>
          </View>

          {/* Integrated Search Bar (shown when searchOpen is true) */}
          {searchOpen && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 42 }}>
              {/* Input field */}
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: cs.backgroundColor,
                  borderColor: cs.borderColor,
                  borderWidth: cs.borderWidth,
                  borderRadius: r(12),
                  paddingHorizontal: 10,
                  height: 42,
                }}>
                <TextInput
                  value={q}
                  onChangeText={(val) => {
                    setQ(val);
                    setActiveHitIndex(0);
                  }}
                  placeholder="ابحث في نص هذا الكتاب…"
                  placeholderTextColor={t.muted}
                  accessibilityLabel="ابحث في نص هذا الكتاب"
                  autoFocus
                  style={{ flex: 1, minWidth: 0, fontFamily: font('ui'), fontSize: 14, color: t.ink, paddingHorizontal: 6, textAlign: 'right' }}
                />
                {!!q && (
                  <Press
                    onPress={() => {
                      setQ('');
                      setActiveHitIndex(0);
                    }}
                    label="مسح"
                    style={{ padding: 4 }}>
                    <Icon d={ICON.close} size={16} color={t.muted} sw={2} />
                  </Press>
                )}
              </View>

              {/* Counter badge */}
              {!!q.trim() && (
                <View
                  style={{
                    paddingHorizontal: 8,
                    height: 34,
                    borderRadius: r(10),
                    backgroundColor: hits.length > 0 ? t.goldSoft : t.soft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Txt size={12} weight={700} color={hits.length > 0 ? t.goldInk : t.muted} ltr>
                    {hits.length > 0 ? `${activeHitIndex + 1}/${hits.length}` : '0'}
                  </Txt>
                </View>
              )}

              {/* Prev / Next navigation */}
              {hits.length > 0 && (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <Press
                    onPress={handlePrevHit}
                    label="السابق"
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: r(10),
                      backgroundColor: t.card,
                      borderWidth: 1,
                      borderColor: t.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Icon d={ICON.chevronUp} size={18} color={t.ink} sw={2.2} />
                  </Press>
                  <Press
                    onPress={handleNextHit}
                    label="التالي"
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: r(10),
                      backgroundColor: t.card,
                      borderWidth: 1,
                      borderColor: t.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Icon d={ICON.chevronDown} size={18} color={t.ink} sw={2.2} />
                  </Press>
                </View>
              )}
            </View>
          )}
        </View>
      }
      footer={
        <>
          {nHl > 0 && (
            <View style={{ backgroundColor: t.goldSoft, paddingVertical: 10, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt size={15} weight={600} color={t.goldInk} style={{ flex: 1 }}>
                {nHl} فقرة محددة
              </Txt>
              <Press onPress={sendHl} label="إلى دفتر الفوائد" style={{ height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: t.btn, justifyContent: 'center' }}>
                <Txt size={15} weight={700} color={t.btnText}>
                  إلى دفتر الفوائد
                </Txt>
              </Press>
            </View>
          )}
          <View style={{ backgroundColor: bg, borderTopWidth: 1, borderColor: t.line, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 22, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Txt size={14} color={t.muted} weight={600}>
              {complete ? `صفحة ${page} من ${realPages}` : 'جارٍ تحميل باقي الكتاب…'}
            </Txt>
            <View style={{ flex: 1 }}>
              <ProgressBar value={progress * 100} animated={false} height={5} label="موضع القراءة" />
            </View>
          </View>
        </>
      }>
      {/* Title page */}
      <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 20, gap: 8 }}>
        <BookCover title={item.title} author={item.author} category={item.category} source={item.source} size="lg" />
        <Txt font="display" size={30} weight={700} lh={1.4} align="center" style={{ marginTop: 16 }}>
          {withoutNote(item.title)}
        </Txt>
        {item.author ? (
          <Txt size={16} lh={1.6} color={t.muted} align="center">
            {item.author}
          </Txt>
        ) : null}
        {edition ? (
          <Txt size={13} lh={1.6} color={t.muted} align="center">
            {edition}
          </Txt>
        ) : null}
      </View>
      {paras.slice(0, shown).map((p, i) => (
        <BookPara
          key={p.key}
          p={p}
          n={i + 1}
          opens={i === 0 || paras[i - 1].ci !== p.ci}
          fs={READING_FS[bookFs]}
          lh={lhBook}
          marked={!!hl[p.key]}
          hit={hitKeys.has(p.key)}
          active={hits[activeHitIndex]?.key === p.key}
          onToggle={toggleHl}
          onPlace={place}
        />
      ))}
      {paras.length > 0 && complete && (
        <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 16 }}>
          <ReportLink where={`كتاب ${item.title}`} label="أبلغ عن ملاحظة أو خطأ في هذا الكتاب" />
        </View>
      )}
      {!paras.length && loading && [0, 1, 2].map((k) => <Skeleton key={k} height={90} />)}
      {!paras.length && !loading && (
        <Txt size={15} color={t.muted} align="center">
          نص الكتاب يُدرج بعد التوثيق.
        </Txt>
      )}
    </Screen>
  );
}
