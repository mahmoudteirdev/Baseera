/**
 * Component test verifying Home omits the duplicate theme toggle on wide web (`isWebWide`)
 * while preserving it on phone web and native mobile layouts.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockLayout = {
  width: 1280,
  height: 800,
  wide: true,
  desktop: true,
  isWeb: true,
  isWebWide: true,
  isWebDesktop: true,
  colW: 1240,
};

jest.mock('@/theme/layout', () => ({
  ...jest.requireActual('@/theme/layout'),
  useLayout: () => mockLayout,
}));

jest.mock('expo-router', () => ({
  Redirect: () => null,
  useRouter: () => ({ navigate: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/',
}));

jest.mock('@/features/prayer/usePrayer', () => ({
  usePrayer: () => ({
    now: null,
    loc: { id: 'makkah', label: 'مكة المكرمة', country: 'السعودية', lat: 21.4225, lon: 39.8262, source: 'city' },
    hijriToday: '١ جمادى الأولى ١٤٤٨',
    prayed: {},
    times: [],
    next: undefined,
    prev: undefined,
    hasLocation: true,
  }),
}));

jest.mock('@/features/academy/useAcademy', () => ({
  ...jest.requireActual('@/features/academy/useAcademy'),
  useAcademy: () => ({
    subject: { id: 'aqeedah', name: 'العقيدة', short: 'العقيدة', prefix: 'AQ', icon: '' },
    lessons: [],
    N: 0,
    done: 0,
    states: [],
    cur: undefined,
    curPct: 0,
    stageTotal: 10,
    stagePct: 0,
    totalPassed: 0,
    stage1Complete: false,
    stages: [],
    subjectPct: () => 0,
    planned: () => 1,
    passPct: 80,
    continueLabel: 'عرض المادة',
    continueLesson: jest.fn(),
  }),
}));

import Home from '@/app/(tabs)/(home)/index';
import { useApp } from '@/state/app-store';
import { useContent } from '@/state/content-store';
import { ThemeProvider } from '@/theme/theme';

const wrap = async (ui: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: mockLayout.width, height: mockLayout.height }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );

describe('Home theme toggle deduplication', () => {
  beforeEach(() => {
    useApp.setState({ onboarded: true, dark: false });
    useContent.setState({ quotes: [{ id: 'q1', cat: 'إيمان', text: null, scholar: null, source: null }] });
  });

  afterEach(() => {
    cleanup();
  });

  it('hides the inner Home theme toggle on wide web where the top navbar hosts it', async () => {
    mockLayout = {
      width: 1280,
      height: 800,
      wide: true,
      desktop: true,
      isWeb: true,
      isWebWide: true,
      isWebDesktop: true,
      colW: 1240,
    };
    await wrap(<Home />);

    expect(screen.getByRole('header', { name: 'الرئيسية' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'الوضع الليلي' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'الوضع النهاري' })).toBeNull();
  });

  it('shows and toggles the inner Home theme button on mobile and narrow phone web', async () => {
    mockLayout = {
      width: 390,
      height: 844,
      wide: false,
      desktop: false,
      isWeb: true,
      isWebWide: false,
      isWebDesktop: false,
      colW: 390,
    };
    await wrap(<Home />);

    const toggle = screen.getByRole('button', { name: 'الوضع الليلي' });
    expect(toggle).toBeTruthy();

    await fireEvent.press(toggle);
    expect(useApp.getState().dark).toBe(true);
    expect(screen.getByRole('button', { name: 'الوضع النهاري' })).toBeTruthy();
  });
});
