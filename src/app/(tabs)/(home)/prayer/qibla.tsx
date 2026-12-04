/** قبلة الصلاة — البوصلة الواقعية المكبرة والخريطة التفاعلية (تحميل كسول للخريطة). */
import { lazy, Suspense, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Segmented } from '@/components/core/parts';
import { RoundBackHeader, Screen } from '@/components/layout/Screen';
import { RealisticQiblaCompass } from '@/features/qibla/RealisticQiblaCompass';
import { useTheme } from '@/theme/theme';

const LazyQiblaMap = lazy(() => import('@/features/qibla/QiblaMap').then((m) => ({ default: m.QiblaMap })));

type QiblaTab = 'compass' | 'map';

export default function QiblaScreen() {
  const { pc } = useTheme();
  const [tab, setTab] = useState<QiblaTab>('compass');

  return (
    <Screen gap={16}>
      <RoundBackHeader title="قبلة الصلاة المشرّفة" href="/prayer" size={26} />

      <Segmented<QiblaTab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'compass', label: 'البوصلة الواقعية' },
          { value: 'map', label: 'الخريطة التفاعلية' },
        ]}
      />

      {tab === 'compass' ? (
        <View style={{ paddingTop: 8 }}>
          <RealisticQiblaCompass size={310} />
        </View>
      ) : (
        <Suspense
          fallback={
            <View style={{ paddingVertical: 64, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={pc} />
            </View>
          }>
          <LazyQiblaMap />
        </Suspense>
      )}
    </Screen>
  );
}
