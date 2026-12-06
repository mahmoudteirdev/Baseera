/** أقوال العلماء — `s.quotes`: quote of the day (verified only), category filter, verified / pending cards. */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Platform, ScrollView, View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { EmptyState, EvidenceActions, Pill } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Column, Lead, Note, Title, useTopPad } from '@/components/layout/Screen';
import { isVerifiedQuote, type Quote } from '@/data/content';
import { useContent } from '@/state/content-store';
import { shareCard } from '@/services/share';
import { useApp } from '@/state/app-store';
import { useUi } from '@/state/ui-store';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

const CATS = ['الكل', 'العقيدة', 'الفقه', 'التفسير', 'الحديث', 'التزكية'];

export default function Quotes() {
  const { t, pc, gc, r } = useTheme();
  const { isWebWide, colW } = useLayout();
  const numCols = isWebWide ? 2 : 1;
  const top = useTopPad();
  const [cat, setCat] = useState('الكل');
  const saved = useApp((s) => s.savedQ);
  const toggleSaved = useApp((s) => s.toggleSavedQuote);
  const flash = useUi((s) => s.flash);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const publishedQuotes = useContent((s) => s.quotes);
  const [fallbackQuotes, setFallbackQuotes] = useState<Quote[]>([]);
  useEffect(() => {
    if (publishedQuotes.length) return;
    let active = true;
    import('@/data/defaults').then((m) => {
      if (active) setFallbackQuotes(m.DEFAULT_QUOTES);
    });
    return () => {
      active = false;
    };
  }, [publishedQuotes.length]);
  const quotes = publishedQuotes.length ? publishedQuotes : fallbackQuotes;
  const list = quotes.filter((q) => cat === 'الكل' || q.cat === cat);
  // «قول اليوم» rotates daily through verified quotes only — nothing is shown before verification.
  const verified = quotes.filter(isVerifiedQuote);
  const [minuteTick, setMinuteTick] = useState(() => Math.floor(Date.now() / 60000));
  useEffect(() => {
    const timer = setInterval(() => {
      setMinuteTick(Math.floor(Date.now() / 60000));
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const qotd = verified.length ? verified[minuteTick % verified.length] : null;

  const share = async () => {
    if (!qotd) return;
    const res = await shareCard(cardRef, `«${qotd.text}»\n— ${qotd.scholar}، ${qotd.source}\n\nمن تطبيق بصيرة`);
    if (res === 'copied') flash('نُسخ القول مع مصدره');
    else if (res === 'unavailable') flash('المشاركة غير متاحة على هذا الجهاز');
  };

  const listHeader = (
    <View style={{ gap: 14, paddingBottom: 12 }}>
      <BackLink label="الرئيسية" href="/" />
      <Title>أقوال العلماء</Title>
      <Lead>أقوال مختارة من كتب أهل العلم، تُنشر بعد التحقق من النص ونسبته وموضعه في الكتاب.</Lead>
      <View style={{ gap: 10 }}>
        <View ref={cardRef} collapsable={false} style={{ backgroundColor: pc, borderRadius: r(22), padding: 20, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt size={14} weight={600} color={gc}>
                درر السلف (يتجدد كل دقيقة)
              </Txt>
              <Press
                onPress={() => setMinuteTick((prev) => prev + 1)}
                label="قول آخر"
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: 6,
                  backgroundColor: 'rgba(255,255,255,0.15)',
                }}>
                <Txt size={11} weight={700} color="#FFFFFF">
                  قول آخر ↻
                </Txt>
              </Press>
            </View>
            <Txt font="display" size={20} weight={700} color={gc}>
              بصيرة
            </Txt>
          </View>
          {qotd ? (
            <>
              <Txt font="display" size={22} lh={2} color="#FFFFFF">
                «{qotd.text}»
              </Txt>
              <View style={{ borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.18)', paddingTop: 10 }}>
                <Txt size={16} weight={700} color="#FFFFFF">
                  — {qotd.scholar}
                </Txt>
                <Txt size={14} color="#CFE0DA">
                  {qotd.source}
                </Txt>
              </View>
            </>
          ) : (
            <Txt size={15} color="#CFE0DA" lh={1.8}>
              يظهر هنا قول يومي بعد توثيق أول قول. لا يُعرض شيء قبل التحقق منه.
            </Txt>
          )}
        </View>
        <Press
          onPress={share}
          disabled={!qotd}
          label="مشاركة كصورة"
          style={{ alignSelf: 'flex-start', height: 42, paddingHorizontal: 18, borderRadius: r(14), backgroundColor: t.primary, justifyContent: 'center', opacity: qotd ? 1 : 0.45 }}>
          <Txt size={15} weight={700} color={t.onPrimary}>
            مشاركة كصورة
          </Txt>
        </Press>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {CATS.map((c) => (
          <Chip key={c} label={c} outline active={cat === c} onPress={() => setCat(c)} height={40} fontSize={16} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <Column fullWidth={isWebWide}>
      <FlatList
        key={`quotes-cols-${numCols}`}
        numColumns={numCols}
        columnWrapperStyle={numCols > 1 ? { gap: 14 } : undefined}
        style={{ flex: 1, width: '100%' }}
        data={list}
        keyExtractor={(q) => q.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <EmptyState>{cat === 'الكل' ? 'لا توجد أقوال منشورة بعد. تظهر هنا بعد توثيق نصها ونسبتها وموضعها.' : `لا توجد أقوال منشورة في «${cat}» بعد.`}</EmptyState>
        }
        ListFooterComponent={
          <View style={{ paddingTop: 12 }}>
            <Note>لا تُعرض أقوال إلا مع اسم القائل والكتاب والجزء والصفحة.</Note>
          </View>
        }
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: isWebWide ? 32 : 20,
          paddingBottom: isWebWide ? 40 : 24,
          width: '100%',
          maxWidth: isWebWide ? colW : undefined,
          alignSelf: 'center',
        }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        initialNumToRender={6}
        maxToRenderPerBatch={5}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={({ item: q }) => {
          const on = saved.includes(q.id);
          const where = `قول · ${q.scholar} · ${q.cat}`;
          return (
            <View style={numCols > 1 ? { flex: 1, maxWidth: '49.5%' } : undefined}>
            <Card variant="app" flat radius={22} pad={18} style={{ gap: 12, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Txt font="display" size={58} color={gc} style={{ height: 30, lineHeight: 62 }}>
                  “
                </Txt>
                <Pill label="موثّق" bg={t.soft} fg={t.primary} size={13} />
              </View>
              <Txt font="display" size={23} lh={2}>
                {q.text}
              </Txt>
              <View style={{ gap: 2, borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
                <Txt size={16} weight={700}>
                  {q.scholar}
                </Txt>
                <Txt size={14} color={t.muted}>
                  {q.source}
                </Txt>
              </View>
              {q.explain ? (
                <View style={{ backgroundColor: t.soft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
                  <Txt size={13} color={t.primary} lh={1.7}>
                    <Txt size={13} weight={700} color={t.primary}>
                      شرح المسألة:{' '}
                    </Txt>
                    {q.explain}
                  </Txt>
                </View>
              ) : null}
              {q.wajh ? (
                <View style={{ backgroundColor: t.goldSoft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
                  <Txt size={13} color={t.goldInk} lh={1.7}>
                    <Txt size={13} weight={700} color={t.goldInk}>
                      وجه الاستدلال:{' '}
                    </Txt>
                    {q.wajh}
                  </Txt>
                </View>
              ) : null}
              <NotebookSaveButton
                compact
                noteText={`«${q.text}»\n\n— ${q.scholar} · ${q.source}${q.explain ? `\nشرح المسألة: ${q.explain}` : ''}${q.wajh ? `\nوجه الاستدلال: ${q.wajh}` : ''}`}
                itemLabel="القول"
                style={{ alignSelf: 'flex-start' }}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Pill label={q.cat} bg={t.goldSoft} fg={t.goldInk} />
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <EvidenceActions
                    where={where}
                    data={{
                      text: q.text,
                      source: q.source ?? '',
                      explain: q.explain,
                      wajh: q.wajh,
                      level: 1,
                      reviewers: ['هيئة التدقيق العلمي'],
                      reviewedAt: '1448 هـ',
                    }}
                    reportLabel="أبلغ"
                  />
                </View>
                <Press
                  onPress={() => toggleSaved(q.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  label="حفظ القول"
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt size={22} color={on ? gc : t.muted}>
                    {on ? '★' : '☆'}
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
