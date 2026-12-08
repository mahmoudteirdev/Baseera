/**
 * بصائر التوحيد في القرآن — موسوعة آيات التوحيد الخالص مصنفة حسب مناهج القرآن:
 * النفي والإثبات، البراهين العقلية والفطرية، الحصر والقصر، التنزيه، وإبطال الشرك.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, ScrollView, TextInput, View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { EmptyState, Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Column, Lead, Title, useTopPad } from '@/components/layout/Screen';
import { displayAyahText, getCachedQuranText, loadText, surah } from '@/data/quran';
import { ICON } from '@/data/structural';
import {
  TAWHEED_VERSE_CATEGORIES,
  TAWHEED_VERSES,
  type TawheedVerseCategoryId,
  type TawheedVerseEntry,
} from '@/data/tawheedVersesData';
import { normalizeArabicQuran } from '@/features/quran/search';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

const CAT_TITLE: Record<Exclude<TawheedVerseCategoryId, 'all'>, string> = {
  neg_aff: 'النفي والإثبات',
  proofs: 'البراهين العقلية',
  qasr: 'الحصر والقصر',
  tanzih: 'التنزيه والتسبيح',
  refute: 'إبطال الشرك',
};

export default function TawheedVersesScreen() {
  const { t, pc, gc, r, dark } = useTheme();
  const { isWebWide, colW } = useLayout();
  const numCols = isWebWide ? 2 : 1;
  const top = useTopPad();
  const router = useRouter();

  const [cat, setCat] = useState<TawheedVerseCategoryId>('all');
  const [q, setQ] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [allText, setAllText] = useState<string[] | null>(() => getCachedQuranText());
  const [loadError, setLoadError] = useState(false);

  const loadQuran = useCallback(() => {
    setLoadError(false);
    loadText()
      .then((arr) => setAllText(arr))
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    if (allText) return;
    let alive = true;
    loadText()
      .then((arr) => {
        if (alive) setAllText(arr);
      })
      .catch(() => {
        if (alive) setLoadError(true);
      });
    return () => {
      alive = false;
    };
  }, [allText]);

  const counts = useMemo(() => {
    const map: Record<TawheedVerseCategoryId, number> = {
      all: TAWHEED_VERSES.length,
      neg_aff: 0,
      proofs: 0,
      qasr: 0,
      tanzih: 0,
      refute: 0,
    };
    for (const item of TAWHEED_VERSES) map[item.category]++;
    return map;
  }, []);

  const enriched = useMemo(() => {
    return TAWHEED_VERSES.map((item) => {
      const sMeta = surah(item.surah);
      const rawAyah = allText ? (allText[sMeta.start + item.ayah - 1] ?? '') : '';
      const ayahText = rawAyah ? displayAyahText(item.surah, item.ayah, rawAyah) : '';
      const searchNorm = normalizeArabicQuran(`${sMeta.name} ${item.sub} ${item.insight} ${ayahText}`, 'alef');
      return { ...item, surahName: sMeta.name, ayahText, searchNorm };
    });
  }, [allText]);

  const filtered = useMemo(() => {
    const queryNorm = normalizeArabicQuran(q.trim(), 'alef');
    const rawTrim = q.trim();
    return enriched.filter((item) => {
      if (cat !== 'all' && item.category !== cat) return false;
      if (!rawTrim) return true;
      if (queryNorm && item.searchNorm.includes(queryNorm)) return true;
      return item.id.includes(rawTrim) || String(item.ayah) === rawTrim;
    });
  }, [enriched, cat, q]);

  const activeCategory = useMemo(
    () => TAWHEED_VERSE_CATEGORIES.find((c) => c.id === cat) ?? TAWHEED_VERSE_CATEGORIES[0],
    [cat],
  );

  const listHeader = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <BackLink label="القرآن الكريم" href="/quran" />
      <Title>بصائر التوحيد في القرآن</Title>
      <Lead>
        {`${TAWHEED_VERSES.length} آية محكمة في تقرير التوحيد الخالص مصنفةً حسب أساليب القرآن: النفي والإثبات، البراهين العقلية، الحصر والقصر، التنزيه، وإبطال الشرك.`}
      </Lead>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: t.card,
          borderWidth: searchFocused ? 1.5 : 1,
          borderColor: searchFocused ? pc : t.line,
          borderRadius: r(16),
          paddingHorizontal: 14,
          minHeight: 50,
        }}>
        <Icon d={ICON.search} size={18} color={searchFocused ? pc : t.muted} sw={2} />
        <TextInput
          value={q}
          onChangeText={setQ}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          placeholder="ابحث في الآيات أو اسم السورة أو وجه الدلالة..."
          placeholderTextColor={t.muted}
          accessibilityLabel="ابحث في بصائر التوحيد في القرآن"
          style={[
            {
              flex: 1,
              fontSize: 16,
              color: t.ink,
              textAlign: 'right',
              minHeight: 44,
              paddingVertical: 8,
            },
            Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as object) : null,
          ]}
        />
        {!!q && (
          <Press onPress={() => setQ('')} label="مسح البحث" style={{ padding: 6 }}>
            <Icon d={ICON.close} size={16} color={t.muted} />
          </Press>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {TAWHEED_VERSE_CATEGORIES.map((c) => (
          <Chip
            key={c.id}
            label={`${c.title} (${counts[c.id]})`}
            active={cat === c.id}
            onPress={() => setCat(c.id)}
          />
        ))}
      </ScrollView>

      <Card variant="tint" pad={14} radius={16} style={{ gap: 4 }}>
        <Txt size={15} weight={700} color={t.primary}>
          {activeCategory.title} · {filtered.length} آية
        </Txt>
        <Txt size={13} color={t.muted} lh={1.6}>
          {activeCategory.subtitle}
        </Txt>
      </Card>

      {loadError && !allText && (
        <Card variant="app" pad={14} radius={16} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Txt size={14} color={t.muted} style={{ flex: 1 }}>
            تعذر تحميل نص المصحف الآن.
          </Txt>
          <Press onPress={loadQuran} label="إعادة المحاولة" style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: r(10), backgroundColor: t.soft }}>
            <Txt size={13} weight={700} color={pc}>
              إعادة المحاولة
            </Txt>
          </Press>
        </Card>
      )}
    </View>
  );

  const renderItem = ({ item }: { item: TawheedVerseEntry & { surahName: string; ayahText: string } }) => {
    const noteText = `﴿${item.ayahText || `${item.surahName}: ${item.ayah}`}﴾ [سورة ${item.surahName}: ${item.ayah}]\n• ${CAT_TITLE[item.category]} (${item.sub}): ${item.insight}`;
    return (
      <View style={numCols > 1 ? { flex: 1, maxWidth: '50%' } : undefined}>
        <Card variant="app" pad={16} radius={20} style={{ flex: 1, gap: 12, justifyContent: 'space-between' }}>
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Pill label={CAT_TITLE[item.category]} bg={t.soft} fg={t.primary} />
                <Pill label={item.sub} bg={t.goldSoft} fg={t.goldInk} />
              </View>
              <Txt size={13} weight={700} color={t.goldInk}>
                سورة {item.surahName} · آية {item.ayah}
              </Txt>
            </View>

            {item.ayahText ? (
              <Txt font="quran" size={22} lh={2.15} color={t.ink}>
                ﴿{item.ayahText}﴾
              </Txt>
            ) : (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={pc} />
              </View>
            )}

            <View
              style={{
                backgroundColor: dark ? 'rgba(20, 92, 75, 0.22)' : t.soft,
                borderRadius: r(12),
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRightWidth: 3,
                borderRightColor: gc,
              }}>
              <Txt size={14} lh={1.75} color={t.ink}>
                <Txt size={14} weight={700} color={t.primary}>
                  وجه الدلالة:{' '}
                </Txt>
                {item.insight}
              </Txt>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 4 }}>
            <NotebookSaveButton noteText={noteText} itemLabel="الآية" share compact />
            <Press
              onPress={() =>
                router.push({
                  pathname: '/reader/[surah]',
                  params: { surah: String(item.surah), ayah: String(item.ayah) },
                })
              }
              label={`اقرأ سورة ${item.surahName} آية ${item.ayah} في المصحف`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: pc,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: r(12),
                minHeight: 38,
              }}>
              <Txt size={13} weight={700} color="#FFFFFF">
                اقرأ في المصحف
              </Txt>
              <Icon d={ICON.forward} size={14} color="#FFFFFF" sw={2.2} directional />
            </Press>
          </View>
        </Card>
      </View>
    );
  };

  return (
    <Column fullWidth={isWebWide}>
      <FlatList
        key={`tawheed-verses-cols-${numCols}`}
        data={filtered}
        numColumns={numCols}
        columnWrapperStyle={numCols > 1 ? { gap: 14, alignItems: 'stretch' } : undefined}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={<EmptyState>لا توجد آيات مطابقة لبحثك في هذا المحور.</EmptyState>}
        initialNumToRender={10}
        maxToRenderPerBatch={12}
        windowSize={7}
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: isWebWide ? 32 : 20,
          paddingBottom: isWebWide ? 48 : 36,
          gap: 14,
          width: '100%',
          maxWidth: isWebWide ? colW : undefined,
          alignSelf: isWebWide ? 'center' : undefined,
        }}
      />
    </Column>
  );
}
