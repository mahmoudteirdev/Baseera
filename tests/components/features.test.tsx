/**
 * Component tests for BookCover, AudioCover, PagedBookReader, and MobileAdminDashboard.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
  usePathname: () => '/',
}));

jest.mock('@/services/encyclopedia', () => ({
  getEncyclopediaIndex: jest.fn(async () => ({
    id: 'bidayah',
    title: 'البداية والنهاية',
    shortTitle: 'البداية والنهاية',
    author: 'ابن كثير',
    category: 'التاريخ الإسلامي',
    source: 'دار هجر',
    edition: '١',
    totalVolumes: 2,
    totalChapters: 2,
    totalPages: 200,
    volumes: [
      { volume: 1, title: 'المجلد الأول', pageCount: 100, chaptersCount: 1, sizeKb: 100, firstChapter: 'خلق العرش' },
      { volume: 2, title: 'المجلد الثاني', pageCount: 100, chaptersCount: 1, sizeKb: 100, firstChapter: 'قصص الأنبياء' },
    ],
  })),
  getVolumeChunk: jest.fn(async () => ({
    volume: 1,
    title: 'المجلد الأول',
    pageCount: 100,
    chaptersCount: 2,
    chapters: [
      { title: 'مقدمة المجلد', page: 1, paragraphs: ['سطر محذوف'] },
      { title: 'باب ما جاء في خلق العرش', page: 2, paragraphs: ['META# skip', 'نص حقيقي من كتاب البداية والنهاية'] },
    ],
  })),
  downloadVolumeOffline: jest.fn(async () => ({ ok: true })),
  volumeDownloadId: (bookId: string, vol: number) => `b:${bookId}:v${vol}`,
}));

jest.mock('@/services/downloads', () => ({
  DOWNLOAD_ERRORS: { full: 'مساحة ممتلئة', network: 'خطأ شبكة' },
  downloadsSupported: true,
  deleteDownload: jest.fn(async () => {}),
}));

const mockSessionState = { session: null as null | { user: { email: string } }, ready: true };
let mockStaffRole: 'admin' | 'scholar' | 'content' | 'mod' | null = null;

jest.mock('@/services/auth', () => ({
  useSession: () => mockSessionState,
  signOut: jest.fn(async () => {}),
}));

jest.mock('@/features/admin/useIsStaff', () => ({
  useStaffRole: () => mockStaffRole,
}));

jest.mock('@/features/admin/Console', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    Console: ({ onExit }: { onExit?: () => void }) => (
      <View>
        <Text>لوحة Console المتقدمة</Text>
        {onExit ? <Text onPress={onExit}>رجوع للجوال</Text> : null}
      </View>
    ),
  };
});

jest.mock('@/services/supabase', () => {
  const mkQuery = (): Record<string, unknown> => {
    const res = { data: [], error: null };
    const q: Record<string, unknown> = {
      select: () => q,
      eq: () => q,
      neq: () => q,
      in: () => q,
      not: () => q,
      order: () => q,
      maybeSingle: async () => ({ data: null, error: null }),
      then: (onFulfilled: (v: typeof res) => unknown) => Promise.resolve(res).then(onFulfilled),
    };
    return q;
  };
  return {
    supabase: {
      from: () => mkQuery(),
      rpc: jest.fn(async () => ({ data: [], error: null })),
    },
  };
});

import { MobileAdminDashboard } from '@/features/admin/MobileAdminDashboard';
import { PagedBookReader } from '@/features/encyclopedia/PagedBookReader';
import { AudioCover } from '@/features/library/AudioCover';
import { BookCover } from '@/features/library/BookCover';
import { HighlightedQuranText } from '@/features/quran/HighlightedQuranText';
import { extractAyahMatchSnippet } from '@/features/quran/search';
import { StarredAyahCard } from '@/features/quran/StarredAyahCard';
import { AdhkarCard } from '@/features/prayer/AdhkarCard';
import { downloadVolumeOffline } from '@/services/encyclopedia';
import Notebook, { splitNoteSource } from '@/app/(tabs)/account/notebook';
import { useApp } from '@/state/app-store';
import type { LibraryItem } from '@/state/content-store';
import { ThemeProvider } from '@/theme/theme';

const wrap = async (ui: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );

describe('BookCover & AudioCover', () => {
  it('renders classical heritage book cover metadata across sizes', async () => {
    await wrap(
      <BookCover
        title="متن العقيدة الطحاوية"
        author="الإمام الطحاوي"
        category="العقيدة"
        size="lg"
      />,
    );
    expect(screen.getAllByText('متن العقيدة الطحاوية').length).toBeGreaterThan(0);
    expect(screen.getByText('الإمام أبو جعفر الطحاوي (ت ٣٢١ هـ)')).toBeTruthy();
    expect(screen.getByText('دار بصيرة للتراث الإسلامي')).toBeTruthy();
  });

  it('renders image cover when coverUrl is given', async () => {
    await wrap(<BookCover title="كتاب مصور" coverUrl="https://example.com/cover.jpg" />);
    expect(screen.getByTestId('book-cover-image')).toBeTruthy();
  });

  it('renders AudioCover vector artwork and playing label', async () => {
    await wrap(
      <AudioCover
        title="شرح كتاب التوحيد"
        author="الشيخ الفوزان"
        category="العقيدة"
        playing
      />,
    );
    expect(screen.getAllByText('شرح كتاب التوحيد').length).toBeGreaterThan(0);
    expect(screen.getByText('الشيخ الفوزان')).toBeTruthy();
    expect(screen.getByText(/درس صوتي/)).toBeTruthy();
  });
});

describe('PagedBookReader', () => {
  const sampleEncyclopedia: LibraryItem = {
    id: 'al-bidayah-wan-nihayah',
    kind: 'book',
    category: 'التاريخ الإسلامي',
    title: 'البداية والنهاية',
    author: 'الحافظ ابن كثير',
    source: 'دار هجر',
    pages: 13078,
    size_mb: 21.5,
    paged: true,
    audio_url: null,
    chapters: [],
    indexUrl: 'https://example.com/encyclopedia/bidayah/index.json',
  };

  it('loads volume chunk, filters META lines, and supports offline volume download', async () => {
    await wrap(<PagedBookReader item={sampleEncyclopedia} />);

    await waitFor(() => {
      expect(screen.getAllByText('باب ما جاء في خلق العرش').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('نص حقيقي من كتاب البداية والنهاية')).toBeTruthy();
    expect(screen.queryByText('META# skip')).toBeNull();
    expect(screen.queryByText('سطر محذوف')).toBeNull();

    const dlBtn = screen.getByLabelText('تنزيل المجلد');
    await fireEvent.press(dlBtn);
    await waitFor(() => {
      expect(downloadVolumeOffline).toHaveBeenCalledWith(
        1,
        'al-bidayah-wan-nihayah',
        'البداية والنهاية',
        'https://example.com/encyclopedia/bidayah',
        100,
      );
    });
  });
});

describe('MobileAdminDashboard', () => {
  afterEach(() => {
    mockSessionState.session = null;
    mockStaffRole = null;
  });

  it('shows sign-in gate when signed out', async () => {
    mockSessionState.session = null;
    mockStaffRole = null;
    await wrap(<MobileAdminDashboard />);
    expect(screen.getByText('يجب تسجيل الدخول أولاً')).toBeTruthy();
  });

  it('shows staff restriction when signed in without staff role', async () => {
    mockSessionState.session = { user: { email: 'user@example.com' } };
    mockStaffRole = null;
    await wrap(<MobileAdminDashboard />);
    expect(screen.getByText('الوصول مقصور على الطاقم المعتمد')).toBeTruthy();
  });

  it('opens editor tab, edits book paragraphs, and toggles Console for admin', async () => {
    mockSessionState.session = { user: { email: 'admin@example.com' } };
    mockStaffRole = 'admin';
    await wrap(<MobileAdminDashboard />);

    expect(screen.getByText('مدير عام النظام')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: '✏️ المحرر' }));
    expect(screen.getByText('محرر الكتب والأبواب والفقرات ✏️')).toBeTruthy();

    const editBtns = screen.getAllByRole('button', { name: 'تعديل النص' });
    await fireEvent.press(editBtns[0]);
    expect(screen.getByText('تعديل الكتاب والأبواب ✏️')).toBeTruthy();

    const addChapBtn = screen.getByRole('button', { name: 'إضافة باب' });
    await fireEvent.press(addChapBtn);
    expect(screen.getByText('+ إضافة فقرة جديدة للباب')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'إلغاء' }));

    await fireEvent.press(screen.getByText('⚙️ فتح لوحة المراجعة المتقدمة (13 قسماً · Console)'));
    expect(screen.getByText('لوحة Console المتقدمة')).toBeTruthy();
  });
});

describe('AdhkarCard', () => {
  it('increments when tapping the dhikr text itself or counter ring, resets on long press, and ignores footer actions', async () => {
    const onCount = jest.fn();
    const onReset = jest.fn();
    await wrap(
      <AdhkarCard
        categoryName="أذكار النوم"
        index={0}
        item={{
          id: 'sleep-1',
          text: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي',
          count: 3,
          source: 'صحيح البخاري',
          virtue: 'يقال عند النوم',
          n: 0,
        }}
        onCount={onCount}
        onReset={onReset}
      />,
    );

    await fireEvent.press(screen.getByText('بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي'));
    expect(onCount).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText('0/3'));
    expect(onCount).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByText('+ دفتر الفوائد'));
    await fireEvent.press(screen.getByText('اعرف الدليل'));
    expect(onCount).toHaveBeenCalledTimes(2);

    await fireEvent(screen.getByText('بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي'), 'longPress');
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

describe('HighlightedQuranText', () => {
  it('renders a centered excerpt around the matched words in long ayahs like 5:41', async () => {
    const longAyah =
      '۞ يَٰٓأَيُّهَا ٱلرَّسُولُ لَا يَحْزُنكَ ٱلَّذِينَ يُسَٰرِعُونَ فِى ٱلْكُفْرِ مِنَ ٱلَّذِينَ قَالُوٓا۟ ءَامَنَّا بِأَفْوَٰهِهِمْ وَلَمْ تُؤْمِن قُلُوبُهُمْ ۛ وَمِنَ ٱلَّذِينَ هَادُوا۟ ۛ سَمَّٰعُونَ لِلْكَذِبِ سَمَّٰعُونَ لِقَوْمٍ ءَاخَرِينَ لَمْ يَأْتُوكَ ۖ يُحَرِّفُونَ ٱلْكَلِمَ مِنۢ بَعْدِ مَوَاضِعِهِۦ ۖ يَقُولُونَ إِنْ أُوتِيتُمْ هَٰذَا فَخُذُوهُ وَإِن لَّمْ تُؤْتَوْهُ فَٱحْذَرُوا۟ ۚ وَمَن يُرِدِ ٱللَّهُ فِتْنَتَهُۥ فَلَن تَمْلِكَ لَهُۥ مِنَ ٱللَّهِ شَيْـًٔا ۚ أُو۟لَٰٓئِكَ ٱلَّذِينَ لَمْ يُرِدِ ٱللَّهُ أَن يُطَهِّرَ قُلُوبَهُمْ';
    const snippet = extractAyahMatchSnippet(longAyah, 'ومن يرد الله');
    await wrap(<HighlightedQuranText snippet={snippet} />);
    expect(screen.getByText(/وَمَن يُرِدِ ٱللَّهُ/)).toBeTruthy();
    expect(screen.queryByText(/يَٰٓأَيُّهَا ٱلرَّسُولُ/)).toBeNull();
  });
});

describe('Notebook & StarredAyahCard', () => {
  it('allows adding, editing, pinning, sharing preview, and confirmed deletion in Notebook', async () => {
    useApp.setState({ notes: [] });
    await wrap(<Notebook />);
    expect(screen.getByText(/دفترك فارغ/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('فائدة جديدة'), 'الإخلاص روح العمل\n\n— المصدر: كتاب التوحيد');
    await fireEvent.press(screen.getByText('إضافة'));

    expect(useApp.getState().notes).toHaveLength(1);
    expect(splitNoteSource('الإخلاص روح العمل\n\n— المصدر: كتاب التوحيد')).toEqual({
      body: 'الإخلاص روح العمل',
      source: 'كتاب التوحيد',
    });
    expect(screen.getByText('الإخلاص روح العمل')).toBeTruthy();
    expect(screen.getByText(/المصدر: كتاب التوحيد/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('تعديل الفائدة'));
    await fireEvent.changeText(screen.getByLabelText('نص الفائدة المعدل'), 'الإخلاص أساس قبول العمل الصالح');
    await fireEvent.press(screen.getByText('حفظ التعديل ✓'));
    expect(useApp.getState().notes[0].text).toBe('الإخلاص أساس قبول العمل الصالح');

    await fireEvent.press(screen.getByLabelText('تثبيت الفائدة'));
    expect(useApp.getState().notes[0].pinned).toBe(true);

    // Search without diacritics or punctuation inside Notebook
    await fireEvent.changeText(screen.getByLabelText('بحث في دفتر الفوائد'), 'قبول الصالح');
    expect(screen.getByText(/نتائج البحث: ١ فائدة/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('مسح البحث'));

    await fireEvent.press(screen.getByLabelText('مشاركة أو بطاقة صورة'));
    expect(screen.getByText('مشاركة كبطاقة صورة')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('إغلاق نافذة المشاركة'));

    await fireEvent.press(screen.getByLabelText('حذف الفائدة'));
    expect(screen.getByText('تأكيد حذف الفائدة')).toBeTruthy();
    await fireEvent.press(screen.getByText('نعم، احذف'));
    expect(useApp.getState().notes).toHaveLength(0);
  });

  it('renders full ayah text, Juz/page badge, personal note, and actions in StarredAyahCard', async () => {
    const onOpenReader = jest.fn();
    useApp.setState({
      notes: [],
      starAyahs: { '2:255': { surah: 2, ayah: 255, at: Date.now() } },
      ayahNotes: { '2:255': { color: 'aqeedah', text: 'آية الكرسي أعظم آية في كتاب الله', at: Date.now() } },
    });

    await wrap(
      <StarredAyahCard
        surahNum={2}
        ayahNum={255}
        rawText="ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ"
        onOpenReader={onOpenReader}
      />,
    );

    expect(screen.getByText(/سورة البقرة · الآية ٢٥٥/)).toBeTruthy();
    expect(screen.getByText(/ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ/)).toBeTruthy();
    expect(screen.getByText('آية الكرسي أعظم آية في كتاب الله')).toBeTruthy();

    await fireEvent.press(screen.getByText('+ دفتر الفوائد'));
    expect(useApp.getState().notes).toHaveLength(1);
    expect(useApp.getState().notes[0].category).toBe('قرآن');

    await fireEvent.press(screen.getByText('قراءة وتفسير ⤢'));
    expect(onOpenReader).toHaveBeenCalledWith(2, 255);

    await fireEvent.press(screen.getByLabelText('إزالة نجمة سورة البقرة الآية 255'));
    expect(useApp.getState().starAyahs['2:255']).toBeUndefined();
  });
});
