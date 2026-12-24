/**
 * بوابة المزيد — Hub for all Islamic daily devotions, spiritual utilities, and knowledge resources.
 * De-clutters the Home screen into a serene, structured Islamic portal.
 */
import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { RowGroup } from '@/components/core/parts';
import { Txt } from '@/components/core/Txt';
import { RoundBackHeader, Screen, WebGrid } from '@/components/layout/Screen';
import { NAMES_OF_ALLAH_COUNT } from '@/data/structural';

interface MoreItem {
  id: string;
  label: string;
  href: Href;
  value?: string;
}

interface MoreSection {
  title: string;
  items: MoreItem[];
}

const SECTIONS: MoreSection[] = [
  {
    title: 'دليل بصيرة وخريطة الطريق',
    items: [
      {
        id: 'guide',
        label: 'كيف تستفيد من تطبيق بصيرة؟',
        href: '/guide' as Href,
      },
    ],
  },
  {
    title: 'العقيدة والتوحيد والمنهج الحق',
    items: [
      {
        id: 'tawheed-gateways',
        label: 'بوابات التوحيد واليقين',
        href: '/tawheed' as Href,
        value: '٧ بوابات',
      },
      {
        id: 'tawheed-verses',
        label: 'بصائر التوحيد في القرآن',
        href: '/quran/tawheed-verses' as Href,
        value: '١٣٨ آية',
      },
      {
        id: 'names',
        label: 'أسماء الله الحسنى الثابتة',
        href: '/names' as Href,
        value: `${NAMES_OF_ALLAH_COUNT} اسمًا`,
      },
    ],
  },
  {
    title: 'العبادات والأذكار اليومية',
    items: [
      {
        id: 'tasbeeh',
        label: 'المسبحة الإلكترونية',
        href: '/tasbeeh' as Href,
      },
      {
        id: 'sunan',
        label: 'السنن النبوية اليومية',
        href: '/sunan' as Href,
      },
      {
        id: 'adhkar',
        label: 'أذكار المسلم الشاملة',
        href: '/prayer' as Href,
      },
      {
        id: 'duas',
        label: 'الأدعية المأثورة الجامعة',
        href: '/duas' as Href,
      },
    ],
  },
  {
    title: 'القرآن الكريم وتدبره',
    items: [
      {
        id: 'khatmah',
        label: 'متابع ختمة القرآن الكريم',
        href: '/quran/khatmah' as Href,
      },
      {
        id: 'vocab',
        label: 'مفردات وغريب القرآن',
        href: '/quran/vocab' as Href,
      },
      {
        id: 'tajweed',
        label: 'أحكام التجويد العملية',
        href: '/quran/tajweed' as Href,
      },
    ],
  },
  {
    title: 'الصلاة والتقويم والمواقيت',
    items: [
      {
        id: 'qibla',
        label: 'بوصلة القبلة ومواقيت الصلاة',
        href: '/prayer' as Href,
      },
      {
        id: 'hijri',
        label: 'التقويم الهجري والمناسبات',
        href: '/hijri' as Href,
      },
    ],
  },
  {
    title: 'المتابعة والإثراء العلمي',
    items: [
      {
        id: 'stats',
        label: 'لوحة الإحصائيات الشاملة',
        href: '/stats' as Href,
      },
      {
        id: 'quotes',
        label: 'أقوال وحكم العلماء',
        href: '/quotes' as Href,
      },
      {
        id: 'sharia',
        label: 'الموسوعة الشرعية',
        href: '/sharia' as Href,
      },
      {
        id: 'stories',
        label: 'قصص الأنبياء والصحابة',
        href: '/stories' as Href,
      },
    ],
  },
];

export default function MoreScreen() {
  const router = useRouter();
  return (
    <Screen gap={20} padBottom={32}>
      <RoundBackHeader title="بوابة العبادات والأقسام" href="/" size={24} />
      <WebGrid cols={2} gap={24} align="start">
        {SECTIONS.map((section) => (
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
