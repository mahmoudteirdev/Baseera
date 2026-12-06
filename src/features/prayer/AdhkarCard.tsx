/**
 * بطاقة الذكر التفاعلية — يتيح الضغط على نص الذكر نفسه أو دائرة التكرار زيادة العدّ،
 * والضغط المطوّل إعادة التصفير، مع إبقاء أزرار الدفتر والدليل مستقلة بالأسفل.
 */
import { View } from 'react-native';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { NotebookSaveButton } from '@/components/core/NotebookSaveButton';
import { EvidenceActions, Ring } from '@/components/core/parts';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import type { AdhkarData } from '@/data/content';
import { ICON } from '@/data/structural';
import type { ActivePrayerWindow } from '@/services/prayer';
import { useTheme } from '@/theme/theme';

export type AdhkarDisplayItem = AdhkarData['items'][number] & {
  n: number;
  isDynamicMuawwidhat?: boolean;
};

export interface AdhkarCardProps {
  categoryName: string;
  item: AdhkarDisplayItem;
  index: number;
  prayerWin?: ActivePrayerWindow | null;
  onCount: () => void;
  onReset: () => void;
}

export function AdhkarCard({ categoryName, item, index, prayerWin, onCount, onReset }: AdhkarCardProps) {
  const { t, pc } = useTheme();
  const isDone = item.n >= item.count;
  const current = Math.min(item.n, item.count);
  const pct = Math.min(100, Math.round((current / item.count) * 100));

  return (
    <Card variant="app" style={{ gap: 10 }} pad={14}>
      <Press
        onPress={onCount}
        onLongPress={onReset}
        delayLongPress={300}
        label={
          isDone
            ? `${item.text} — تم إتمام الذكر ${index + 1} (${item.count} مرة). اضغط مطولاً للبدء من جديد.`
            : `${item.text} — عدّ الذكر ${index + 1}: ${current} من ${item.count}`
        }
        accessibilityRole="button"
        style={{ gap: 10, paddingTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt font="display" size={20} lh={2}>
              {item.text}
            </Txt>
            {item.isDynamicMuawwidhat && prayerWin ? (
              <Txt size={12} weight={600} color={t.primary}>
                {`التكرار المعتمد الآن بعد صلاة ${prayerWin.prayer}: ${item.count === 3 ? '٣ مرات (تلقائياً للفجر والمغرب)' : 'مرة واحدة (تلقائياً للظهر والعصر والعشاء)'}`}
              </Txt>
            ) : null}
            <Txt size={13} color={t.muted}>
              {item.source}
              {item.ref ? ` · ${item.ref}` : ''}
            </Txt>
          </View>
          <Ring pct={pct} size={72} stroke={6} color={pc} track={t.line}>
            <View
              style={{
                width: 58,
                height: 58,
                borderRadius: 29,
                backgroundColor: isDone ? t.soft : t.card,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 2,
              }}>
              {isDone ? (
                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <Icon d={ICON.check} size={20} color={pc} sw={2.8} />
                  <Txt size={10} weight={700} color={pc} ltr numberOfLines={1}>
                    {item.count}
                  </Txt>
                </View>
              ) : item.count >= 10 ? (
                <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <Txt size={15} weight={700} color={current > 0 ? pc : t.ink} ltr numberOfLines={1}>
                    {current}
                  </Txt>
                  <Txt size={10} weight={600} color={t.muted} ltr numberOfLines={1}>
                    {`/${item.count}`}
                  </Txt>
                </View>
              ) : (
                <Txt size={15} weight={700} color={current > 0 ? pc : t.ink} ltr numberOfLines={1}>
                  {`${current}/${item.count}`}
                </Txt>
              )}
            </View>
          </Ring>
        </View>
        {item.virtue ? (
          <Txt size={14} color={t.goldInk} lh={1.8}>
            {item.virtue}
          </Txt>
        ) : null}
        {item.explain ? (
          <View style={{ backgroundColor: t.soft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
            <Txt size={13} color={t.primary} lh={1.7}>
              <Txt size={13} weight={700} color={t.primary}>
                شرح المسألة:{' '}
              </Txt>
              {item.explain}
            </Txt>
          </View>
        ) : null}
        {item.wajh ? (
          <View style={{ backgroundColor: t.goldSoft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
            <Txt size={13} color={t.goldInk} lh={1.7}>
              <Txt size={13} weight={700} color={t.goldInk}>
                وجه الاستدلال:{' '}
              </Txt>
              {item.wajh}
            </Txt>
          </View>
        ) : null}
      </Press>
      <NotebookSaveButton
        compact
        share
        noteText={`${categoryName}:\n«${item.text}»${item.source ? `\n\n— ${item.source}${item.ref ? ` · ${item.ref}` : ''}` : ''}${item.virtue ? `\nالفضل: ${item.virtue}` : ''}${item.explain ? `\nالشرح: ${item.explain}` : ''}`}
        itemLabel="الذكر"
      />
      <EvidenceActions
        where={`${categoryName} · الذكر ${index + 1}`}
        data={{
          text: item.text,
          source: item.source,
          ref: item.ref,
          wajh: item.wajh,
          explain: item.explain,
          level: item.level ?? 1,
          reviewers: item.reviewers ?? ['هيئة التدقيق العلمي'],
          reviewedAt: item.reviewedAt ?? '1448 هـ',
        }}
      />
    </Card>
  );
}
