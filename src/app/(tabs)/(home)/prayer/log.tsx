/**
 * سجل الصلاة — every prayer the user ticked, with the time it was recorded. Saved on the device and
 * synced to the account when signed in. Past days can be corrected by tapping a prayer.
 */
import { memo, useDeferredValue, useState } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/core/Card';
import { EmptyState, Skeleton } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { BackLink, Lead, Screen, Title } from '@/components/layout/Screen';
import { doneOn, doneOver, fullDayStreak, LOG_PRAYERS } from '@/features/prayer/log';
import { useMinuteClock } from '@/features/prayer/usePrayer';
import { hijriLabel, toHijri } from '@/services/hijri';
import { formatPrayerTime } from '@/services/prayer';
import { useApp } from '@/state/app-store';
import { useConfig } from '@/state/config-store';
import { useTheme } from '@/theme/theme';
import { dayKey, lastDays } from '@/utils/date';

const RANGES = [7, 30, 90] as const;

/** One day. Memoised so ticking a prayer redraws that day only, not up to 90 of them. */
const DayRow = memo(function DayRow({ day, isToday, done, at }: { day: string; isToday: boolean; done?: Record<string, boolean>; at?: Record<string, number> }) {
  const { t, pc, r } = useTheme();
  const toggle = useApp((s) => s.togglePrayed);
  const hijriAdj = useConfig((s) => s.prayer.hijriAdj);
  const h12 = useApp((s) => s.setting('clock')) === '12 ساعة';
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  const g = date.toLocaleDateString('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
  const h = hijriLabel(toHijri(date, hijriAdj));
  const total = LOG_PRAYERS.length;
  const n = LOG_PRAYERS.filter((p) => done?.[p]).length;
  return (
    <Card variant="app" radius={16} pad={12} style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Txt size={15} weight={700}>
            {isToday ? `اليوم · ${g}` : g}
          </Txt>
          <Txt size={13} color={t.muted}>
            {h}
          </Txt>
        </View>
        <Txt size={15} weight={600} color={n === total ? t.primary : t.muted} ltr>
          {`${n}/${total}`}
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {LOG_PRAYERS.map((p) => {
          const on = !!done?.[p];
          const time = at?.[p];
          const later = time != null && dayKey(new Date(time)) !== day;
          return (
            <Press
              key={p}
              onPress={() => toggle(p, day)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              label={`${p} · ${on ? 'مؤدّاة' : 'غير مسجّلة'}`}
              style={{ flex: 1, minHeight: 64, borderRadius: r(12), alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, backgroundColor: on ? pc : t.soft }}>
              <Txt size={13} weight={600} color={on ? '#FFFFFF' : t.primary}>
                {p}
              </Txt>
              <Txt size={15} weight={700} color={on ? '#FFFFFF' : t.muted}>
                {on ? '✓' : '—'}
              </Txt>
              {on && time != null ? (
                <Txt size={13} color="#CFE0DA" ltr={!h12}>
                  {later ? 'سُجّلت لاحقًا' : formatPrayerTime(new Date(time), undefined, h12)}
                </Txt>
              ) : null}
            </Press>
          );
        })}
      </View>
    </Card>
  );
});

export default function PrayerLog() {
  const { t, pc, r } = useTheme();
  const now = useMinuteClock();
  const prayed = useApp((s) => s.prayed);
  const prayedAt = useApp((s) => s.prayedAt);
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const shownRange = useDeferredValue(range); // the tab responds at once; the days follow

  if (!now) {
    return (
      <Screen gap={14}>
        <BackLink label="الصلاة والأذكار" href="/prayer" />
        <Title>سجل الصلاة</Title>
        <Skeleton height={320} />
      </Screen>
    );
  }

  const days = lastDays(shownRange, now);
  const week = lastDays(7, now);
  const today = dayKey(now);
  const total = LOG_PRAYERS.length;
  const stats = [
    { label: 'اليوم', value: `${doneOn(prayed, today)}/${total}` },
    { label: 'آخر 7 أيام', value: `${doneOver(prayed, week)}/${total * 7}` },
    { label: 'أيام مكتملة متتالية', value: String(fullDayStreak(prayed, now)) },
  ];

  return (
    <Screen gap={14}>
      <BackLink label="الصلاة والأذكار" href="/prayer" />
      <Title>سجل الصلاة</Title>
      <Lead size={15}>كل صلاة تضع عليها ✓ تُسجَّل هنا مع وقت تسجيلها، وتُحفظ على جهازك وفي حسابك إن كانت المزامنة مفعّلة. اضغط أي صلاة لتصحيح يوم سابق.</Lead>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {stats.map((s) => (
          <Card key={s.label} variant="app" radius={16} pad={12} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <Txt size={20} weight={700} color={t.primary} ltr>
              {s.value}
            </Txt>
            <Txt size={13} color={t.muted} align="center">
              {s.label}
            </Txt>
          </Card>
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
        {RANGES.map((n) => (
          <Press
            key={n}
            onPress={() => setRange(n)}
            label={`آخر ${n} يومًا`}
            accessibilityRole="tab"
            accessibilityState={{ selected: range === n }}
            style={{ flex: 1, minHeight: 40, borderRadius: r(12), alignItems: 'center', justifyContent: 'center', backgroundColor: range === n ? pc : t.soft }}>
            <Txt size={15} weight={600} color={range === n ? '#FFFFFF' : t.primary}>
              {`آخر ${n} يومًا`}
            </Txt>
          </Press>
        ))}
      </View>

      {doneOver(prayed, days) === 0 && <EmptyState>لا صلوات مسجّلة في هذه الفترة بعد. ضع ✓ على الصلاة بعد أدائها في صفحة الصلاة.</EmptyState>}

      {days.map((key) => (
        <DayRow key={key} day={key} isToday={key === today} done={prayed[key]} at={prayedAt[key]} />
      ))}
    </Screen>
  );
}
