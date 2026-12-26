/** Books as a shelf of covers: the cover is the entry, so readers see the titles without opening folders. */
import { useRouter } from 'expo-router';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';

import { Txt } from '@/components/core/Txt';
import { BookCover } from '@/features/library/BookCover';
import type { LibraryItem } from '@/services/content';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

const GAP = 16;

/** «الإمام محيي الدين … (ت 676 هـ)» → without the death date; «(كاملة …)» notes drop from titles the same way. */
export const withoutNote = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').trim() || s;

export function BookGrid({ books }: { books: LibraryItem[] }) {
  const { width, colW, isWebWide } = useLayout();
  const { t, reduceMotion } = useTheme();
  const router = useRouter();
  const avail = Math.min(colW, width) - 2 * (isWebWide ? 32 : 20);
  const cols = Math.max(2, Math.floor((avail + GAP) / ((isWebWide ? 150 : 98) + GAP)));
  const w = Math.floor((avail - GAP * (cols - 1)) / cols);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 24 }}>
      {books.map((b) => (
        <Pressable key={b.id} onPress={() => router.push(`/book/${b.id}`)} accessibilityRole="button" accessibilityLabel={b.title} style={{ width: w, gap: 10 }}>
          {({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => (
            <>
              <BookCover
                title={b.title}
                author={b.author}
                category={b.category}
                source={b.source}
                size={w < 140 ? 'md' : 'lg'}
                width={w}
                height={Math.round(w * 1.42)}
                style={[
                  { opacity: pressed ? 0.85 : 1 },
                  Platform.OS === 'web' && !reduceMotion
                    ? ({ transitionProperty: 'transform', transitionDuration: '180ms', transform: [{ translateY: hovered ? -4 : 0 }] } as unknown as ViewStyle)
                    : null,
                ]}
              />
              <View style={{ gap: 2 }}>
                <Txt size={15} weight={600} lh={1.5} numberOfLines={2}>
                  {withoutNote(b.title)}
                </Txt>
                {b.author ? (
                  <Txt size={13} color={t.muted} lh={1.5} numberOfLines={1}>
                    {withoutNote(b.author)}
                  </Txt>
                ) : null}
              </View>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}
