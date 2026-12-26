/** A failed encyclopedia index must keep the saved reading position and offer a retry. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockIndex = jest.fn();
const mockVolume = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn() }),
  usePathname: () => '/',
}));
jest.mock('@/services/encyclopedia', () => ({
  getEncyclopediaIndex: () => mockIndex(),
  getVolumeChunk: (v: number) => mockVolume(v),
  downloadVolumeOffline: jest.fn(),
  volumeDownloadId: (id: string, v: number) => `b:${id}:v${v}`,
}));

import { PagedBookReader } from '@/features/encyclopedia/PagedBookReader';
import { useApp } from '@/state/app-store';
import type { LibraryItem } from '@/state/content-store';
import { ThemeProvider } from '@/theme/theme';

const KEY = 'baseerah_encyclopedia_pos_enc';
const item: LibraryItem = { id: 'enc', kind: 'book', category: 'التاريخ الإسلامي', title: 'موسوعة', author: '', source: '', chapters: [], paged: true } as unknown as LibraryItem;
const index = { totalVolumes: 9, totalPages: 900, volumes: Array.from({ length: 9 }, (_, i) => ({ volume: i + 1, title: `مجلد ${i + 1}`, pageCount: 100, chaptersCount: 1, sizeKb: 1 })) };
const open = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>
        <PagedBookReader item={item} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  useApp.setState({ lastBook: null });
  await AsyncStorage.setItem(KEY, JSON.stringify({ vol: 7, chapterIndex: 0 }));
  mockVolume.mockImplementation(async (v: number) => ({ volume: v, title: '', pageCount: 1, chaptersCount: 1, chapters: [{ title: `باب المجلد ${v}`, page: 3, paragraphs: ['نص الباب هنا'] }] }));
});

it('does not overwrite the saved position while the index is still loading', async () => {
  mockIndex.mockReturnValue(new Promise(() => {}));
  await open();
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).vol).toBe(7);
  expect(useApp.getState().lastBook).toBeNull();
  expect(mockVolume).not.toHaveBeenCalled();
});

it('keeps the volume when the index fails, and retry brings the volume list back', async () => {
  mockIndex.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(index);
  await open();
  expect(await screen.findByText(/تعذّر تحميل قائمة المجلدات/)).toBeTruthy();
  expect(mockVolume.mock.calls.every(([v]) => v === 7)).toBe(true);
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).vol).toBe(7);
  await fireEvent.press(screen.getByText('إعادة المحاولة'));
  await waitFor(() => expect(screen.getByText(/مجلد 7 من 9/)).toBeTruthy());
  expect(screen.queryByText(/تعذّر تحميل/)).toBeNull();
});

it('shows a retry when the volume itself fails', async () => {
  mockIndex.mockResolvedValue(index);
  mockVolume.mockRejectedValueOnce(new Error('offline'));
  await open();
  expect(await screen.findByText(/تعذّر تحميل المجلد 7/)).toBeTruthy();
  expect(screen.queryByText(/باب 1 من/)).toBeNull();
  await fireEvent.press(screen.getByText('التالي ›'));
  expect(mockVolume).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('إعادة المحاولة'));
  await waitFor(() => expect(screen.queryByText(/تعذّر تحميل/)).toBeNull());
  expect(mockVolume).toHaveBeenCalledTimes(2);
  // The library card shows the printed page of the chapter, not its position in the list.
  expect(useApp.getState().lastBook).toEqual({ id: 'enc', title: 'موسوعة (م 7)', page: 3 });
});
