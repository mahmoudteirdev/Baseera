/** الأذكار — `s.adhkar`: published adhkar of a category (text, count, source), with counters saved per day. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/core/Button';
import { PendingSlot } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { BackLink, Lead, Screen, Title, WebGrid } from '@/components/layout/Screen';
import type { AdhkarData } from '@/data/content';
import { ADHKAR } from '@/data/structural';
import { useAcademy } from '@/features/academy/useAcademy';
import { AdhkarCard } from '@/features/prayer/AdhkarCard';
import { TodayLesson } from '@/features/prayer/TodayLesson';
import { usePrayer } from '@/features/prayer/usePrayer';
import { activePrayerWindow, resolveAfterPrayerTarget } from '@/services/prayer';
import { useApp } from '@/state/app-store';
import { useContent } from '@/state/content-store';
import { useUi } from '@/state/ui-store';
import { useTheme } from '@/theme/theme';
import { dayKey } from '@/utils/date';

export function generateStaticParams() {
  return ADHKAR.map((a) => ({ cat: a.id }));
}

export default function Adhkar() {
  const { cat } = useLocalSearchParams<{ cat: string }>();
  const c = ADHKAR.find((a) => a.id === cat) ?? ADHKAR[0];
  const { t, pc, gc, r } = useTheme();
  const ac = useAcademy();
  const pr = usePrayer({ liveSeconds: false });
  const isAfterPrayer = c.id === 'after-prayer';
  const prayerWin = useMemo(
    () => (isAfterPrayer ? activePrayerWindow(pr.now ?? new Date(), pr.times, pr.tz) : null),
    [isAfterPrayer, pr.now, pr.times, pr.tz],
  );
  const bucketKey = prayerWin ? prayerWin.slotKey : dayKey(pr.now ?? undefined);
  const counts = useApp((s) => s.adC[bucketKey]) ?? {};
  const tap = useApp((s) => s.tapDhikr);
  const resetDhikr = useApp((s) => s.resetDhikr);
  const resetCategoryAdhkar = useApp((s) => s.resetCategoryAdhkar);
  const flash = useUi((s) => s.flash);
  const published = useContent((s) => s.adhkar[c.id]?.items);
  const [fallbackAdhkar, setFallbackAdhkar] = useState<AdhkarData['items']>([]);
  useEffect(() => {
    if (published && published.length) return;
    let active = true;
    import('@/data/defaults').then((m) => {
      if (active) setFallbackAdhkar(m.DEFAULT_ADHKAR[c.id]?.items ?? []);
    });
    return () => {
      active = false;
    };
  }, [published, c.id]);
  const list = published && published.length ? published : fallbackAdhkar;
  const items = list.map((x) => {
    const count = prayerWin ? resolveAfterPrayerTarget(x, prayerWin.muawwidhatCount) : x.count;
    const isDynamicMuawwidhat = Boolean(prayerWin && (x.id === 'ap10' || /المعوذات/.test(x.text)));
    return { ...x, count, isDynamicMuawwidhat, n: counts[`${c.id}:${x.id}`] ?? 0 };
  });
  const allDone = items.length > 0 && items.every((x) => x.n >= x.count);

  return (
    <Screen gap={14}>
      <BackLink label="الصلاة والأذكار" href="/prayer" />
      <Title size={30}>{c.name}</Title>
      {items.length ? (
        <View style={{ gap: 8 }}>
          {prayerWin && (
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: t.soft,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderWidth: 1,
                borderColor: t.line,
              }}>
              <Txt size={13} weight={700} color={t.primary}>
                {`الوقت الحالي: بعد صلاة ${prayerWin.prayer} · المعوذات (${prayerWin.muawwidhatCount === 3 ? '٣ مرات' : 'مرة واحدة'})`}
              </Txt>
            </View>
          )}
          <Lead size={14}>
            {prayerWin
              ? `أذكار بعد صلاة ${prayerWin.prayer} — اضغط على الذكر أو الدائرة للعدّ، وتتصفر تلقائياً عند الصلاة التالية. اضغط مطوّلاً لإعادة عدّ أي ذكر.`
              : 'اضغط على الذكر أو الدائرة لعدّ التكرار. يُحفظ العدّ لليوم على جهازك. اضغط مطوّلاً لإعادة عدّ أي ذكر.'}
          </Lead>
        </View>
      ) : (
        <PendingSlot>نصوص {c.name} وأعدادها تُدرج هنا من مصدر موثّق مع تخريجها بعد المراجعة العلمية.</PendingSlot>
      )}
      <WebGrid cols={2} tabletCols={1} gap={14}>
        {items.map((x, i) => (
          <AdhkarCard
            key={x.id}
            categoryName={c.name}
            item={x}
            index={i}
            prayerWin={prayerWin}
            onCount={() => {
              if (x.n < x.count) {
                tap(c.id, x.id, bucketKey);
              } else {
                flash('أتممت هذا الذكر بحمد الله · اضغط مطوّلاً لإعادة العدّ');
              }
            }}
            onReset={() => {
              if (x.n > 0) {
                resetDhikr(c.id, x.id, bucketKey);
                flash('تمت إعادة عدّ هذا الذكر');
              }
            }}
          />
        ))}
      </WebGrid>
      {allDone && (
        <View style={{ gap: 12 }}>
          <View style={{ backgroundColor: t.soft, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, gap: 4 }} accessibilityLiveRegion="polite">
            <Txt size={16} weight={700} color={t.primary}>
              أتممت هذه الأذكار. تقبّل الله منك.
            </Txt>
            <Txt size={13} color={t.muted}>
              {prayerWin
                ? `جميع أذكار بعد صلاة ${prayerWin.prayer} مكتملة، وتتصفر تلقائياً عند دخول الصلاة التالية.`
                : 'جميع أذكار هذا القسم مكتملة لليوم. تقبل الله طاعتكم وصالح أعمالكم.'}
            </Txt>
          </View>
          <Button
            variant="secondary"
            onPress={() => {
              resetCategoryAdhkar(c.id, bucketKey);
              flash('تمت إعادة ضبط عدادات هذا القسم');
            }}>
            {`إعادة ضبط عدّ أذكار ${c.name}`}
          </Button>
          <TodayLesson pc={pc} gc={gc} r={r} ac={ac} />
        </View>
      )}
    </Screen>
  );
}
