/**
 * أسماء الله الحسنى وتفسيرها كاملة — The 99 Beautiful Names of Allah.
 * Features search, category filtering, detailed modal for each name (meaning, proofs, devotional fruits),
 * and favorite toggling.
 */
import { useMemo, useState } from 'react';
import { FlatList, Modal, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { Hero } from '@/components/layout/Hero';
import { Column, RoundBackHeader, useTopPad } from '@/components/layout/Screen';
import { getNameSource, NAMES_OF_ALLAH, type NameOfAllah } from '@/data/namesOfAllahData';
import { ICON } from '@/data/structural';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { edge, useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

export default function NamesOfAllahScreen() {
  const { t, pc, gc, r, cs, scale } = useTheme();
  // The star sits at the card's inner corner, centred on the name's line (24px Amiri, natural line height 1.75).
  const starInset = Number(cs.borderWidth ?? 0) + 14;
  const starTop = starInset + (Math.round(24 * scale * 1.75) - 36) / 2;
  const { isWebWide, isWebDesktop, colW } = useLayout();
  const numCols = isWebDesktop ? 3 : isWebWide ? 2 : 1;
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const flash = useUi((s) => s.flash);
  const favNames = useApp((s) => s.favNames);
  const toggleFavName = useApp((s) => s.toggleFavName);

  const [query, setQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState<'all' | 'quran' | 'sunnah'>('all');
  const [selectedCat, setSelectedCat] = useState<string>('الكل');
  const [selectedName, setSelectedName] = useState<NameOfAllah | null>(null);

  const categories = ['الكل', 'المفضلة', 'توحيد', 'عظمة', 'رحمة', 'قدرة', 'جمال', 'حكمة', 'علم', 'عدل', 'إحاطة', 'كمال', 'فضل'];

  const sourceCounts = useMemo(() => {
    let quran = 0;
    let sunnah = 0;
    for (const item of NAMES_OF_ALLAH) {
      if (getNameSource(item) === 'sunnah') sunnah++;
      else quran++;
    }
    return { all: NAMES_OF_ALLAH.length, quran, sunnah };
  }, []);

  const filteredNames = useMemo(() => {
    const favs = favNames ?? [];
    return NAMES_OF_ALLAH.filter((item) => {
      if (selectedSource !== 'all' && getNameSource(item) !== selectedSource) return false;
      if (selectedCat === 'المفضلة' && !favs.includes(item.id)) return false;
      if (selectedCat !== 'الكل' && selectedCat !== 'المفضلة' && item.category !== selectedCat) return false;
      if (!query.trim()) return true;
      const q = query.trim();
      return (
        item.name.includes(q) ||
        item.meaning.includes(q) ||
        item.proof.includes(q) ||
        item.reflection.includes(q)
      );
    });
  }, [query, selectedSource, selectedCat, favNames]);

  const listHeader = (
    <View style={{ gap: 14, paddingBottom: 10 }}>
      <RoundBackHeader
        title="أسماء الله الحسنى"
        href="/more"
        size={30}
        right={
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon d={ICON.names} size={24} color={t.goldInk} sw={2} />
          </View>
        }
      />

      {/* Prophetic Hadith Header */}
      <Hero radius={22} pad={16} gap={6} diamond={{ size: 100, left: -20, top: -20, color: 'rgba(196,166,106,.4)' }} lattice={false}>
        <Txt size={13} weight={600} color={gc}>
          فضل إحصاء أسماء الله الحسنى
        </Txt>
        <Txt font="display" size={20} weight={700} color="#FFFFFF" lh={1.6}>
          «إِنَّ لِلَّهِ تِسْعَةً وَتِسْعِينَ اسْمًا، مِائَةً إِلَّا وَاحِدًا، مَنْ أَحْصَاهَا دَخَلَ الْجَنَّةَ»
        </Txt>
        <Txt size={13} color="#CFE0DA">
          متفق عليه · الإحصاء: حفظها وفهم معانيها والتعبد لله بمقتضاها ودعاؤه بها.
        </Txt>
      </Hero>

      {/* Salafi Verification Methodology Note */}
      <Card variant="app" pad={14} radius={16} style={{ backgroundColor: t.goldSoft, borderWidth: 1, borderColor: gc, gap: 4 }}>
        <Txt size={13} weight={700} color={t.goldInk}>
          منهج التوثيق عند السلف الصالح (توقيفية لا من الأفعال)
        </Txt>
        <Txt size={13} lh={1.75} color={t.goldInk}>
          أسماء الله توقيفية غير محصورة في ٩٩ اسماً («أو استأثرت به في علم الغيب عندك» — أحمد). جُردت هذه القائمة من الأسماء المشتقة من الأفعال ومن السرد المُدرَج للوليد بن مسلم، واقتصرت على {NAMES_OF_ALLAH.length} اسماً ثابتاً بالقرآن الكريم وصحيح السنة.
        </Txt>
      </Card>

      {/* Source Filter: All / Quran / Sahih Sunnah */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(
          [
            { key: 'all', label: `الكل (${sourceCounts.all})` },
            { key: 'quran', label: `القرآن الكريم (${sourceCounts.quran})` },
            { key: 'sunnah', label: `السنة الصحيحة (${sourceCounts.sunnah})` },
          ] as const
        ).map((src) => {
          const active = selectedSource === src.key;
          return (
            <Press
              key={src.key}
              onPress={() => setSelectedSource(src.key)}
              label={src.label}
              style={{
                flexGrow: 1,
                flexShrink: 1,
                height: 38,
                borderRadius: r(12),
                backgroundColor: active ? pc : t.card,
                borderWidth: 1,
                borderColor: active ? pc : t.line,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
              }}>
              <Txt size={13} weight={700} color={active ? '#FFFFFF' : t.ink} numberOfLines={1}>
                {src.label}
              </Txt>
            </Press>
          );
        })}
      </View>

      {/* Search Input */}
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
        <Icon d={ICON.search} size={18} color={t.muted} sw={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="ابحث في أسماء الله الحسنى ومعانيها…"
          placeholderTextColor={t.muted}
          style={{ flex: 1, fontSize: 15, color: t.ink, textAlign: 'right' }}
        />
        {query ? (
          <Press onPress={() => setQuery('')} label="مسح البحث" style={{ padding: 4 }}>
            <Txt size={15} color={t.muted}>
              ✕
            </Txt>
          </Press>
        ) : null}
      </View>

      {/* Categories Filter Pills */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {categories.map((cat) => {
          const active = selectedCat === cat;
          return (
            <Press
              key={cat}
              onPress={() => setSelectedCat(cat)}
              label={`تصنيف ${cat}`}
              style={{
                paddingHorizontal: 12,
                height: 34,
                borderRadius: r(10),
                backgroundColor: active ? pc : t.soft,
                justifyContent: 'center',
                alignItems: 'center',
              }}>
              <Txt size={13} weight={active ? 700 : 500} color={active ? '#FFFFFF' : t.ink}>
                {cat === 'المفضلة' ? `★ المفضلة (${favNames?.length ?? 0})` : cat}
              </Txt>
            </Press>
          );
        })}
      </View>

      {/* Results Count */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt size={15} color={t.muted}>
          عرض {filteredNames.length} من أصل {NAMES_OF_ALLAH.length} اسمًا ثابتًا
        </Txt>
      </View>
    </View>
  );

  return (
    <Column fullWidth={isWebWide}>
      <FlatList
        key={`names-cols-${numCols}`}
        numColumns={numCols}
        columnWrapperStyle={numCols > 1 ? { gap: 12 } : undefined}
        style={{ flex: 1, width: '100%' }}
        data={filteredNames}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={listHeader}
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: isWebWide ? 32 : 20,
          paddingBottom: isWebWide ? 40 : 24,
          width: '100%',
          maxWidth: isWebWide ? colW : undefined,
          alignSelf: 'center',
        }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const isFav = !!favNames?.includes(item.id);
          return (
            <View style={numCols > 1 ? { flex: 1, maxWidth: numCols === 3 ? ('33%' as const) : ('49.5%' as const) } : undefined}>
            <Card
              variant="app"
              flat
              radius={18}
              pad={14}
              onPress={() => setSelectedName(item)}
              label={`${item.name} · اضغط لعرض التفسير الكامل`}
              style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: t.soft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Txt size={13} weight={700} color={t.primary} ltr>
                      {item.id}
                    </Txt>
                  </View>
                  <Txt font="display" size={24} weight={700} color={t.primary} style={{ flexShrink: 1 }}>
                    {item.name}
                  </Txt>
                  <View style={{ backgroundColor: getNameSource(item) === 'quran' ? t.soft : t.goldSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }}>
                    <Txt size={13} weight={700} color={getNameSource(item) === 'quran' ? t.primary : t.goldInk}>
                      {getNameSource(item) === 'quran' ? 'القرآن' : 'السنة'}
                    </Txt>
                  </View>
                </View>

                <View style={{ width: 36, height: 36 }} />
              </View>

              <Txt size={15} color={t.ink} lh={1.8} numberOfLines={2}>
                {item.meaning}
              </Txt>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 }}>
                <Txt size={13} color={t.muted} numberOfLines={1} style={{ flex: 1 }}>
                  {item.proof}
                </Txt>
                <Txt size={13} weight={600} color={t.goldInk}>
                  التفاصيل والآثار ‹
                </Txt>
              </View>
            </Card>
            {/* Sibling of the card, not a child: HTML forbids a button inside a button. */}
            <Press
              onPress={() => {
                toggleFavName(item.id);
                flash(isFav ? `أُزيل ${item.name} من المفضلة` : `أُضيف ${item.name} للمفضلة`);
              }}
              label="تفضيل الاسم"
              style={{ position: 'absolute', top: starTop, ...edge.end(starInset), width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
              <Txt size={17} color={isFav ? t.goldInk : t.muted}>
                {isFav ? '★' : '☆'}
              </Txt>
            </Press>
            </View>
          );
        }}
      />

      {/* Name Detail Modal */}
      <Modal visible={!!selectedName} transparent animationType="slide" onRequestClose={() => setSelectedName(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.65)', justifyContent: isWebWide ? 'center' : 'flex-end', alignItems: isWebWide ? 'center' : 'stretch', padding: isWebWide ? 24 : 0 }}>
          <View
            style={{
              width: '100%',
              maxWidth: isWebWide ? 580 : undefined,
              maxHeight: '88%',
              backgroundColor: t.card,
              borderRadius: isWebWide ? r(24) : 0,
              borderTopLeftRadius: r(28),
              borderTopRightRadius: r(28),
              padding: 24,
              paddingBottom: isWebWide ? 24 : Math.max(24, insets.bottom + 14),
              gap: 14,
              borderWidth: isWebWide ? 1 : 0,
              borderTopWidth: 1,
              borderColor: t.line,
            }}>
            {selectedName && (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
                      <Txt size={15} weight={700} color={t.primary} ltr>
                        {selectedName.id}
                      </Txt>
                    </View>
                    <Txt font="display" size={30} weight={700} color={t.primary}>
                      {selectedName.name}
                    </Txt>
                  </View>
                  <Press onPress={() => setSelectedName(null)} label="إغلاق" style={{ padding: 6 }}>
                    <Txt size={17} color={t.muted}>
                      ✕
                    </Txt>
                  </Press>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }}>
                  {/* Doctrinal & Linguistic Meaning */}
                  <View style={{ backgroundColor: t.bg, borderRadius: r(16), padding: 14, gap: 6, borderWidth: 1, borderColor: t.line }}>
                    <Txt size={15} weight={700} color={t.primary}>
                      المعنى اللغوي والبيان العقدي:
                    </Txt>
                    <Txt size={15} lh={1.9} color={t.ink}>
                      {selectedName.meaning}
                    </Txt>
                  </View>

                  {/* Scriptural Proof */}
                  <View style={{ backgroundColor: t.goldSoft, borderRadius: r(16), padding: 14, gap: 6 }}>
                    <Txt size={15} weight={700} color={t.goldInk}>
                      الدليل من الكتاب والسنة:
                    </Txt>
                    <Txt font="display" size={17} lh={1.8} color={t.goldInk}>
                      {selectedName.proof}
                    </Txt>
                  </View>

                  {/* Practical Reflection & Devotional Action */}
                  <View style={{ backgroundColor: t.soft, borderRadius: r(16), padding: 14, gap: 6 }}>
                    <Txt size={15} weight={700} color={t.primary}>
                      أثر الإيمان بالاسم والتعبد به:
                    </Txt>
                    <Txt size={15} lh={1.9} color={t.ink}>
                      {selectedName.reflection}
                    </Txt>
                  </View>

                  <NotebookSaveButton
                    share
                    noteText={`من أسماء الله الحسنى: ${selectedName.name}\n\nالمعنى: ${selectedName.meaning}\nالدليل: ${selectedName.proof}\nالأثر الإيماني: ${selectedName.reflection}`}
                    itemLabel={`اسم الله ${selectedName.name}`}
                  />
                </ScrollView>

                {/* Bottom Actions */}
                <View style={{ flexDirection: 'row', gap: 12, paddingTop: 4 }}>
                  <Press
                    onPress={() => {
                      toggleFavName(selectedName.id);
                      flash(favNames.includes(selectedName.id) ? `أُزيل ${selectedName.name} من المفضلة` : `أُضيف ${selectedName.name} للمفضلة`);
                    }}
                    label="المفضلة"
                    style={{ flex: 1, height: 44, borderRadius: r(14), backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt size={15} weight={600} color={t.primary}>
                      {favNames.includes(selectedName.id) ? '★ في المفضلة' : '☆ أضف للمفضلة'}
                    </Txt>
                  </Press>
                  <Press
                    onPress={() => setSelectedName(null)}
                    label="تم"
                    style={{ flex: 1, height: 44, borderRadius: r(14), backgroundColor: pc, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt size={15} weight={700} color="#FFFFFF">
                      تم
                    </Txt>
                  </Press>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </Column>
  );
}
