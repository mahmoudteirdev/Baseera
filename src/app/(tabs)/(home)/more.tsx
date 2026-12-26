/** كل الأقسام — opened from the home screen. */
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { RowGroup } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { RoundBackHeader, Screen, WebGrid } from '@/components/layout/Screen';
import { APP_SECTIONS } from '@/data/sections';

export default function MoreScreen() {
  const router = useRouter();
  return (
    <Screen gap={20} padBottom={32}>
      <RoundBackHeader title="كل الأقسام" href="/" size={24} />
      <WebGrid cols={2} gap={24} align="start">
        {APP_SECTIONS.map((section) => (
          <View key={section.title} style={{ gap: 10 }}>
            <Txt font="display" size={20} weight={700} accessibilityRole="header">
              {section.title}
            </Txt>
            <RowGroup rows={section.items.map((x) => ({ label: x.label, value: x.value, onPress: () => router.navigate(x.href) }))} />
          </View>
        ))}
      </WebGrid>
    </Screen>
  );
}
