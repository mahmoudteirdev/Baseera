/**
 * Component test for Settings independent expandable accordions.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn() }),
  usePathname: () => '/account/settings',
}));

jest.mock('@/data/quran', () => ({
  reciterName: () => 'مشاري راشد العفاسي',
}));

jest.mock('@/services/muadhin', () => ({
  getMuadhinInfo: () => ({ name: 'الشيخ علي أحمد ملا' }),
}));

jest.mock('@/services/notifications', () => ({
  notificationsSupported: true,
}));

jest.mock('@/services/downloads', () => ({
  downloadsSupported: true,
  usedMb: () => '0',
}));

jest.mock('@/services/export', () => ({
  exportData: jest.fn(async () => 'downloaded'),
  wipeLocal: jest.fn(),
}));

jest.mock('@/services/auth', () => ({
  useSession: () => ({ session: null, ready: true }),
  signOut: jest.fn(async () => {}),
  deleteAccount: jest.fn(async () => ({ ok: true })),
}));

jest.mock('@/features/academy/useAcademy', () => ({
  useAcademy: () => ({
    stages: [
      { complete: false, label: 'المرحلة الأولى' },
      { complete: false, label: 'المرحلة الثانية' },
      { complete: false, label: 'المرحلة الثالثة' },
    ],
  }),
}));

jest.mock('@/features/admin/useIsStaff', () => ({
  useStaffRole: () => null,
}));

jest.mock('@/features/prayer/LocationPicker', () => ({
  CityPickerSheet: () => null,
  useLocateAction: () => ({ locate: jest.fn(), busy: false }),
}));

jest.mock('@/features/account/DevicesSheet', () => ({
  DevicesSheet: () => null,
}));

import Settings from '@/app/(tabs)/account/settings/index';
import { useApp } from '@/state/app-store';
import { ThemeProvider } from '@/theme/theme';

const wrap = async (ui: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );

describe('Settings accordions', () => {
  it('toggles sections independently without collapsing already expanded sections above', async () => {
    await wrap(<Settings />);

    // Every section starts closed
    expect(screen.queryByText('خلفية القراءة')).toBeNull();
    await fireEvent.press(screen.getByLabelText('الملف والمظهر · مظهر، خط، قراءة، وصول'));
    expect(screen.getByText('خلفية القراءة')).toBeTruthy();
    expect(screen.queryByText('طريقة الحساب')).toBeNull();
    expect(screen.queryByText('التفسير المعتمد')).toBeNull();

    // Expanding Prayer & Quran keeps Appearance expanded cleanly
    await fireEvent.press(screen.getByLabelText('الصلاة والمواقيت · موقع، طريقة حساب، تنبيهات'));
    expect(screen.getByText('خلفية القراءة')).toBeTruthy();
    expect(screen.getByText('طريقة الحساب')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('القرآن والصوتيات · قارئ، سرعة، تنزيل'));
    expect(screen.getByText('خلفية القراءة')).toBeTruthy();
    expect(screen.getByText('طريقة الحساب')).toBeTruthy();
    expect(screen.getByText('التفسير المعتمد')).toBeTruthy();

    // Collapsing only Prayer keeps Appearance and Quran open
    await fireEvent.press(screen.getByLabelText('الصلاة والمواقيت · موقع، طريقة حساب، تنبيهات'));
    expect(screen.getByText('خلفية القراءة')).toBeTruthy();
    expect(screen.queryByText('طريقة الحساب')).toBeNull();
    expect(screen.getByText('التفسير المعتمد')).toBeTruthy();
  });

  it('shows one daily-lesson switch that turns the reminder fully on or off', async () => {
    useApp.setState({ sv: { nDaily: false } });
    await wrap(<Settings />);
    await fireEvent.press(screen.getByLabelText('التعلّم · هدف يومي، تذكير، تقدّم'));
    await fireEvent.press(screen.getByLabelText('الإشعارات · اختبارات، مواسم، محتوى'));
    expect(screen.queryByText('الدرس اليومي')).toBeNull();
    await fireEvent.press(screen.getByLabelText('تذكير الدرس اليومي'));
    expect(useApp.getState().sv).toMatchObject({ dailyRem: true, nDaily: true });
    await fireEvent.press(screen.getByLabelText('تذكير الدرس اليومي'));
    expect(useApp.getState().sv).toMatchObject({ dailyRem: false, nDaily: false });
  });

  it('hides account actions and shows sync as off while signed out', async () => {
    await wrap(<Settings />);
    await fireEvent.press(screen.getByLabelText('الحساب والأمان · دخول، أمان، أجهزة'));
    expect(screen.queryByText('تسجيل الخروج')).toBeNull();
    expect(screen.queryByText('تغيير كلمة المرور')).toBeNull();
    expect(screen.getByLabelText('المزامنة: بعد تسجيل الدخول')).toBeTruthy();
  });
});
