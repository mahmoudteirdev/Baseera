/** أقسام العلوم — the app's content by science. */
import { useRouter } from 'expo-router';

import { Card } from '@/components/core/Card';
import { Icon } from '@/components/core/Icon';
import { Txt } from '@/components/core/Txt';
import { BackLink, Note, Screen, Title, WebGrid } from '@/components/layout/Screen';
import { SCIENCES } from '@/data/sciences';
import { ICON } from '@/data/structural';
import { useLibrary } from '@/services/content';
import { useTheme } from '@/theme/theme';

export default function Sciences() {
  const { t } = useTheme();
  const router = useRouter();
  const { items } = useLibrary();
  const open = SCIENCES.filter((s) => !s.awaitsBook || items.some((x) => x.kind === 'book' && x.category === s.books));
  const pending = SCIENCES.filter((s) => !open.includes(s));
  return (
    <Screen gap={14}>
      <BackLink label="كل الأقسام" href="/more" />
      <Title>أقسام العلوم</Title>
      <WebGrid cols={3} tabletCols={2} gap={10}>
        {open.map((s) => (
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
      {!!pending.length && <Note>{`تحت الإعداد: ${pending.map((s) => s.name).join('، ')}.`}</Note>}
    </Screen>
  );
}
