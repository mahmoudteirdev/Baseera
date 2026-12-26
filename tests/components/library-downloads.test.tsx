/** Library downloads tab in the mobile app: real quota, opening an entry, and two-step delete. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();
const mockDelete = jest.fn();
let mockQuota = 500;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn() }),
  useLocalSearchParams: () => ({ tab: 'dl' }),
  usePathname: () => '/library',
}));
jest.mock('@/services/auth', () => ({ useSession: () => ({ session: null, ready: true }) }));
jest.mock('@/services/content', () => ({
  folderId: (k: string, i: number) => `${k}-${i}`,
  useHasAudio: () => false,
  useLibrary: () => ({ items: [], loading: false, error: false, reload: jest.fn() }),
}));
jest.mock('@/services/downloads', () => ({
  downloadsSupported: true,
  activeDownloadQuotaMb: () => mockQuota,
  deleteDownload: (id: string) => mockDelete(id),
  downloadHref: () => '/reader/2',
}));

import Library from '@/app/(tabs)/library/index';
import { useApp } from '@/state/app-store';
import { ThemeProvider } from '@/theme/theme';

const open = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>
        <Library />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  useApp.setState({ downloads: [{ id: 'q:r:2', name: 'سورة البقرة', kind: 'سورة', mb: 120, at: 1 }] });
});

it('shows the limit chosen in settings and hides the empty audio tab', async () => {
  mockQuota = 500;
  await open();
  expect(screen.getByText('120 / 500 MB')).toBeTruthy();
  expect(screen.queryByText('الصوتيات')).toBeNull();
});

it('shows only the used space when there is no limit', async () => {
  mockQuota = Number.POSITIVE_INFINITY;
  await open();
  expect(screen.getByText('120 MB')).toBeTruthy();
});

it('opens an entry, and deletes only after a second tap', async () => {
  await open();
  await fireEvent.press(screen.getByLabelText('فتح سورة البقرة'));
  expect(mockPush).toHaveBeenCalledWith('/reader/2');
  await fireEvent.press(screen.getByLabelText('حذف سورة البقرة'));
  expect(mockDelete).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('تأكيد حذف سورة البقرة'));
  expect(mockDelete).toHaveBeenCalledWith('q:r:2');
});
