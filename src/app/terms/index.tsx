/**
 * معجم المصطلحات والتعريفات الشرعية (لغةً واصطلاحاً)
 * Dedicated Islamic Glossary & Definitions Screen
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Share, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { Icon } from '@/components/core/Icon';
import { FillIn } from '@/components/core/motion';
import { EmptyState } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { Column, RoundBackHeader, useTopPad } from '@/components/layout/Screen';
import { TERM_CATEGORIES, type IslamicTerm } from '@/data/islamicTermsData';
import { ICON } from '@/data/structural';
import { useTermsStore } from '@/services/terms';
import { useTheme } from '@/theme/theme';

/** One definition: heading, text, then its source. */
function Definition({ title, text, source }: { title: string; text: string; source: string }) {
  const { t, lhBody } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Txt size={15} weight={700} color={t.primary}>
        {title}
      </Txt>
      <Txt size={17} color={t.body} lh={lhBody}>
        {text}
      </Txt>
      <Txt size={13} color={t.muted}>
        {source}
      </Txt>
    </View>
  );
}

export default function IslamicTermsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const top = useTopPad();
  const { t, r, font, lhBody } = useTheme();

  const {
    selectedCategory,
    searchQuery,
    loading,
    bookmarkedIds,
    setCategory,
    setSearchQuery,
    toggleBookmark,
    loadTerms,
    filteredTerms,
  } = useTermsStore();

  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    loadTerms();
  }, [loadTerms]);

  const displayedTerms = filteredTerms();

  const copyTermToClipboard = async (term: IslamicTerm) => {
    const textToCopy = `[${term.term}]
──────────────
لغةً: ${term.linguisticDef}
المرجع: ${term.linguisticSource}

اصطلاحاً: ${term.terminologicalDef}
المرجع: ${term.scholarlySource}
${
  term.quranEvidence
    ? `\nالدليل القرآني: {${term.quranEvidence.ayah}} [${term.quranEvidence.surah}: ${term.quranEvidence.ayahNumber}]`
    : ''
}
${
  term.hadithEvidence
    ? `\nالدليل النبوي: «${term.hadithEvidence.text}» (${term.hadithEvidence.source})`
    : ''
}
${
  term.distinctionNote
    ? `\nفائدة وضابط: ${term.distinctionNote}`
    : ''
}
──────────────
عبر تطبيق بصيرة للمصطلحات والعلوم الشرعية`;

    try {
      await Share.share({
        message: textToCopy,
        title: `تعريف: ${term.term}`,
      });
    } catch {}
  };

  const onlySaved = selectedCategory === 'bookmarked';
  const roundBtn = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;

  return (
    <Column>
      <View style={{ paddingTop: top, paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        <RoundBackHeader
          title="معجم المصطلحات الشرعية"
          href="/"
          onBack={() => router.back()}
          size={24}
          right={
            <Press
              onPress={() => setCategory(onlySaved ? 'all' : 'bookmarked')}
              label="المصطلحات المحفوظة"
              accessibilityState={{ selected: onlySaved }}
              style={[roundBtn, { backgroundColor: onlySaved ? t.primary : t.soft }]}>
              <Icon d={ICON.bookmark} size={20} color={onlySaved ? t.onPrimary : t.primary} filled={onlySaved} />
            </Press>
          }
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            height: 48,
            paddingHorizontal: 14,
            borderRadius: r(14),
            borderWidth: 1,
            borderColor: t.line,
            backgroundColor: t.card,
          }}>
          <Icon d={ICON.search} size={18} color={t.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="ابحث عن مصطلح"
            placeholderTextColor={t.muted}
            accessibilityLabel="ابحث عن مصطلح"
            style={{ flex: 1, fontFamily: font('ui'), fontSize: 15, color: t.ink, textAlign: 'right' }}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Press onPress={() => setSearchQuery('')} hitSlop={14} label="مسح البحث">
              <Icon d={ICON.close} size={16} color={t.muted} />
            </Press>
          )}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, width: '100%' }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {TERM_CATEGORIES.map((cat) => (
          <Chip key={cat.id} label={cat.label} outline active={selectedCategory === cat.id} onPress={() => setCategory(cat.id)} />
        ))}
      </ScrollView>

      <Txt size={13} color={t.muted} style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        {displayedTerms.length} مصطلحًا{loading ? ' · جارٍ التحديث' : ''}
      </Txt>

      <FlatList
        data={displayedTerms}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 14, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadTerms} colors={[t.primary]} tintColor={t.primary} />}
        ListEmptyComponent={<EmptyState>لا توجد نتائج مطابقة. جرّب كلمة أخرى أو تصنيفًا مختلفًا.</EmptyState>}
        renderItem={({ item }) => {
          const isExpanded = expandedId === item.id;
          const isBookmarked = bookmarkedIds.includes(item.id);
          return (
            <Card variant="app" flat style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Txt font="display" size={24} weight={700} lh={1.4} accessibilityRole="header">
                    {item.term}
                  </Txt>
                  <Txt size={13} color={t.muted}>
                    {item.categoryLabel}
                  </Txt>
                </View>
                <Press onPress={() => copyTermToClipboard(item)} label={`مشاركة ${item.term}`} style={roundBtn}>
                  <Icon d={ICON.share} size={18} color={t.muted} />
                </Press>
                <Press
                  onPress={() => toggleBookmark(item.id)}
                  label={isBookmarked ? `إزالة ${item.term} من المحفوظات` : `حفظ ${item.term}`}
                  style={roundBtn}>
                  <FillIn
                    on={isBookmarked}
                    empty={<Icon d={ICON.bookmark} size={18} color={t.muted} />}
                    full={<Icon d={ICON.bookmark} size={18} color={t.primary} filled />}
                  />
                </Press>
              </View>

              <Definition title="لغةً" text={item.linguisticDef} source={item.linguisticSource} />
              <Definition title="اصطلاحًا" text={item.terminologicalDef} source={item.scholarlySource} />

              {isExpanded && (
                <View style={{ gap: 14, borderTopWidth: 1, borderColor: t.line, paddingTop: 14 }}>
                  {item.quranEvidence && (
                    <View style={{ gap: 4 }}>
                      <Txt size={15} weight={700} color={t.primary}>
                        الدليل من القرآن الكريم
                      </Txt>
                      <Txt font="display" size={20} lh={2}>
                        «{item.quranEvidence.ayah}»
                      </Txt>
                      <Txt size={13} color={t.muted}>
                        سورة {item.quranEvidence.surah}: الآية {item.quranEvidence.ayahNumber}
                      </Txt>
                    </View>
                  )}
                  {item.hadithEvidence && (
                    <Definition
                      title="الدليل من السنة المطهرة"
                      text={`«${item.hadithEvidence.text}»`}
                      source={`${item.hadithEvidence.narrator ? `عن ${item.hadithEvidence.narrator} — ` : ''}${item.hadithEvidence.source}`}
                    />
                  )}
                  {item.pillarsAndConditions && item.pillarsAndConditions.length > 0 && (
                    <View style={{ gap: 4 }}>
                      <Txt size={15} weight={700} color={t.primary}>
                        الأركان والضوابط
                      </Txt>
                      {item.pillarsAndConditions.map((p, idx) => (
                        <View key={idx} style={{ flexDirection: 'row', gap: 8 }}>
                          <Txt size={15} color={t.muted} lh={1.8}>
                            •
                          </Txt>
                          <Txt size={15} color={t.body} lh={1.8} style={{ flex: 1 }}>
                            {p}
                          </Txt>
                        </View>
                      ))}
                    </View>
                  )}
                  {item.distinctionNote && (
                    <View style={{ gap: 4 }}>
                      <Txt size={15} weight={700} color={t.goldInk}>
                        فائدة وضابط
                      </Txt>
                      <Txt size={15} color={t.body} lh={lhBody}>
                        {item.distinctionNote}
                      </Txt>
                    </View>
                  )}
                </View>
              )}

              <Press
                onPress={() => setExpandedId(isExpanded ? null : item.id)}
                accessibilityState={{ expanded: isExpanded }}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
                <Txt size={15} weight={600} color={t.primary}>
                  {isExpanded ? 'طيّ التفاصيل' : 'الأدلة والضوابط'}
                </Txt>
                <Icon d={isExpanded ? ICON.chevronUp : ICON.chevronDown} size={16} color={t.primary} />
              </Press>
            </Card>
          );
        }}
      />
    </Column>
  );
}
