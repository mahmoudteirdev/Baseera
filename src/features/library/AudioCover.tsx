/** Recording artwork: the category's folder colour, lattice and level bars. The title sits below it on the screen. */
import { View } from 'react-native';

import { Icon } from '@/components/core/Icon';
import { Lattice } from '@/components/layout/Ornament';
import { artOf } from '@/features/library/FolderCover';
import { useTheme } from '@/theme/theme';

const BARS = [14, 24, 34, 20, 40, 28, 18, 32, 22, 14];

export function AudioCover({ category, playing = false }: { category: string; playing?: boolean }) {
  const { gc, r } = useTheme();
  const art = artOf(category);
  return (
    <View testID="audio-cover" style={{ height: 200, borderRadius: r(26), backgroundColor: art.color, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      <Lattice opacity={0.16} spacing={22} />
      <Icon d={art.icon} size={64} color={gc} sw={1.4} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 40 }}>
        {BARS.map((h, i) => (
          <View key={i} style={{ width: 3.5, height: playing ? h : 8, borderRadius: 2, backgroundColor: gc, opacity: playing ? 0.9 : 0.5 }} />
        ))}
      </View>
    </View>
  );
}
