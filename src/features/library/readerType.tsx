/** Shared typography of the book readers: a naskh face, a narrow column, and verse set in two halves. */
import { View } from 'react-native';

import { Txt } from '@/components/core/Txt';
import { useLayout } from '@/theme/layout';
import { useTheme } from '@/theme/theme';

/** Widest comfortable reading column. */
export const MEASURE = 680;

/** Amiri draws smaller than the interface font at the same size, so book text is set larger. */
export const READING_FS = [20, 23, 27] as const;

/** «صدر * عجز» or «صدر ... عجز» → its two halves (with the verse number, when there is one). */
export function splitVerse(text: string): { n: string; halves: [string, string] } | null {
  const m = /^(?:(\d+)\.\s*)?(.+?)\s+(?:\*|\.\.\.)\s+(.+)$/.exec(text);
  if (!m || m[2].length > 70 || m[3].length > 70 || /\s(?:\*|\.\.\.)\s/.test(m[3])) return null;
  return { n: m[1] ?? '', halves: [m[2], m[3]] };
}

export function BookText({ text, fs, lh }: { text: string; fs: number; lh: number }) {
  const { t } = useTheme();
  const { wide } = useLayout();
  const verse = splitVerse(text);
  if (!verse) {
    return (
      <Txt font="display" size={fs} lh={lh} color={t.ink}>
        {text}
      </Txt>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Txt size={13} lh={(fs * lh) / 13} color={t.muted} style={{ minWidth: 24 }}>
        {verse.n}
      </Txt>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', columnGap: 24 }}>
        <Txt font="display" size={fs} lh={wide ? lh : 1.75} color={t.ink} style={wide ? { flex: 1 } : undefined}>
          {verse.halves[0]}
        </Txt>
        <Txt font="display" size={fs} lh={wide ? lh : 1.75} color={t.ink} align={wide ? undefined : 'left'} style={wide ? { flex: 1 } : undefined}>
          {verse.halves[1]}
        </Txt>
      </View>
    </View>
  );
}
