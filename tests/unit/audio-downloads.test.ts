/** Audio queue defaults and library downloads: repeat never leaks, double taps, open targets. */
import { playQueue, setRepeat, useAudio } from '@/services/audio';
import { downloadFile, downloadHref } from '@/services/downloads';
import { useApp } from '@/state/app-store';

jest.mock('@/data/quran', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pages = require('@/data/quran/pages');
  const meta = require('@/data/quran/meta.json');
  return { ...pages, SURAHS: meta.sura, surah: (n: number) => meta.sura[n - 1] };
});
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => {}),
  createAudioPlayer: jest.fn(() => ({ addListener: jest.fn(), replace: jest.fn(), play: jest.fn(), pause: jest.fn(), setPlaybackRate: jest.fn(), setActiveForLockScreen: jest.fn() })),
}));
const mockDownload = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///doc' },
  Directory: class {
    create() {}
  },
  File: class {
    static downloadFileAsync(...args: unknown[]): unknown {
      return mockDownload(...args);
    }
  },
}));

const track = (id: string) => ({ id, title: id, uri: `https://media.test/${id}.mp3` });

test('an ayah repeat does not carry over to the next recording', () => {
  playQueue([track('ayah:1:1')], 0, { repeat: 1 });
  setRepeat(0);
  playQueue([track('lib:lecture')]);
  expect(useAudio.getState().repeat).toBe(1);
  expect(useAudio.getState().repeatLeft).toBe(1);
});

test('two taps on download keep one saved entry', async () => {
  useApp.setState({ downloads: [] });
  mockDownload.mockImplementation(async () => {
    await new Promise((r) => setTimeout(r, 10));
    return { size: 2e6, uri: 'file:///doc/library/a_x' };
  });
  const run = () => downloadFile('a:x', 'https://media.test/x.mp3', 'درس', 'صوت', 1);
  const results = await Promise.all([run(), run()]);
  expect(results).toEqual([{ ok: true }, { ok: true }]);
  expect(mockDownload).toHaveBeenCalledTimes(1);
  expect(useApp.getState().downloads.map((d) => d.id)).toEqual(['a:x']);
  await run();
  expect(useApp.getState().downloads).toHaveLength(1);
});

test('every download kind opens its own screen', () => {
  expect(downloadHref('q:Husary_128kbps:2')).toEqual({ pathname: '/reader/[surah]', params: { surah: '2' } });
  expect(downloadHref('j:Husary_128kbps:2')).toEqual({ pathname: '/reader/[surah]', params: { surah: '2', ayah: '142' } });
  expect(downloadHref('b:al-bidayah-wan-nihayah:v3')).toEqual({ pathname: '/book/[id]', params: { id: 'al-bidayah-wan-nihayah' } });
  expect(downloadHref('a:x')).toEqual({ pathname: '/player/[id]', params: { id: 'x' } });
});
