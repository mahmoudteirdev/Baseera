import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/core/Icon';
import { PlayGlyph } from '@/components/core/PlayGlyph';
import { Press } from '@/components/core/Press';
import { Txt } from '@/components/core/Txt';
import { ICON } from '@/data/structural';
import quranMeta from '@/data/quran/meta.json';
import { toArabicDigits } from '@/data/quran/pages';
import { stop, toggle, useAudio } from '@/services/audio';
import { useTheme } from '@/theme/theme';

const SURAHS = quranMeta.sura as { n: number; name: string }[];

/** Compact live audio bar above the tab bar so users can jump straight back to the playing ayah or lesson. */
export function MiniAudioBar() {
  const router = useRouter();
  const { t, gc, r } = useTheme();
  const track = useAudio((s) => s.queue[s.index]);
  const playing = useAudio((s) => s.playing);

  if (!track) return null;

  let title = track.title;
  let subtitle = track.artist ?? 'جارٍ التشغيل';
  let onOpen: (() => void) | null = null;

  if (track.id.startsWith('ayah:')) {
    const parts = track.id.split(':');
    const surahNum = Number(parts[1]) || 0;
    const ayahNum = Number(parts[2]) || 0;
    if (surahNum >= 1 && surahNum <= 114 && ayahNum >= 1) {
      const sName = SURAHS[surahNum - 1]?.name ?? '';
      title = `${sName ? `سورة ${sName}` : track.album || 'القرآن الكريم'} · الآية ${toArabicDigits(ayahNum)}`;
      subtitle = `${track.artist ? `${track.artist} · ` : ''}اضغط للعودة لموضع التلاوة ⤢`;
      onOpen = () =>
        router.push({
          pathname: '/reader/[surah]',
          params: { surah: String(surahNum), ayah: String(ayahNum) },
        });
    }
  } else if (track.id.startsWith('lesson:')) {
    const code = track.id.slice('lesson:'.length);
    if (code) {
      subtitle = 'درس صوتي · اضغط للعودة ⤢';
      onOpen = () => router.push({ pathname: '/academy/lesson/[code]', params: { code } });
    }
  } else if (track.id.startsWith('lib:')) {
    const id = track.id.slice('lib:'.length);
    onOpen = () => router.push({ pathname: '/player/[id]', params: { id } });
  }

  return (
    <View
      style={{
        backgroundColor: t.card,
        borderTopWidth: 1,
        borderColor: gc,
        paddingHorizontal: 14,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}>
      <Press
        onPress={onOpen ?? (() => void toggle())}
        accessibilityRole="button"
        label={onOpen ? `الانتقال إلى ${title}` : title}
        style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: r(10),
            backgroundColor: t.goldSoft,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
          <Icon d={ICON.headphones} size={17} color={t.goldInk} sw={2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={14} weight={700} color={t.ink} numberOfLines={1}>
            {title}
          </Txt>
          <Txt size={12} color={t.primary} numberOfLines={1}>
            {subtitle}
          </Txt>
        </View>
      </Press>
      <Press
        onPress={() => void toggle()}
        accessibilityRole="button"
        label={playing ? 'إيقاف مؤقت' : 'استئناف'}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: t.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <PlayGlyph playing={playing} size={13} color={t.onPrimary} />
      </Press>
      <Press
        onPress={() => void stop()}
        accessibilityRole="button"
        label="إغلاق المشغل"
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: t.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Icon d={ICON.close} size={15} color={t.muted} sw={2.2} />
      </Press>
    </View>
  );
}
