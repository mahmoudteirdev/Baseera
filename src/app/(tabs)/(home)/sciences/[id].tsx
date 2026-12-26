/** One science: its lessons and pages, then its books. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/core/Button';
import { EmptyState, RowGroup, Skeleton } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { BackLink, Screen, Title } from '@/components/layout/Screen';
import { SCIENCES } from '@/data/sciences';
import { BookGrid } from '@/features/library/BookGrid';
import { useLibrary } from '@/services/content';
import { useContent } from '@/state/content-store';
import { useTheme } from '@/theme/theme';

export function generateStaticParams() {
  return SCIENCES.map((s) => ({ id: s.id }));
}

export default function ScienceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const science = SCIENCES.find((s) => s.id === id);
  const router = useRouter();
  const { t, r } = useTheme();
  const { items, error, reload } = useLibrary();
  const pending = useContent((s) => s.status === 'idle' || s.status === 'loading');

  if (!science) {
    return (
      <Screen gap={16}>
        <BackLink label="العلوم الشرعية" href="/sciences" />
        <Title>القسم غير موجود</Title>
      </Screen>
    );
  }

  const books = items.filter((x) => x.kind === 'book' && x.category === science.books);
  return (
    <Screen gap={16}>
      <BackLink label="العلوم الشرعية" href="/sciences" />
      <Title>{science.name}</Title>
      {!!science.links.length && <RowGroup rows={science.links.map((l) => ({ label: l.label, onPress: () => router.navigate(l.href) }))} />}
      {books.length ? (
        <>
          <Txt font="display" size={20} weight={700} accessibilityRole="header">
            الكتب
          </Txt>
          <BookGrid books={books} />
        </>
      ) : pending ? (
        <Skeleton height={140} />
      ) : error ? (
        <View style={{ backgroundColor: t.errBg, borderRadius: r(16), padding: 14, gap: 8 }}>
          <Txt size={15} color={t.errInk} lh={1.8}>
            تعذّر تحميل الكتب. تحقّق من الاتصال ثم أعد المحاولة.
          </Txt>
          <Button variant="secondary" onPress={reload} style={{ alignSelf: 'flex-start', borderColor: t.errInk, minHeight: 44 }}>
            <Txt size={15} weight={600} color={t.errInk}>
              إعادة المحاولة
            </Txt>
          </Button>
        </View>
      ) : science.links.length ? null : (
        <EmptyState>لم يُنشر كتاب في هذا القسم بعد.</EmptyState>
      )}
    </Screen>
  );
}
