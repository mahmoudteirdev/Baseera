/** Sections by science. Each one gathers what the app already has: its book folder, lessons and pages. */
import type { Href } from 'expo-router';

import type { BOOK_CATEGORIES } from '@/data/structural';

export interface Science {
  id: string;
  name: string;
  /** Library folder whose books belong here. */
  books: (typeof BOOK_CATEGORIES)[number];
  links: { label: string; href: Href }[];
  /** Has nothing to open until a book is published in its folder; named under «تحت الإعداد» until then. */
  awaitsBook?: true;
}

export const SCIENCES: Science[] = [
  {
    id: 'tafsir',
    name: 'التفسير',
    books: 'التفسير',
    links: [
      { label: 'دروس القرآن والتفسير', href: '/academy/subject/tafsir' },
      { label: 'مفردات القرآن', href: '/quran/vocab' },
    ],
  },
  {
    id: 'quran',
    name: 'التجويد وعلوم القرآن',
    books: 'التجويد وعلوم القرآن',
    links: [{ label: 'أحكام التجويد', href: '/quran/tajweed' }],
  },
  {
    id: 'hadith',
    name: 'الحديث',
    books: 'الحديث',
    links: [{ label: 'دروس الحديث النبوي', href: '/academy/subject/hadith' }],
  },
  {
    id: 'aqeedah',
    name: 'العقيدة',
    books: 'العقيدة',
    links: [
      { label: 'دروس العقيدة والتوحيد', href: '/academy/subject/aqeedah' },
      { label: 'بوابات التوحيد واليقين', href: '/tawheed' },
      { label: 'أسماء الله الحسنى', href: '/names' },
    ],
  },
  {
    id: 'fiqh',
    name: 'الفقه',
    books: 'الفقه',
    links: [
      { label: 'دروس الفقه والعبادات', href: '/academy/subject/fiqh' },
      { label: 'الموسوعة الفقهية', href: '/sharia' },
    ],
  },
  { id: 'usul', name: 'أصول الفقه والقواعد الفقهية', books: 'أصول الفقه', links: [] },
  {
    id: 'akhlaq',
    name: 'الأخلاق والآداب',
    books: 'الرقائق والآداب',
    links: [
      { label: 'دروس الأخلاق والتزكية', href: '/academy/subject/tazkiyah' },
      { label: 'السنن اليومية', href: '/sunan' },
    ],
  },
  {
    id: 'seerah',
    name: 'السيرة النبوية',
    books: 'السيرة',
    links: [{ label: 'دروس السيرة النبوية', href: '/academy/subject/seerah' }],
  },
  {
    id: 'history',
    name: 'التاريخ الإسلامي',
    books: 'التاريخ الإسلامي',
    links: [{ label: 'قصص الأنبياء والصحابة', href: '/stories' }],
  },
  { id: 'arabic', name: 'اللغة العربية', books: 'اللغة العربية', links: [] },
  { id: 'firaq', name: 'الفرق', books: 'الفرق', links: [], awaitsBook: true },
  { id: 'weak-hadith', name: 'أحاديث منتشرة لا تصح', books: 'أحاديث منتشرة لا تصح', links: [], awaitsBook: true },
  { id: 'religions', name: 'الأديان', books: 'الأديان', links: [], awaitsBook: true },
];
