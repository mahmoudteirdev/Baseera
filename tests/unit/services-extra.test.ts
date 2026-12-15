/**
 * Unit tests for updater, encyclopedia chunking/offline storage, and book-index stripping.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NativeModules, Platform } from 'react-native';

import { useAppUpdater } from '@/features/updater/useAppUpdater';
import {
  cancelActiveBatchDownload,
  runProtectedDownload,
  useActiveBatchDownload,
} from '@/services/backgroundDownloadBridge';

import {
  activeDownloadQuotaMb,
  cancelDownloadSignal,
  checkDownloadPreflight,
  downloadErrorMessage,
  downloadJuz,
  downloadsSupported,
  estimateAudioDownloadMb,
  localAyahUri,
} from '@/services/downloads';
import {
  searchNotebookNotes,
  searchVersesForPicker,
  splitNoteHighlights,
} from '@/features/notebook/noteSearch';
import { shareText } from '@/services/share';
import { mergeSnapshots, snapshot } from '@/services/sync';
import { INITIAL_STATE, SETTINGS_DEFAULTS, useApp } from '@/state/app-store';
import { stripBookBodies, type LibraryItem } from '@/state/content-store';

// Virtual in-memory file system store for expo-file-system File & Directory mocks
const mockFiles = new Map<string, string>();
let mockFreeBytes = 200 * 1e6;

jest.mock('@/data/quran', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pages = require('@/data/quran/pages');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const meta = require('@/data/quran/meta.json');
  const SURAHS = meta.sura;
  return {
    ...pages,
    SURAHS,
    surah: (n: number) => SURAHS[Math.max(1, Math.min(114, n)) - 1],
  };
});

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.2.5',
  nativeBuildVersion: '9',
}));

jest.mock('expo-intent-launcher', () => ({
  startActivityAsync: jest.fn(async () => ({})),
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(async () => true),
}));

jest.mock('expo-file-system/legacy', () => ({
  getContentUriAsync: jest.fn(async (uri: string) => `content://${uri}`),
}));

jest.mock('expo-file-system', () => {
  class MockDirectory {
    uri: string;
    constructor(...parts: unknown[]) {
      const strs = parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).filter(Boolean);
      this.uri = strs.join('/');
    }
    create() {}
    delete() {}
  }
  class MockFile {
    uri: string;
    constructor(parent: unknown, name: string) {
      const base = typeof parent === 'string' ? parent : (parent as { uri: string }).uri;
      this.uri = `${base}/${name}`;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get size() {
      return (mockFiles.get(this.uri) ?? '').length;
    }
    async text() {
      return mockFiles.get(this.uri) ?? '';
    }
    async write(content: string) {
      mockFiles.set(this.uri, content);
    }
    async move(dest: MockFile) {
      const content = mockFiles.get(this.uri) ?? '';
      mockFiles.set(dest.uri, content);
      mockFiles.delete(this.uri);
      this.uri = dest.uri;
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    static downloadFileAsync = jest.fn(async (_url: string, to: MockFile) => {
      mockFiles.set(to.uri, 'x'.repeat(1024));
      return to;
    });
    static createDownloadTask = jest.fn();
  }
  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: {
      cache: { uri: 'file:///cache' },
      document: { uri: 'file:///doc' },
      availableDiskSpace: () => mockFreeBytes,
    },
  };
});

import {
  checkGitHubReleaseUpdate,
  checkRemoteUpdate,
  cleanupDownloadedApk,
  fetchLatestGitHubRelease,
  formatReleaseNotes,
  GITHUB_RELEASES_API,
  isNewerVersion,
  versionCodeFromSemver,
} from '@/services/updater';
import { downloadVolumeOffline, getEncyclopediaIndex, getVolumeChunk, volumeDownloadId } from '@/services/encyclopedia';
import { cleanBookLine, cleanBookTitle, consolidateChapters, formatChapterBlocks } from '@/utils/bookFormatter';
import {
  extractAyahMatchSnippet,
  filterSurahsByQuery,
  normalizeArabicQuran,
  parseQuickJump,
  searchQuranAyahs,
  splitAyahHighlights,
  warmQuranSearchIndex,
  warmQuranSearchIndexAsync,
} from '@/features/quran/search';
import { displayAyahText, getJuzList } from '@/data/quran/pages';
import { isOfflineCapableRoute, isOnline } from '@/services/network';

beforeEach(() => {
  mockFiles.clear();
  mockFreeBytes = 200 * 1e6;
  useApp.setState({ downloads: [] });
  global.fetch = jest.fn(async () => ({ ok: false, status: 404 })) as unknown as typeof fetch;
  jest.clearAllMocks();
});

describe('updater service (GitHub Releases only)', () => {
  it('compares semver strings accurately and calculates versionCode', () => {
    expect(isNewerVersion('1.4.4', '1.4.3')).toBe(true);
    expect(isNewerVersion('v2.0.0', '1.9.9')).toBe(true);
    expect(isNewerVersion('1.10.0', '1.4.3')).toBe(true);
    expect(isNewerVersion('1.4.3', '1.4.3')).toBe(false);
    expect(isNewerVersion('1.2.5', '1.4.3')).toBe(false);
    expect(versionCodeFromSemver('1.4.3')).toBe(10403);
    expect(versionCodeFromSemver('v1.2.7')).toBe(10207);
  });

  it('fetches newer GitHub Releases APK and strips auto-generated footer notes', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.4.4',
        body: '[mandatory]\n• تحسين نظام التحديث المباشر من GitHub\n**Full Changelog**: https://github.com/mahmoudteirdev/Baseera/compare/v1.4.3...v1.4.4',
        draft: false,
        prerelease: false,
        published_at: '2026-12-05T08:00:00Z',
        assets: [
          {
            name: 'baseera-release.apk',
            browser_download_url: 'https://github.com/mahmoudteirdev/Baseera/releases/download/v1.4.4/baseera-release.apk',
            size: 28000000,
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const ghOnly = await checkGitHubReleaseUpdate();
    expect(ghOnly?.latestVersion).toBe('1.4.4');
    expect(ghOnly?.latestVersionCode).toBe(10404);
    expect(ghOnly?.isMandatory).toBe(true);
    expect(ghOnly?.fileSizeBytes).toBe(28000000);
    expect(ghOnly?.releaseNotes).not.toContain('Full Changelog');

    const remote = await checkRemoteUpdate();
    expect(remote?.latestVersion).toBe('1.4.4');
    expect(remote?.apkUrl).toContain('v1.4.4/baseera-release.apk');
    expect(global.fetch).toHaveBeenCalledWith(GITHUB_RELEASES_API, expect.any(Object));
  });

  it('ignores draft, prerelease, and older GitHub Releases', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v0.9.5',
        body: 'إصدار أقدم',
        draft: false,
        prerelease: false,
        assets: [{ name: 'baseera-release.apk', browser_download_url: 'https://example.com/old.apk' }],
      }),
    })) as unknown as typeof fetch;
    expect(await checkRemoteUpdate()).toBeNull();

    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v9.0.0',
        draft: true,
        prerelease: false,
        assets: [{ name: 'baseera-release.apk', browser_download_url: 'https://example.com/draft.apk' }],
      }),
    })) as unknown as typeof fetch;
    expect(await fetchLatestGitHubRelease()).toBeNull();
  });

  it('falls back to releases/latest redirect when GitHub API hits 403 rate limit', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        url: 'https://github.com/mahmoudteirdev/Baseera/releases/tag/v1.4.5',
      }) as unknown as typeof fetch;

    const upd = await checkRemoteUpdate();
    expect(upd?.latestVersion).toBe('1.4.5');
    expect(upd?.apkUrl).toBe('https://github.com/mahmoudteirdev/Baseera/releases/download/v1.4.5/baseera-release.apk');
    expect(formatReleaseNotes(undefined, '1.4.5')).toContain('v1.4.5');
  });

  it('cleans up cached APK on Android when present', () => {
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    mockFiles.set('file:///cache/baseerah-update.apk', 'binary-apk');
    cleanupDownloadedApk();
    expect(mockFiles.has('file:///cache/baseerah-update.apk')).toBe(false);
    Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
  });

  it('skips remote APK update checks completely on web', async () => {
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    try {
      expect(await checkRemoteUpdate()).toBeNull();
      expect(global.fetch).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
    }
  });
});

describe('encyclopedia service', () => {
  const sampleIndex = {
    id: 'bidayah-test',
    title: 'البداية والنهاية',
    shortTitle: 'البداية والنهاية',
    author: 'ابن كثير',
    category: 'التاريخ الإسلامي',
    source: 'دار هجر',
    edition: 'الأولى',
    totalVolumes: 2,
    totalChapters: 4,
    totalPages: 400,
    volumes: [
      { volume: 1, title: 'المجلد الأول', pageCount: 200, chaptersCount: 2, sizeKb: 120, firstChapter: 'الباب الأول' },
      { volume: 2, title: 'المجلد الثاني', pageCount: 200, chaptersCount: 2, sizeKb: 130, firstChapter: 'الباب الثالث' },
    ],
  };

  const sampleVol1 = {
    volume: 1,
    title: 'المجلد الأول',
    pageCount: 200,
    chaptersCount: 2,
    chapters: [{ title: 'الباب الأول', page: 1, paragraphs: ['نص اختباري من المجلد الأول'] }],
  };

  it('formats volume download IDs deterministically', () => {
    expect(volumeDownloadId('bidayah', 3)).toBe('b:bidayah:v3');
  });

  it('fetches and caches encyclopedia index', async () => {
    const fetchMock = jest.fn(async () => ({ ok: true, json: async () => sampleIndex })) as unknown as typeof fetch;
    global.fetch = fetchMock;

    const first = await getEncyclopediaIndex('https://example.com/bidayah/index.json', 'bidayah-test');
    expect(first.totalVolumes).toBe(2);
    expect(mockFiles.has('file:///cache/bidayah-test_index_v3.json')).toBe(true);

    // Second read comes from memory cache without extra network call
    const second = await getEncyclopediaIndex('https://example.com/bidayah/index.json', 'bidayah-test');
    expect(second.title).toBe('البداية والنهاية');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads persistent document volume before hitting network', async () => {
    mockFiles.set('file:///doc/encyclopedia/bidayah-doc/vol-01.json', JSON.stringify(sampleVol1));
    const fetchMock = jest.fn() as unknown as typeof fetch;
    global.fetch = fetchMock;

    const payload = await getVolumeChunk(1, 'https://example.com/bidayah', 'bidayah-doc');
    expect(payload.chapters[0].title).toBe('الباب الأول');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads volume offline into Paths.document and registers it in app downloads', async () => {
    const fetchMock = jest.fn(async () => ({ ok: true, json: async () => sampleVol1 })) as unknown as typeof fetch;
    global.fetch = fetchMock;

    const res = await downloadVolumeOffline(2, 'bidayah-dl', 'البداية والنهاية', 'https://example.com/bidayah', 500);
    expect(res).toEqual({ ok: true });
    expect(mockFiles.has('file:///doc/encyclopedia/bidayah-dl/vol-02.json')).toBe(true);
    const downloads = useApp.getState().downloads;
    expect(downloads).toHaveLength(1);
    expect(downloads[0].id).toBe('b:bidayah-dl:v2');
  });
});

describe('content-store book index stripping', () => {
  it('strips chapters from books while preserving chapterCount and audio items', () => {
    const sample: LibraryItem[] = [
      {
        id: 'usul-3',
        kind: 'book',
        category: 'العقيدة',
        title: 'الأصول الثلاثة',
        author: 'الشيخ محمد بن عبد الوهاب',
        source: 'دار العاصمة',
        chapters: [
          { title: 'المقدمة', paragraphs: ['اعلم رحمك الله'] },
          { title: 'الأصل الأول', paragraphs: ['معرفة الرب'] },
        ],
        pages: 48,
        audio_url: null,
        size_mb: 0.2,
      },
      {
        id: 'aud-1',
        kind: 'audio',
        category: 'العقيدة',
        title: 'شرح الأصول الثلاثة',
        author: 'الشيخ',
        source: 'بصيرة',
        chapters: [{ title: 'الدرس ١', paragraphs: [] }],
        pages: null,
        audio_url: 'https://example.com/a.mp3',
        size_mb: 5,
      },
    ];

    const stripped = stripBookBodies(sample);
    expect(stripped[0].chapters).toEqual([]);
    expect(stripped[0].chapterCount).toBe(2);
    expect(stripped[1].chapters).toHaveLength(1);
  });
});

describe('bookFormatter', () => {
  it('strips OpenITI markers from titles and text, reflows short lines, and marks headings', () => {
    expect(cleanBookTitle('||| حرف الألف ms0012')).toBe('حرف الألف');
    expect(cleanBookLine('## $$$$ بجير بن ms1467 أبي بجير')).toBe('بجير بن أبي بجير');

    const blocks = formatChapterBlocks(
      [
        'META# should disappear',
        '#####OpenITI# ignore',
        'فصل في صفة خلق العرش',
        'قال الله تعالى: {الرحمن على العرش استوى}،',
        'ms0008 وهو سبحانه العلي الأعلى.',
      ],
      { reflow: true },
    );

    expect(blocks.some((b) => b.kind === 'heading' && b.text === 'فصل في صفة خلق العرش')).toBe(true);
    const body = blocks.find((b) => b.kind === 'body');
    expect(body?.text).toBe('قال الله تعالى: {الرحمن على العرش استوى}، وهو سبحانه العلي الأعلى.');
  });

  it('consolidates repetitive micro-chapters into subheadings under parent chapter', () => {
    const consolidated = consolidateChapters([
      { title: 'ذكر من يدخل الجنة بغير حساب', page: 57, paragraphs: ['فقرة الباب الرئيسي'] },
      { title: 'حديث آخر:', page: 58, paragraphs: ['نص الحديث الثاني'] },
      { title: 'طريق أخرى عنه:', page: 60, paragraphs: ['نص الطريق الثالثة'] },
      { title: 'ذكر تفرق العباد', page: 71, paragraphs: ['بداية باب مستقل'] },
    ]);

    expect(consolidated).toHaveLength(2);
    expect(consolidated[0].title).toBe('ذكر من يدخل الجنة بغير حساب');
    const blocks = formatChapterBlocks(consolidated[0].paragraphs, { reflow: true });
    expect(blocks.filter((b) => b.kind === 'subheading').map((b) => b.text)).toEqual([
      'حديث آخر:',
      'طريق أخرى عنه:',
    ]);
    expect(blocks.some((b) => b.kind === 'body' && b.text.includes('نص الحديث الثاني'))).toBe(true);
  });
});

describe('quran search engine', () => {
  it('normalizes Uthmani script including dagger alef and pauses', () => {
    expect(normalizeArabicQuran('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'strip')).toBe('بسم الله الرحمن الرحيم');
    expect(normalizeArabicQuran('وَأَقِيمُوا۟ ٱلصَّلَوٰةَ وَءَاتُوا۟ ٱلزَّكَوٰةَ', 'alef')).toContain('الصلاه');
    expect(normalizeArabicQuran('ذَٰلِكَ ٱلْكِتَٰبُ', 'alef')).toBe('ذالك الكتاب');
  });

  it('parses Surah:Ayah, Page, and Juz quick-jump syntax', () => {
    expect(parseQuickJump('2:255')).toMatchObject({ kind: 'ayah', surah: 2, ayah: 255 });
    expect(parseQuickJump('٢:٢٥٥')).toMatchObject({ kind: 'ayah', surah: 2, ayah: 255 });
    expect(parseQuickJump('ص 50')).toMatchObject({ kind: 'page', page: 50 });
    expect(parseQuickJump('جزء 30')).toMatchObject({ kind: 'juz', juz: 30, surah: 78 });
    expect(parseQuickJump('بسم الله')).toBeNull();
  });

  it('finds ayahs across mock 6236-slot array ignoring diacritics', () => {
    const fakeQuran = Array<string>(6236).fill('');
    fakeQuran[0] = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    fakeQuran[6] = 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ';
    const hits = searchQuranAyahs(fakeQuran, 'الرحمن الرحيم');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ surah: 1, ayah: 1, page: 1, matchKind: 'exact' });
    expect(hits[0].snippet.parts.some((p) => p.highlight)).toBe(true);
  });

  it('extracts centered highlighted snippet for long ayahs like 5:41 and handles Uthmani orthography accurately across all 6,236 ayahs', async () => {
    const raw = fs.readFileSync(path.resolve(__dirname, '../../assets/quran/quran-uthmani.txt'), 'utf8');
    const fullQuran: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (line && !line.startsWith('#')) {
        const p1 = line.indexOf('|');
        const p2 = line.indexOf('|', p1 + 1);
        fullQuran.push(line.slice(p2 + 1));
      }
    }
    expect(fullQuran).toHaveLength(6236);

    await warmQuranSearchIndexAsync(fullQuran, 1500);
    warmQuranSearchIndex(fullQuran);

    // Core regression from user screenshot: long ayah Al-Ma'idah 5:41
    const yuridHits = searchQuranAyahs(fullQuran, 'ومن يرد الله');
    expect(yuridHits).toHaveLength(1);
    expect(yuridHits[0]).toMatchObject({ surah: 5, ayah: 41, matchKind: 'exact' });
    expect(yuridHits[0].snippet.leadingEllipsis).toBe(true);
    const hlText = yuridHits[0].snippet.parts
      .filter((p) => p.highlight)
      .map((p) => p.text)
      .join(' ');
    expect(hlText).toContain('وَمَن يُرِدِ ٱللَّهُ');

    // Full-ayah split highlights (used in Mushaf/card reader) keeps original length intact
    const fullParts = splitAyahHighlights(yuridHits[0].text, 'ومن يرد الله');
    expect(fullParts.map((p) => p.text).join('')).toBe(yuridHits[0].text);
    expect(fullParts.some((p) => p.highlight && p.text.includes('يُرِدِ ٱللَّهُ'))).toBe(true);

    // Uthmani script coverage
    expect(searchQuranAyahs(fullQuran, 'يا أيها').length).toBeGreaterThan(20);
    expect(searchQuranAyahs(fullQuran, 'السماوات').length).toBeGreaterThan(20);
    expect(searchQuranAyahs(fullQuran, 'داوود')).toHaveLength(16);
    expect(searchQuranAyahs(fullQuran, 'بأفواههم').length).toBeGreaterThanOrEqual(6);
    expect(searchQuranAyahs(fullQuran, 'شيئا').length).toBeGreaterThan(20);
    expect(searchQuranAyahs(fullQuran, 'ننجي المؤمنين')).toHaveLength(1);
    expect(searchQuranAyahs(fullQuran, 'يحيي الموتى')).toHaveLength(2);
    expect(searchQuranAyahs(fullQuran, 'إبراهيم', { surah: 2 }).length).toBeGreaterThanOrEqual(10);

    // Ranking puts exact whole-word matches above inflected substrings
    const singleWordHits = searchQuranAyahs(fullQuran, 'يرد', { limit: 10 });
    expect(singleWordHits[0]).toMatchObject({ surah: 3, ayah: 145 });

    // Multi-word unordered fallback activates only when contiguous phrase hits == 0
    const unorderedHits = searchQuranAyahs(fullQuran, 'يسارعون قلوبهم يطهر');
    expect(unorderedHits.length).toBeGreaterThan(0);
    expect(unorderedHits[0]).toMatchObject({ surah: 5, ayah: 41, matchKind: 'words' });
    expect(extractAyahMatchSnippet(fullQuran[6], 'المغضوب').parts.some((p) => p.highlight)).toBe(true);

    // Fast surah catalog filter
    expect(filterSurahsByQuery('المائدة').map((s) => s.n)).toEqual([5]);
    expect(filterSurahsByQuery('١١٤').map((s) => s.n)).toEqual([114]);
  });

  it('strips inline Basmala prefix on surahs 2..114 including shadda variants (95, 97) while preserving Al-Fatihah', () => {
    expect(displayAyahText(1, 1, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')).toBe('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
    expect(displayAyahText(36, 1, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ يسٓ')).toBe('يسٓ');
    expect(displayAyahText(95, 1, 'بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ وَٱلتِّينِ')).toBe('وَٱلتِّينِ');
    expect(displayAyahText(97, 1, 'بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ إِنَّآ أَنزَلْنَٰهُ')).toBe('إِنَّآ أَنزَلْنَٰهُ');
  });

  it('builds complete 30-Juz index and identifies offline-capable routes accurately', () => {
    const juz = getJuzList();
    expect(juz).toHaveLength(30);
    expect(juz[0]).toMatchObject({ juz: 1, page: 1, surah: 1, ayah: 1 });
    expect(juz[29]).toMatchObject({ juz: 30, page: 582, surah: 78, ayah: 1 });

    expect(isOfflineCapableRoute('/quran')).toBe(true);
    expect(isOfflineCapableRoute('/reader/36')).toBe(true);
    expect(isOfflineCapableRoute('/prayer/adhkar/sabah')).toBe(true);
    expect(isOfflineCapableRoute('/library')).toBe(false);
    expect(isOfflineCapableRoute('/book/usul')).toBe(false);
  });
});

describe('configurable download quota & unlimited default', () => {
  it('defaults to unlimited downloads and enforces custom caps from settings', async () => {
    expect(SETTINGS_DEFAULTS.dlQuota).toBe('بلا حد');
    expect(SETTINGS_DEFAULTS.quranFs).toBe(2);

    useApp.setState({ downloads: [{ id: 's1', name: 'سورة البقرة', kind: 'سورة', mb: 450, uri: 'u1', at: 1 }], sv: {} });
    expect(activeDownloadQuotaMb()).toBe(Infinity);
    expect(await checkDownloadPreflight(1500, true)).toBeNull();

    useApp.getState().setSetting('dlQuota', '500 ميجا');
    expect(activeDownloadQuotaMb()).toBe(500);
    expect(await checkDownloadPreflight(100, true)).toBe('quota');
    expect(downloadErrorMessage('quota')).toContain('500 MB');

    useApp.getState().setSetting('dlQuota', '2 جيجا');
    expect(activeDownloadQuotaMb()).toBe(2048);
    expect(await checkDownloadPreflight(100, true)).toBeNull();
  });

  it('uses navigator.onLine on web so browsers do not show false offline banners', async () => {
    const originalOs = Platform.OS;
    const prevNav = globalThis.navigator;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    try {
      Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
      expect(await isOnline()).toBe(true);
      Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
      expect(await isOnline()).toBe(false);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
      Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    }
  });
});

describe('resilient Juz audio downloader (Husary Juz 1 late-ayah protection)', () => {
  const { File } = jest.requireMock('expo-file-system') as {
    File: { downloadFileAsync: jest.Mock };
  };

  it('estimates reciter-specific sizes and rejects corrupt/empty local files', () => {
    expect(estimateAudioDownloadMb('Husary_128kbps', 148)).toBeGreaterThan(70);
    expect(estimateAudioDownloadMb('Ghamadi_40kbps', 148)).toBeLessThan(15);

    if (!downloadsSupported) return;
    // Empty/corrupt 0-byte or tiny file must not be treated as playable offline audio
    mockFiles.set('file:///doc/audio/Husary_128kbps/2/002140.mp3', '');
    expect(localAyahUri('Husary_128kbps', 2, 140)).toBeNull();

    mockFiles.set('file:///doc/audio/Husary_128kbps/2/002140.mp3', 'x'.repeat(200));
    expect(localAyahUri('Husary_128kbps', 2, 140)).toBeNull();

    mockFiles.set('file:///doc/audio/Husary_128kbps/2/002140.mp3', 'x'.repeat(1024));
    expect(localAyahUri('Husary_128kbps', 2, 140)).toBe('file:///doc/audio/Husary_128kbps/2/002140.mp3');
  });

  it('recovers from transient network drops & truncated files near the end of Husary Juz 1 via .part + idempotent retries', async () => {
    useApp.setState({ downloads: [], sv: {} });
    // Pre-seed ayahs 1..144 as valid files (1..7 Al-Fatihah + 1..137 Al-Baqarah) to verify instant resume
    for (let a = 1; a <= 7; a++) {
      mockFiles.set(`file:///doc/audio/Husary_128kbps/1/001${String(a).padStart(3, '0')}.mp3`, 'x'.repeat(1024));
    }
    for (let a = 1; a <= 137; a++) {
      mockFiles.set(`file:///doc/audio/Husary_128kbps/2/002${String(a).padStart(3, '0')}.mp3`, 'x'.repeat(1024));
    }
    // Leave a broken 0-byte file on 2:140 from a prior crash (would trigger DestinationAlreadyExistsException without idempotent + .part)
    mockFiles.set('file:///doc/audio/Husary_128kbps/2/002140.mp3', '');

    let attempt2141 = 0;
    File.downloadFileAsync.mockImplementation(
      async (url: string, to: { uri: string }, opts?: { idempotent?: boolean; onProgress?: (p: { bytesWritten: number; totalBytes: number }) => void }) => {
        expect(opts?.idempotent).toBe(true);
        expect(to.uri.endsWith('.part')).toBe(true);

        if (url.endsWith('002141.mp3')) {
          attempt2141++;
          if (attempt2141 === 1) {
            throw new Error('socket reset');
          }
          if (attempt2141 === 2) {
            // Simulate truncated body smaller than server Content-Length
            opts?.onProgress?.({ bytesWritten: 600, totalBytes: 5000 });
            mockFiles.set(to.uri, 'x'.repeat(600));
            return to;
          }
        }
        opts?.onProgress?.({ bytesWritten: 2048, totalBytes: 2048 });
        mockFiles.set(to.uri, 'x'.repeat(2048));
        return to;
      },
    );

    jest.useFakeTimers();
    try {
      const progressCalls: number[] = [];
      const promise = downloadJuz('Husary_128kbps', 1, (done) => progressCalls.push(done));
      await jest.advanceTimersByTimeAsync(10_000);
      const res = await promise;

      expect(res).toEqual({ ok: true });
      expect(attempt2141).toBe(3);
      // Instant resume skipped all 144 already-cached files, only downloading 138..141 (plus 2 retries on 2:141)
      expect(File.downloadFileAsync).toHaveBeenCalledTimes(6);
      expect(localAyahUri('Husary_128kbps', 2, 140)).toBe('file:///doc/audio/Husary_128kbps/2/002140.mp3');
      expect(localAyahUri('Husary_128kbps', 2, 141)).toBe('file:///doc/audio/Husary_128kbps/2/002141.mp3');
      // Zero leftover .part files
      expect([...mockFiles.keys()].some((k) => k.endsWith('.part'))).toBe(false);
      expect(progressCalls[progressCalls.length - 1]).toBe(148);
      expect(useApp.getState().downloads.some((d) => d.id === 'j:Husary_128kbps:1')).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('preserves completed ayahs and reports failed ayah & saved count when outage persists across all 4 attempts', async () => {
    useApp.setState({ downloads: [], sv: {} });
    for (let a = 1; a <= 7; a++) {
      mockFiles.set(`file:///doc/audio/Husary_128kbps/1/001${String(a).padStart(3, '0')}.mp3`, 'x'.repeat(1024));
    }
    for (let a = 1; a <= 139; a++) {
      mockFiles.set(`file:///doc/audio/Husary_128kbps/2/002${String(a).padStart(3, '0')}.mp3`, 'x'.repeat(1024));
    }

    File.downloadFileAsync.mockImplementation(async (url: string, to: { uri: string }) => {
      if (url.endsWith('002140.mp3')) throw new Error('offline');
      mockFiles.set(to.uri, 'x'.repeat(2048));
      return to;
    });

    jest.useFakeTimers();
    try {
      const promise = downloadJuz('Husary_128kbps', 1);
      await jest.advanceTimersByTimeAsync(15_000);
      const res = await promise;
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe('network');
        expect(res.failedRef).toEqual({ s: 2, a: 140 });
        expect(res.total).toBe(148);
        expect(res.completed).toBeGreaterThanOrEqual(146);
      }
      // Valid completed file (2:141) was kept cleanly without corrupting 2:140
      expect(localAyahUri('Husary_128kbps', 2, 140)).toBeNull();
      expect([...mockFiles.keys()].some((k) => k.endsWith('.part'))).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels immediately via cancelDownloadSignal', () => {
    const fn = jest.fn();
    const sig = { cancelled: false, listeners: new Set([fn]) };
    cancelDownloadSignal(sig);
    expect(sig.cancelled).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('background protection & audio close control', () => {
  it('tracks protected download progress and supports external cancellation', async () => {
    let cancelled = false;
    const jobPromise = runProtectedDownload(
      {
        id: 'test-dl',
        title: 'سورة البقرة',
        total: 10,
        onCancel: () => {
          cancelled = true;
        },
      },
      async (update) => {
        update(4, 10);
        expect(useActiveBatchDownload.getState().activeJob).toEqual({
          id: 'test-dl',
          title: 'سورة البقرة',
          done: 4,
          total: 10,
        });
        cancelActiveBatchDownload();
        expect(cancelled).toBe(true);
        return { ok: false };
      },
      (r) => r.ok,
    );
    await jobPromise;
    expect(useActiveBatchDownload.getState().activeJob).toBeNull();
  });

  it('syncs native DownloadManager progress & ready state across background transitions', async () => {
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const mockUpdater = {
      startApkDownload: jest.fn(async () => 42),
      getDownloadStatus: jest.fn(async () => ({
        downloadId: 42,
        status: 'running',
        reason: 0,
        bytesWritten: 5_000_000,
        totalBytes: 10_000_000,
        version: '9.9.0',
        apkUrl: 'https://example.com/app.apk',
        fileExists: false,
        autoOpened: false,
        canInstall: true,
      })),
      installDownloadedApk: jest.fn(async () => ({ started: true, needsPermission: false })),
      canRequestPackageInstalls: jest.fn(async () => true),
      openInstallPermissionSettings: jest.fn(async () => true),
      cancelDownload: jest.fn(async () => true),
      cleanupOldUpdates: jest.fn(async () => true),
    };
    (NativeModules as Record<string, unknown>).BackgroundApkUpdater = mockUpdater;

    try {
      await useAppUpdater.getState().syncNativeDownload(false);
      let state = useAppUpdater.getState();
      expect(state.isDownloading).toBe(true);
      expect(state.downloadProgress).toBeCloseTo(0.5);

      mockUpdater.getDownloadStatus.mockResolvedValueOnce({
        downloadId: 42,
        status: 'successful',
        reason: 0,
        bytesWritten: 10_000_000,
        totalBytes: 10_000_000,
        version: '9.9.0',
        apkUrl: 'https://example.com/app.apk',
        fileExists: true,
        autoOpened: false,
        canInstall: false,
      });

      await useAppUpdater.getState().syncNativeDownload(true);
      state = useAppUpdater.getState();
      expect(state.isDownloading).toBe(false);
      expect(state.downloadReady).toBe(true);
      expect(state.needsInstallPermission).toBe(true);
      expect(state.modalVisible).toBe(true);

      await useAppUpdater.getState().cancelDownload();
      expect(mockUpdater.cancelDownload).toHaveBeenCalled();
      expect(useAppUpdater.getState().downloadReady).toBe(false);
    } finally {
      delete (NativeModules as Record<string, unknown>).BackgroundApkUpdater;
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
    }
  });

  it('patches expo-audio AudioControlsService & AudioMediaSessionCallback idempotently with close & detach control', () => {
    const serviceSrc = path.join(
      process.cwd(),
      'node_modules',
      'expo-audio',
      'android',
      'src',
      'main',
      'java',
      'expo',
      'modules',
      'audio',
      'service',
      'AudioControlsService.kt',
    );
    const cbSrc = path.join(
      process.cwd(),
      'node_modules',
      'expo-audio',
      'android',
      'src',
      'main',
      'java',
      'expo',
      'modules',
      'audio',
      'service',
      'AudioMediaSessionCallback.kt',
    );
    expect(fs.existsSync(serviceSrc)).toBe(true);
    expect(fs.existsSync(cbSrc)).toBe(true);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseerah-audio-patch-'));
    try {
      const tmpService = path.join(tmpDir, 'AudioControlsService.kt');
      const tmpCb = path.join(tmpDir, 'AudioMediaSessionCallback.kt');
      fs.copyFileSync(serviceSrc, tmpService);
      fs.copyFileSync(cbSrc, tmpCb);

      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const plugin = require('../../plugins/withAudioCloseControl');
      const alreadyPatched = fs.readFileSync(tmpService, 'utf8').includes('// baseerah: audio-close-control-v1');
      if (!alreadyPatched) {
        expect(plugin.patchAudioControlsService(tmpService)).toBe(true);
        expect(plugin.patchAudioMediaSessionCallback(tmpCb)).toBe(true);
      }
      // Re-running must be idempotent and never double-patch
      expect(plugin.patchAudioControlsService(tmpService)).toBe(false);
      expect(plugin.patchAudioMediaSessionCallback(tmpCb)).toBe(false);

      const patchedService = fs.readFileSync(tmpService, 'utf8');
      const patchedCb = fs.readFileSync(tmpCb, 'utf8');
      expect(patchedService).toContain('ACTION_STOP_CLOSE');
      expect(patchedService).toContain('STOP_FOREGROUND_DETACH');
      expect(patchedService).toContain('CommandButton.ICON_STOP');
      expect(patchedService).toContain('setDeleteIntent(');
      expect(patchedService).toContain('fun stopAndClose()');
      expect(patchedCb).toContain('AudioControlsService.ACTION_STOP_CLOSE');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('fawaid notes actions, sync merge & shareText', () => {
  it('supports adding categorized notes, editing with updatedAt, and pinning/unpinning', () => {
    useApp.setState({ notes: [] });
    useApp.getState().addNote('من عرف الله عرف نفسه', { category: 'عقيدة' });
    const created = useApp.getState().notes[0];
    expect(created.text).toBe('من عرف الله عرف نفسه');
    expect(created.category).toBe('عقيدة');
    expect(created.pinned).toBeUndefined();

    useApp.getState().updateNote(created.id, { text: 'فائدة معدلة في التوحيد', category: 'قرآن' });
    let updated = useApp.getState().notes.find((n) => n.id === created.id)!;
    expect(updated.text).toBe('فائدة معدلة في التوحيد');
    expect(updated.category).toBe('قرآن');
    expect(typeof updated.updatedAt).toBe('number');

    useApp.getState().togglePinNote(created.id);
    updated = useApp.getState().notes.find((n) => n.id === created.id)!;
    expect(updated.pinned).toBe(true);
  });

  it('merges remote & local notes using newer updatedAt and keeps pinned notes first', () => {
    const localSnap = {
      ...snapshot({
        ...INITIAL_STATE,
        notes: [
          { id: 'n1', text: 'نص قديم', at: 1000, updatedAt: 1000 },
          { id: 'n2', text: 'فائدة محلية أحدث', at: 900, updatedAt: 5000, pinned: true },
        ],
      }),
      updatedAt: 5000,
    };
    const remoteSnap = snapshot({
      ...INITIAL_STATE,
      notes: [
        { id: 'n1', text: 'نص محدث من السحابة', at: 1000, updatedAt: 3000, category: 'كتب' },
        { id: 'n2', text: 'نسخة أقدم', at: 900, updatedAt: 2000 },
      ],
    });
    const merged = mergeSnapshots(localSnap, remoteSnap, 6000);
    const mergedNotes = merged.notes ?? [];
    expect(mergedNotes.map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(mergedNotes[0].text).toBe('فائدة محلية أحدث');
    expect(mergedNotes[0].pinned).toBe(true);
    expect(mergedNotes[1].text).toBe('نص محدث من السحابة');
    expect(mergedNotes[1].category).toBe('كتب');
  });

  it('shareText copies cleanly on web via navigator.clipboard fallback', async () => {
    const originalOs = Platform.OS;
    const origNav = global.navigator;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const writeText = jest.fn(async () => {});
    Object.defineProperty(global, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
    });
    try {
      const res = await shareText('فائدة للتجربة');
      expect(res).toBe('copied');
      expect(writeText).toHaveBeenCalledWith('فائدة للتجربة');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
      Object.defineProperty(global, 'navigator', { value: origNav, configurable: true });
    }
  });

  it('searches Notebook ayahs & benefits without diacritics, hamzas, or punctuation and highlights matches', () => {
    const sampleNotes = [
      {
        id: 'q1',
        text: '﴿وَإِنْ أَطَعْتُمُوهُمْ إِنَّكُمْ لَمُشْرِكُونَ﴾\nهذه الآية في شرك الطاعة\n\n— المصدر: سورة الأنعام · ١٢١',
        at: 2000,
        category: 'قرآن' as const,
      },
      {
        id: 'b1',
        text: 'من عرف ربه حق المعرفة امتلأ قلبه محبة\n\n— المصدر: شرح العقيدة الواسطية',
        at: 1000,
        category: 'عقيدة' as const,
      },
    ];

    expect(searchNotebookNotes(sampleNotes, 'وان اطعتموهم').map((n) => n.id)).toEqual(['q1']);
    expect(searchNotebookNotes(sampleNotes, 'الانعام مشركون').map((n) => n.id)).toEqual(['q1']);
    expect(searchNotebookNotes(sampleNotes, '121').map((n) => n.id)).toEqual(['q1']);
    expect(searchNotebookNotes(sampleNotes, 'الواسطيه').map((n) => n.id)).toEqual(['b1']);

    const hlParts = splitNoteHighlights('﴿وَإِنْ أَطَعْتُمُوهُمْ إِنَّكُمْ لَمُشْرِكُونَ﴾', 'اطعتموهم');
    expect(hlParts.some((p) => p.highlight && p.text.includes('أَطَعْتُمُوهُمْ'))).toBe(true);
    expect(hlParts.map((p) => p.text).join('')).toBe('﴿وَإِنْ أَطَعْتُمُوهُمْ إِنَّكُمْ لَمُشْرِكُونَ﴾');
  });

  it('resolves Surah+Ayah queries like "البقرة 255" in verse picker', () => {
    const totalNeeded = 7 + 286;
    const allText = Array<string>(totalNeeded).fill('');
    allText[7 + 254] = 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ';

    const byName = searchVersesForPicker(allText, 'البقرة 255');
    expect(byName).toHaveLength(1);
    expect(byName[0].surah).toBe(2);
    expect(byName[0].ayah).toBe(255);
    expect(byName[0].insertText).toContain('سورة البقرة · الآية ٢٥٥');

    const byColon = searchVersesForPicker(allText, '2:255');
    expect(byColon).toHaveLength(1);
    expect(byColon[0].ayah).toBe(255);
  });
});
