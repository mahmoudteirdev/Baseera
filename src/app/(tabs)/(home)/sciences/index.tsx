/** العلوم الشرعية — the app's content by science. */
import { useRouter } from 'expo-router';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { Txt } from '@/components/core/Txt';
import { BackLink, Note, Screen, Title, WebGrid } from '@/components/layout/Screen';
import { PENDING_SCIENCES, SCIENCES } from '@/data/sciences';
import { ICON } from '@/data/structural';
import { useTheme } from '@/theme/theme';

export default function Sciences() {
  const { t } = useTheme();
  const router = useRouter();
  return (
    <Screen gap={14}>
      <BackLink label="كل الأقسام" href="/more" />
      <Title>العلوم الشرعية</Title>
      <WebGrid cols={3} tabletCols={2} gap={10}>
        {SCIENCES.map((s) => (
          <Card
            key={s.id}
            variant="app"
            radius={16}
            pad={0}
            onPress={() => router.navigate(`/sciences/${s.id}`)}
            label={s.name}
            style={{ minHeight: 60, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Txt size={18} weight={600} style={{ flex: 1 }}>
              {s.name}
            </Txt>
            <Icon d={ICON.forward} size={18} color={t.muted} sw={2.2} directional />
          </Card>
        ))}
      </WebGrid>
      <Note>{`تحت الإعداد: ${PENDING_SCIENCES.join('، ')}.`}</Note>
    </Screen>
  );
}
