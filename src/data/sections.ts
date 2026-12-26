/** The app's sections, shared by «كل الأقسام» and the «المزيد» tab. */
import type { Href } from 'expo-router';

import { NAMES_OF_ALLAH_COUNT } from '@/data/structural';

export const APP_SECTIONS: { title: string; items: { label: string; href: Href; value?: string }[] }[] = [
  {
    title: 'العقيدة',
    items: [
      { label: 'بوابات التوحيد واليقين', href: '/tawheed', value: '7 بوابات' },
      { label: 'بصائر التوحيد في القرآن', href: '/quran/tawheed-verses', value: '138 آية' },
      { label: 'أسماء الله الحسنى', href: '/names', value: `${NAMES_OF_ALLAH_COUNT} أسماء` },
    ],
  },
  {
    title: 'القرآن',
    items: [
      { label: 'ختمة القرآن', href: '/quran/khatmah' },
      { label: 'مفردات القرآن', href: '/quran/vocab' },
      { label: 'أحكام التجويد', href: '/quran/tajweed' },
    ],
  },
  {
    title: 'الصلاة والأذكار',
    items: [
      { label: 'مواقيت الصلاة والأذكار', href: '/prayer' },
      { label: 'القبلة', href: '/prayer/qibla' },
      { label: 'الأدعية', href: '/duas' },
      { label: 'المسبحة', href: '/tasbeeh' },
      { label: 'السنن اليومية', href: '/sunan' },
      { label: 'التقويم الهجري', href: '/hijri' },
      { label: 'الكعبة المشرّفة', href: '/prayer/kaaba' },
    ],
  },
  {
    title: 'المراجع',
    items: [
      { label: 'العلوم الشرعية', href: '/sciences' },
      { label: 'الموسوعة الفقهية', href: '/sharia' },
      { label: 'معجم المصطلحات الشرعية', href: '/terms' },
      { label: 'قصص الأنبياء والصحابة', href: '/stories' },
      { label: 'أقوال العلماء', href: '/quotes' },
      { label: 'دليل الاستخدام', href: '/guide' },
    ],
  },
  {
    title: 'متابعتي',
    items: [
      { label: 'خطتك اليوم', href: '/plan' },
      { label: 'المراجعة', href: '/review' },
      { label: 'الإحصائيات', href: '/stats' },
    ],
  },
];
