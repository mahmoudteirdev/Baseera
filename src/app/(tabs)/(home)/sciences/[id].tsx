/** One science: its lessons and pages, then its books. */
import { useLocalSearchParams, useRouter } from 'expo-router';

import { RowGroup } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { BackLink, Screen, Title } from '@/components/layout/Screen';
import { SCIENCES } from '@/data/sciences';
import { BookGrid } from '@/features/library/BookGrid';
import { useLibrary } from '@/services/content';

export function generateStaticParams() {
  return SCIENCES.map((s) => ({ id: s.id }));
}

export default function ScienceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const science = SCIENCES.find((s) => s.id === id) ?? SCIENCES[0];
  const router = useRouter();
  const { items } = useLibrary();
  const books = items.filter((x) => x.kind === 'book' && x.category === science.books);
  return (
    <Screen gap={16}>
      <BackLink label="العلوم الشرعية" href="/sciences" />
      <Title>{science.name}</Title>
      {!!science.links.length && <RowGroup rows={science.links.map((l) => ({ label: l.label, onPress: () => router.navigate(l.href) }))} />}
      {!!books.length && (
        <>
          <Txt font="display" size={20} weight={700} accessibilityRole="header">
            الكتب
          </Txt>
          <BookGrid books={books} />
        </>
      )}
    </Screen>
  );
}
