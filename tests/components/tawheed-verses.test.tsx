/**
 * Unit + Component tests for «بصائر التوحيد في القرآن» (`TAWHEED_VERSES` & `TawheedVersesScreen`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/quran/tawheed-verses',
}));

const mockRawQuran = fs.readFileSync(path.resolve(process.cwd(), 'assets/quran/quran-uthmani.txt'), 'utf8');
const mockParsedQuran = mockRawQuran
  .split(/\r?\n/)
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    const p1 = l.indexOf('|');
    const p2 = l.indexOf('|', p1 + 1);
    return l.slice(p2 + 1);
  });

jest.mock('@/data/quran', () => {
  const catalog = jest.requireActual('@/data/quran/catalog');
  const pages = jest.requireActual('@/data/quran/pages');
  return {
    ...catalog,
    ...pages,
    getCachedQuranText: () => mockParsedQuran,
    loadText: jest.fn(async () => mockParsedQuran),
  };
});

import TawheedVersesScreen from '@/app/(tabs)/quran/tawheed-verses';
import { surah } from '@/data/quran';
import { TAWHEED_VERSES } from '@/data/tawheedVersesData';
import { ThemeProvider } from '@/theme/theme';

const wrap = async (ui: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );

describe('TAWHEED_VERSES dataset integrity', () => {
  it('contains 138 unique, valid surah:ayah references matching Tanzil quran-uthmani.txt', () => {
    expect(mockParsedQuran.length).toBe(6236);
    expect(TAWHEED_VERSES.length).toBe(138);

    const seen = new Set<string>();
    const counts = { neg_aff: 0, proofs: 0, qasr: 0, tanzih: 0, refute: 0 };

    for (const entry of TAWHEED_VERSES) {
      expect(seen.has(entry.id)).toBe(false);
      seen.add(entry.id);
      const sMeta = surah(entry.surah);
      expect(entry.ayah).toBeGreaterThanOrEqual(1);
      expect(entry.ayah).toBeLessThanOrEqual(sMeta.ayas);
      expect(mockParsedQuran[sMeta.start + entry.ayah - 1]?.length).toBeGreaterThan(0);
      counts[entry.category]++;
    }

    expect(counts).toEqual({ neg_aff: 86, proofs: 18, qasr: 8, tanzih: 12, refute: 14 });
  });
});

describe('TawheedVersesScreen', () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders categories, filters by axis and search query, and opens the Mushaf reader', async () => {
    await wrap(<TawheedVersesScreen />);

    expect(screen.getByText('بصائر التوحيد في القرآن')).toBeTruthy();
    expect(screen.getByText('الكل · 138 آية')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'البراهين العقلية والفطرية (18)' }));
    await waitFor(() => {
      expect(screen.getByText('البراهين العقلية والفطرية · 18 آية')).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByLabelText('ابحث في بصائر التوحيد في القرآن'), 'التمانع');
    await waitFor(() => {
      expect(screen.getByText('البراهين العقلية والفطرية · 2 آية')).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'اقرأ سورة الإسراء آية 42 في المصحف' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/reader/[surah]',
      params: { surah: '17', ayah: '42' },
    });
  });
});
