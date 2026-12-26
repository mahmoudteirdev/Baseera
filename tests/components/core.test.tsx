import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({
    addListener: jest.fn(),
    replace: jest.fn(),
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
    setPlaybackRate: jest.fn(),
  })),
  setAudioModeAsync: jest.fn(async () => {}),
}));

import { MiniAudioBar } from '@/components/audio/MiniAudioBar';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { Button } from '@/components/core/Button';
import { Card } from '@/components/core/Card';
import { Chip } from '@/components/core/Chip';
import { EvidenceBlock } from '@/components/core/EvidenceBlock';
import { GoogleLogo } from '@/components/core/GoogleLogo';
import { LessonRow } from '@/components/core/LessonRow';
import { Ring } from '@/components/core/parts';
import { ProgressBar } from '@/components/core/ProgressBar';
import { Txt } from '@/components/core/Txt';
import { useAudio } from '@/services/audio';
import { ThemeProvider } from '@/theme/theme';

const wrap = async (ui: ReactNode) => render(<ThemeProvider>{ui}</ThemeProvider>);

describe('Button (components/core/Button)', () => {
  it('fires onClick / onPress', async () => {
    const fn = jest.fn();
    await wrap(<Button onClick={fn}>ابدأ رحلتك</Button>);
    await fireEvent.press(screen.getByRole('button', { name: 'ابدأ رحلتك' }));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('does nothing when disabled (locked variant)', async () => {
    const fn = jest.fn();
    await wrap(
      <Button disabled onPress={fn}>
        مقفل
      </Button>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'مقفل' }));
    expect(fn).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'مقفل' })).toBeDisabled();
  });
});

describe('Chip', () => {
  it('exposes selected state', async () => {
    await wrap(<Chip label="الكل" active onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'الكل' })).toBeSelected();
  });
});

describe('Card', () => {
  it('is pressable only when it has a handler', async () => {
    const fn = jest.fn();
    await wrap(
      <Card variant="shadow" onPress={fn} label="بطاقة">
        <Txt>محتوى</Txt>
      </Card>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'بطاقة' }));
    expect(fn).toHaveBeenCalled();
  });
});

describe('EvidenceBlock', () => {
  it('shows the dashed pending slot when there is no text', async () => {
    await wrap(<EvidenceBlock label="آية" text={null} />);
    expect(screen.getByText('موضع آية: يُدرج النص من مصدر موثّق مع رقمه وتخريجه.')).toBeTruthy();
  });
  it('never shows text without a source', async () => {
    await wrap(<EvidenceBlock label="حديث" text="نص" />);
    expect(screen.queryByText('نص')).toBeNull();
  });
  it('shows verified text with its source and reference', async () => {
    await wrap(<EvidenceBlock label="حديث" text="نص موثّق" source="المصدر" reference="رقم 1" />);
    expect(screen.getByText('نص موثّق')).toBeTruthy();
    expect(screen.getByText('المصدر · رقم 1')).toBeTruthy();
  });
});

describe('LessonRow', () => {
  it.each([
    ['done', 'مكتمل'],
    ['current', 'ابدأ'],
    ['locked', 'مقفل'],
  ] as const)('%s is spoken as «%s»', async (state, tag) => {
    await wrap(<LessonRow n={1} title="لماذا نتعلم العقيدة؟" state={state} />);
    expect(screen.getByLabelText(`الدرس 1: لماذا نتعلم العقيدة؟ · ${tag}`)).toBeTruthy();
  });
  it('locked rows are not pressable', async () => {
    const fn = jest.fn();
    await wrap(<LessonRow n={2} title="درس" state="locked" onPress={fn} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('ProgressBar', () => {
  it('clamps to 0–100 and exposes its value', async () => {
    await wrap(<ProgressBar value={140} label="تقدّم" />);
    expect(screen.getByLabelText('تقدّم')).toHaveAccessibilityValue({ now: 100 });
  });
});

describe('Ring (adhkar counter)', () => {
  it('renders progress and inner content without crashing', async () => {
    await wrap(
      <Ring pct={100} color="#0E5A44" track="#E2E8F0">
        <Txt>100</Txt>
      </Ring>,
    );
    expect(screen.getByText('100')).toBeTruthy();
  });
});

describe('GoogleLogo & GoogleSignInButton', () => {
  it('renders the four-color Google logo mark and branded sign-in button in full and icon variants', async () => {
    await wrap(<GoogleLogo size={20} />);
    await wrap(<GoogleSignInButton label="تسجيل الدخول عبر Google" />);
    expect(screen.getByRole('button', { name: 'تسجيل الدخول عبر Google' })).toBeTruthy();
    expect(screen.getByText('تسجيل الدخول عبر Google')).toBeTruthy();

    await wrap(<GoogleSignInButton variant="icon" label="دخول بحساب Google" />);
    expect(screen.getByRole('button', { name: 'دخول بحساب Google' })).toBeTruthy();
  });
});

describe('MiniAudioBar', () => {
  afterEach(() => {
    cleanup();
    useAudio.setState({ queue: [], index: 0, playing: false });
  });

  it('stays hidden when no audio track is loaded', async () => {
    useAudio.setState({ queue: [], index: 0, playing: false });
    const empty = await wrap(<MiniAudioBar />);
    expect(empty.toJSON()).toBeNull();
  });

  it('displays live surah & ayah controls when playing recitation', async () => {
    useAudio.setState({
      queue: [{ id: 'ayah:2:142', title: 'سورة البقرة · الآية 142', artist: 'مشاري راشد العفاسي', uri: 'https://example.com/a.mp3' }],
      index: 0,
      playing: true,
    });
    await wrap(<MiniAudioBar />);
    expect(screen.getByText('سورة البقرة · الآية ١٤٢')).toBeTruthy();
    expect(screen.getByRole('button', { name: /الانتقال إلى سورة البقرة/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إيقاف مؤقت' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إغلاق المشغل' })).toBeTruthy();
  });
});
