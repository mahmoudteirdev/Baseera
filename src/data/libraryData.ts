/**
 * Classical Islamic Library Textbooks (أمهات كتب التراث المقررة).
 * Complete, in-depth authentic texts according to the Sunni curriculum.
 *
 * NOTE: Books are loaded dynamically from Supabase over the internet (published_content)
 * and cached in AsyncStorage at runtime. The local bundle contains NO hardcoded books
 * to keep the application download size minimal and lightweight.
 */
import { Platform } from 'react-native';

import type { LibraryItem } from '@/state/content-store';

export const DEFAULT_LIBRARY: LibraryItem[] = [
  {
    id: 'al-bidayah-wan-nihayah',
    kind: 'book',
    category: 'التاريخ الإسلامي',
    title: 'البداية والنهاية',
    author: 'الحافظ عماد الدين إسماعيل بن كثير (ت 774هـ)',
    source: 'دار هجر — تحقيق د. عبد الله بن عبد المحسن التركي',
    pages: 13078,
    size_mb: 21.5,
    paged: true,
    audio_url: null,
    chapters: [],
    indexUrl: 'https://yxqdquynlgfbxyultsux.supabase.co/storage/v1/object/public/apks/encyclopedia/bidayah/index.json',
  },
];

const hosted = (id: string) => `${Platform.OS === 'web' ? '' : 'https://baseera-app.vercel.app'}/books/${id}/index.json`;

/**
 * Books whose text is served with the website (`public/books`, built by tools/build-openiti-books.py)
 * instead of the database. A published book with the same id replaces the one here.
 */
export const HOSTED_BOOKS: LibraryItem[] = [
  {
    id: 'maqalat-al-islamiyyin',
    kind: 'book',
    category: 'الفرق',
    title: 'مقالات الإسلاميين واختلاف المصلين',
    author: 'أبو الحسن الأشعري (ت 324هـ)',
    source: 'دار فرانز شتاينر، فيسبادن — تصحيح هلموت ريتر',
    pages: 611,
    size_mb: 0.9,
    paged: true,
    audio_url: null,
    chapters: [],
    indexUrl: hosted('maqalat-al-islamiyyin'),
  },
  {
    id: 'al-manar-al-munif',
    kind: 'book',
    category: 'أحاديث منتشرة لا تصح',
    title: 'المنار المنيف في الصحيح والضعيف',
    author: 'ابن قيم الجوزية (ت 751هـ)',
    source: 'مكتب المطبوعات الإسلامية، حلب — تحقيق عبد الفتاح أبو غدة',
    pages: 137,
    size_mb: 0.1,
    paged: true,
    audio_url: null,
    chapters: [],
    indexUrl: hosted('al-manar-al-munif'),
  },
];
