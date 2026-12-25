/**
 * ملاحظات وبصائر القرآن — فهرس موحد يعرض تلوين وملاحظات القارئ الشخصية على الآيات
 * إلى جانب الملاحظات العلمية الموثقة (عقدي، تفسير، حكم شرعي، مصطلح) مع الانتقال الفوري للمصحف.
 */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { EmptyState, Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Column, Lead, Title, useTopPad } from '@/components/layout/Screen';
import { displayAyahText, getCachedQuranText, loadText, surah } from '@/data/quran';
import {
  getAllCuratedQuranNotes,
  getQuranNoteTheme,
  QURAN_NOTE_LABELS,
  type QuranNoteKind,
} from '@/data/quranNotesData';
import { ICON } from '@/data/structural';
import { normalizeArabicQuran } from '@/features/quran/search';
import { useApp } from '@/state/app-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

type FilterKind = 'all' | 'mine' | QuranNoteKind;

interface UnifiedNoteRow {
  id: string;
  surah: number;
  ayah: number;
  surahName: string;
  kind: QuranNoteKind;
  title: string;
  body: string;
  source: string;
  isUser: boolean;
  userColor?: QuranNoteKind;
  userText?: string;
}

export default function QuranNotesScreen() {
  const { t, gc, r, dark } = useTheme();
  const { isWebWide, colW } = useLayout();
  const numCols = isWebWide ? 2 : 1;
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const ayahNotes = useApp((s) => s.ayahNotes ?? {});
  const rt = useApp((s) => s.rt);
  const sepia = rt === 'sepia' && !dark;

  const [filter, setFilter] = useState<FilterKind>('all');
  const [q, setQ] = useState('');
  const [allText, setAllText] = useState<string[] | null>(() => getCachedQuranText());

  useEffect(() => {
    if (allText) return;
    let alive = true;
    loadText()
      .then((arr) => {
        if (alive) setAllText(arr);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [allText]);

  const rows = useMemo<UnifiedNoteRow[]>(() => {
    const curated = getAllCuratedQuranNotes();
    const list: UnifiedNoteRow[] = [];

    // First include user-annotated verses that might not be in curated list
    for (const [key, uNote] of Object.entries(ayahNotes)) {
      const [sStr, aStr] = key.split(':');
      const sNum = Number(sStr);
      const aNum = Number(aStr);
      if (!sNum || !aNum || (!uNote.color && !uNote.text)) continue;
      const matchingCurated = curated.find((c) => c.surah === sNum && c.ayah === aNum);
      if (!matchingCurated) {
        const sMeta = surah(sNum);
        list.push({
          id: `user:${key}`,
          surah: sNum,
          ayah: aNum,
          surahName: sMeta.name,
          kind: uNote.color ?? 'tafsir',
          title: uNote.text ? 'ملاحظتي على الآية' : `تمييز ${QURAN_NOTE_LABELS[uNote.color ?? 'tafsir'].label}`,
          body: uNote.text ?? 'آية مميّزة بلون في مصحفك لسهولة الرجوع والتدبر.',
          source: 'ملاحظاتي الشخصية',
          isUser: true,
          userColor: uNote.color,
          userText: uNote.text,
        });
      }
    }

    for (const c of curated) {
      const key = `${c.surah}:${c.ayah}`;
      const uNote = ayahNotes[key];
      const hasUser = !!(uNote && (uNote.color || uNote.text));
      const sMeta = surah(c.surah);
      list.push({
        id: c.id,
        surah: c.surah,
        ayah: c.ayah,
        surahName: sMeta.name,
        kind: uNote?.color ?? c.kind,
        title: c.title,
        body: c.summary,
        source: c.source,
        isUser: hasUser,
        userColor: uNote?.color,
        userText: hasUser ? uNote?.text : undefined,
      });
    }

    // Put user-annotated entries first, then by surah & ayah
    return list.sort((a, b) => {
      if (a.isUser !== b.isUser) return a.isUser ? -1 : 1;
      if (a.surah !== b.surah) return a.surah - b.surah;
      return a.ayah - b.ayah;
    });
  }, [ayahNotes]);

  const counts = useMemo(() => {
    const map: Record<FilterKind, number> = {
      all: rows.length,
      mine: 0,
      aqeedah: 0,
      tafsir: 0,
      fiqh: 0,
      term: 0,
    };
    for (const row of rows) {
      if (row.isUser) map.mine++;
      map[row.kind]++;
    }
    return map;
  }, [rows]);

  const filtered = useMemo(() => {
    const qq = normalizeArabicQuran(q.trim(), 'alef');
    return rows.filter((row) => {
      if (filter === 'mine' && !row.isUser) return false;
      if (filter !== 'all' && filter !== 'mine' && row.kind !== filter) return false;
      if (!qq) return true;
      const sMeta = surah(row.surah);
      const rawAyah = allText ? (allText[sMeta.start + row.ayah - 1] ?? '') : '';
      const ayahText = rawAyah ? displayAyahText(row.surah, row.ayah, rawAyah) : '';
      const haystack = normalizeArabicQuran(
        `${row.surahName} ${row.title} ${row.body} ${row.userText ?? ''} ${row.source} ${ayahText}`,
        'alef',
      );
      return haystack.includes(qq);
    });
  }, [rows, filter, q, allText]);

  const listHeader = (
    <View style={{ gap: 14, paddingBottom: 12 }}>
      <BackLink label="القرآن الكريم" href="/quran" />
      <Title>ملاحظات وبصائر القرآن</Title>
      <Lead>
        جميع الآيات الملوَّنة في المصحف: الفوائد العقدية والتفسيرية والأحكام الشرعية والمصطلحات، مع ملاحظاتك الشخصية.
      </Lead>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: t.card,
          borderWidth: 1,
          borderColor: t.line,
          borderRadius: r(16),
          paddingHorizontal: 14,
          height: 48,
          gap: 10,
        }}>
        <Icon d={ICON.search} size={18} color={t.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="ابحث باسم السورة، الموضوع، المصطلح، أو نص الآية..."
          placeholderTextColor={t.muted}
          style={{ flex: 1, color: t.ink, fontSize: 15, textAlign: 'right', paddingVertical: 0 }}
        />
        {q ? (
          <Press onPress={() => setQ('')} label="مسح البحث" style={{ padding: 4 }}>
            <Txt size={14} color={t.muted}>
              ✕
            </Txt>
          </Press>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {(
          [
            { id: 'all', label: `الكل (${counts.all})` },
            { id: 'mine', label: `✎ ملاحظاتي (${counts.mine})` },
            { id: 'aqeedah', label: `عقدي (${counts.aqeedah})` },
            { id: 'tafsir', label: `تفسير (${counts.tafsir})` },
            { id: 'fiqh', label: `حكم شرعي (${counts.fiqh})` },
            { id: 'term', label: `مصطلح (${counts.term})` },
          ] as { id: FilterKind; label: string }[]
        ).map((c) => (
          <Chip key={c.id} label={c.label} outline active={filter === c.id} onPress={() => setFilter(c.id)} height={38} fontSize={14} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <Column fullWidth={isWebWide}>
      <FlatList
        key={`quran-notes-cols-${numCols}`}
        numColumns={numCols}
        columnWrapperStyle={numCols > 1 ? { gap: 14 } : undefined}
        style={{ flex: 1, width: '100%' }}
        data={filtered}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <EmptyState>
            {filter === 'mine'
              ? 'لم تُضف ملاحظات أو ألواناً شخصية بعد. افتح أي آية في القارئ واختر تبويب «ملاحظات» لإضافتها.'
              : 'لا توجد نتائج مطابقة لبحثك.'}
          </EmptyState>
        }
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: isWebWide ? 32 : 20,
          paddingBottom: isWebWide ? 48 : Math.max(36, insets.bottom + 18),
          width: '100%',
          maxWidth: isWebWide ? colW : undefined,
          alignSelf: 'center',
        }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const st = getQuranNoteTheme(item.kind, dark, sepia);
          const sMeta = surah(item.surah);
          const rawAyah = allText ? (allText[sMeta.start + item.ayah - 1] ?? '') : '';
          const ayahText = rawAyah ? displayAyahText(item.surah, item.ayah, rawAyah) : '';
          const openAyah = () => router.push({ pathname: '/reader/[surah]', params: { surah: String(item.surah), ayah: String(item.ayah) } });
          return (
            <View style={numCols > 1 ? { flex: 1, maxWidth: '49.5%' } : undefined}>
              <Card
                variant="app"
                flat
                radius={18}
                pad={14}
                style={{
                  backgroundColor: st.bg,
                  borderWidth: 1,
                  borderColor: st.border,
                  borderRightWidth: 4,
                  borderRightColor: st.accent,
                  gap: 8,
                }}>
                {/* The save/share buttons sit beside this one, not inside it: HTML forbids a button inside a button. */}
                <Press onPress={openAyah} label={`سورة ${item.surahName} آية ${item.ayah}: ${item.title}`} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Pill label={st.label} bg={st.chipBg} fg={st.accent} size={11} />
                      {item.isUser ? <Pill label="✎ ملاحظتي" bg={t.goldSoft} fg={t.goldInk} size={11} /> : null}
                    </View>
                    <Txt size={12} weight={700} color={st.accent}>
                      سورة {item.surahName} · آية {item.ayah}
                    </Txt>
                  </View>

                  {ayahText ? (
                    <Txt font="quran" size={18} lh={1.9} color={t.ink} numberOfLines={2}>
                      ﴿{ayahText}﴾
                    </Txt>
                  ) : null}

                  <Txt size={15} weight={700} color={t.ink}>
                    {item.title}
                  </Txt>

                  <Txt size={13.5} lh={1.8} color={t.body} numberOfLines={3}>
                    {item.body}
                  </Txt>

                  {item.userText && item.userText !== item.body ? (
                    <View style={{ backgroundColor: t.card, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: gc, gap: 2 }}>
                      <Txt size={11} weight={700} color={t.goldInk}>
                        ✎ تعليقي على الآية:
                      </Txt>
                      <Txt size={13} lh={1.7} color={t.ink}>
                        {item.userText}
                      </Txt>
                    </View>
                  ) : null}

                  <Txt size={11} color={t.muted} numberOfLines={1}>
                    {item.source}
                  </Txt>
                </Press>

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2, gap: 8, flexWrap: 'wrap' }}>
                  <NotebookSaveButton
                    compact
                    share
                    category={item.kind === 'aqeedah' ? 'عقيدة' : item.kind === 'fiqh' ? 'فقه' : 'تفسير'}
                    noteText={`${ayahText ? `﴿${ayahText}﴾\n` : ''}${item.title}: ${item.body}\n\n— المصدر: سورة ${item.surahName} (${item.ayah}) · ${item.source}`}
                    itemLabel="الملاحظة"
                  />
                  <Press onPress={openAyah} label="اقرأ في المصحف">
                    <Txt size={12} weight={700} color={st.accent}>
                      اقرأ في المصحف ←
                    </Txt>
                  </Press>
                </View>
              </Card>
            </View>
          );
        }}
      />
    </Column>
  );
}
