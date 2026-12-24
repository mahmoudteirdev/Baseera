import { lessonsFor } from '@/data/content';
import { DEVELOPER_INFO, developerMailtoUrl } from '@/data/credits';
import { DEFAULT_PATHS } from '@/data/defaultPaths';
import { getNameSource, NAMES_OF_ALLAH } from '@/data/namesOfAllahData';
import { getAllCuratedQuranNotes, getNotesForAyah, getQuranNoteTheme, getSurahAnnotatedAyahCount } from '@/data/quranNotesData';
import { DEFAULT_STAGE3_LESSONS } from '@/data/stage3Lessons';
import { DEFAULT_STAGE3_CODES, LESSON_CODES, MAP_NODES, NAMES_OF_ALLAH_COUNT, PLAN_TEMPLATES, storySuffix, storyTitle } from '@/data/structural';
import { mapMastery } from '@/features/academy/useAcademy';
import { dayComplete, planStreak } from '@/features/plan/plan';
import { doneOn, doneOver, fullDayStreak, LOG_PRAYERS } from '@/features/prayer/log';
import { addToLog, ayahRanges, dayTotals, durationLabel, mergeQuranLogs, readingStreak, type QuranLog } from '@/features/quran/log';
import { activePrayerWindow, resolveAfterPrayerTarget, type PrayerName } from '@/services/prayer';
import { mergeSnapshots, snapshot } from '@/services/sync';
import { mergeTawheedProgress } from '@/state/tawheed-store';
import { doneCount, dueSrsCards, INITIAL_STATE, lessonStates, scoreQuiz, useApp } from '@/state/app-store';
import { buildContent, type Row } from '@/state/content-store';
import { addDays, dayKey, DAY, lastDays } from '@/utils/date';
import { mix, oklch } from '@/utils/color';
import { getPageForAyah, getPagesForSurah, juzName, toArabicDigits } from '@/data/quran/pages';
import {
  ayahFractionInSegment,
  computeWindowStart,
  expandWindowBackwards,
  nextFollowedPageIndex,
  nextScrollOffsetEstimate,
  targetListIndexForAyah,
} from '@/features/quran/jump';
import { requestGoogleIdToken } from '@/services/googleAuth';
import { extractOAuthCallbackParams, GOOGLE_WEB_CLIENT_ID } from '@/services/googleAuth.shared';
import {
  computeBlockAnchorScrollY,
  computeListAnchorOffset,
  findBlockAnchor,
  resolveListAnchor,
} from '@/features/reader/scrollAnchor';

// Test fixture only: 8 published AQ lessons with 8 questions each (the app ships no lessons).
const KEY = [1, 0, 2, 1, 3, 0, 2, 1];
const fixtureRows: Row[] = Array.from({ length: 8 }, (_, n) => ({
  id: 'l' + n,
  kind: 'lesson',
  slot: `AQ-0${n + 1}`,
  data: {
    title: `درس اختبار ${n + 1}`,
    minutes: 10,
    objectives: ['هدف'],
    sections: [{ heading: 'الشرح', body: 'نص' }],
    summary: [],
    quiz: { passPct: 85, questions: KEY.map((answer, i) => ({ id: `q${i}`, q: 'سؤال', options: ['أ', 'ب', 'ج', 'د'], answer, explain: '' })) },
  },
}));
const LESSONS = buildContent(fixtureRows).lessons;
const aq = lessonsFor(LESSONS, 'AQ');
const all = (code: string) => LESSONS.find((l) => l.code === code)!.quiz.questions.map((q) => q.answer);

beforeEach(() => useApp.setState({ ...INITIAL_STATE }));

describe('published content model', () => {
  it('builds lessons from published rows in code order, with evidence attached by slot', () => {
    const c = buildContent([
      ...fixtureRows.slice(0, 2).reverse(),
      { id: 'e2', kind: 'evidence', slot: 'AQ-01/e2', data: { kind: 'hadith', label: 'حديث', text: 'نص', source: 'مصدر', ref: '' } },
      { id: 'e1', kind: 'evidence', slot: 'AQ-01/e1', data: { kind: 'quran', label: 'آية', text: 'نص', source: 'مصدر', ref: '1:1', level: 1 } },
    ]);
    expect(c.lessons.map((l) => l.code)).toEqual(['AQ-01', 'AQ-02']);
    expect(c.lessons[0].evidence.map((e) => e.kind)).toEqual(['quran', 'hadith']);
  });
  it('drops invalid rows instead of showing them', () => {
    const c = buildContent([
      { id: 'x', kind: 'lesson', slot: 'AQ-09', data: { title: 'بلا أسئلة', objectives: [], sections: [], quiz: { passPct: 85, questions: [] } } },
      { id: 'y', kind: 'quote', slot: 'q1', data: { cat: 'الفقه', text: 'نص', scholar: '', source: 'مصدر' } },
      { id: 'z', kind: 'adhkar', slot: 'morning', data: { items: [{ id: 'm1', text: 'نص', count: 3, source: '' }] } },
    ]);
    expect(c.lessons).toHaveLength(0);
    expect(c.quotes).toHaveLength(0);
    expect(c.adhkar.morning).toBeUndefined();
  });
  it('lesson routes cover the 53-lesson curriculum outline; the map has 19 nodes', () => {
    expect(LESSON_CODES).toHaveLength(53);
    expect(LESSON_CODES[0]).toBe('AQ-01');
    expect(MAP_NODES).toHaveLength(19);
  });
});

describe('lesson unlocking (HANDOFF §7)', () => {
  it('opens only the first lesson initially', () => {
    expect(lessonStates(aq, {}).map((s) => s.state)).toEqual(['current', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked', 'locked']);
  });
  it('opens n+1 after passing n', () => {
    const passed = { 'AQ-01': { pct: 100, at: 1 } };
    expect(lessonStates(aq, passed).slice(0, 3).map((s) => s.state)).toEqual(['done', 'current', 'locked']);
    expect(doneCount(aq, passed)).toBe(1);
  });
});

describe('quiz scoring', () => {
  const lesson = aq[0];
  it('passes at ≥ 85%', () => {
    const ok = all('AQ-01');
    expect(scoreQuiz(lesson, ok)).toMatchObject({ right: 8, pct: 100, pass: true });
    const sevenRight = [...ok];
    sevenRight[0] = (ok[0] + 1) % 4;
    expect(scoreQuiz(lesson, sevenRight)).toMatchObject({ right: 7, pct: 88, pass: true });
    const sixRight = [...sevenRight];
    sixRight[1] = (ok[1] + 1) % 4;
    expect(scoreQuiz(lesson, sixRight)).toMatchObject({ right: 6, pct: 75, pass: false });
  });
  it('recordQuiz unlocks on pass and schedules wrong answers for spaced review', () => {
    const answers = [...all('AQ-01')];
    answers[2] = (answers[2] + 1) % 4;
    const res = useApp.getState().recordQuiz(lesson, answers);
    expect(res.pass).toBe(true);
    const st = useApp.getState();
    expect(st.passed['AQ-01']).toBeDefined();
    expect(Object.keys(st.srs)).toEqual(['AQ-01:q2']);
    expect(dueSrsCards(st.srs)).toHaveLength(0); // due tomorrow
    expect(dueSrsCards(st.srs, Date.now() + 2 * DAY)).toHaveLength(1);
  });
  it('a failed attempt does not unlock', () => {
    useApp.getState().recordQuiz(lesson, [0, 0, 0, 0, 0, 0, 0, 0]);
    expect(useApp.getState().passed['AQ-01']).toBeUndefined();
    expect(useApp.getState().attempts['AQ-01']).toBe(1);
  });
  it('rating a card reschedules it', () => {
    useApp.getState().recordQuiz(lesson, [0, 0, 0, 0, 0, 0, 0, 0]);
    const id = Object.keys(useApp.getState().srs)[0];
    useApp.getState().rateSrs(id, 7);
    expect(useApp.getState().srs[id].interval).toBe(7);
  });
});

describe('knowledge map', () => {
  it('lights التوحيد after AQ-01 and العقيدة after all AQ lessons', () => {
    let m = mapMastery({}, {}, LESSONS);
    expect(m.lit).toBe(0);
    expect(m.available('tawheed')).toBe(true);
    expect(m.available('aqeedah')).toBe(false);
    m = mapMastery({ 'AQ-01': { pct: 100, at: 1 } }, {}, LESSONS);
    expect(m.mastered('tawheed')).toBe(true);
    expect(m.available('aqeedah')).toBe(true);
    const allPassed = Object.fromEntries(aq.map((l) => [l.code, { pct: 100, at: 1 }]));
    expect(mapMastery(allPassed, {}, LESSONS).mastered('aqeedah')).toBe(true);
  });
  it('requires all prerequisites (أصول الفقه needs three)', () => {
    const m = mapMastery({ 'AQ-01': { pct: 100, at: 1 } }, { taharah: true, salah: true, zakat: true, muamalat: true, mawarith: true, ahwal: true }, LESSONS);
    expect(m.available('usul')).toBe(false);
  });
});

describe('daily plan streak', () => {
  it('counts consecutive completed days', () => {
    const full = Object.fromEntries(PLAN_TEMPLATES[15].map((_, i) => [`15:${i}`, true]));
    expect(dayComplete(full)).toBe(true);
    const now = new Date(2026, 9, 20, 12);
    const pd = { [dayKey(now)]: full, [dayKey(addDays(now, -1))]: full, [dayKey(addDays(now, -3))]: full };
    expect(planStreak(pd, now)).toBe(2);
  });
});

describe('sync merge', () => {
  it('keeps the union of passed lessons and notes', () => {
    const local = { ...snapshot({ ...INITIAL_STATE, passed: { 'AQ-01': { pct: 90, at: 5 } }, notes: [{ id: 'a', text: 'x', at: 2 }] }), updatedAt: 10 };
    const remote = snapshot({ ...INITIAL_STATE, passed: { 'AQ-02': { pct: 100, at: 7 }, 'AQ-01': { pct: 95, at: 9 } }, notes: [{ id: 'b', text: 'y', at: 3 }] });
    const m = mergeSnapshots(local, remote, 5);
    expect(Object.keys(m.passed!).sort()).toEqual(['AQ-01', 'AQ-02']);
    expect(m.passed!['AQ-01']).toEqual({ pct: 95, at: 5 });
    expect(m.notes!.map((n) => n.id)).toEqual(['b', 'a']);
  });
});

describe('prayer log', () => {
  const now = new Date(2026, 9, 21, 15);
  const all = Object.fromEntries(LOG_PRAYERS.map((p) => [p, true]));
  it('counts the five prayers per day and over a range', () => {
    const prayed = { [dayKey(now)]: { الفجر: true, الظهر: true, الشروق: true }, [dayKey(addDays(now, -1))]: all };
    expect(lastDays(3, now)).toEqual(['2026-10-21', '2026-10-20', '2026-10-19']);
    expect(doneOn(prayed, dayKey(now))).toBe(2);
    expect(doneOver(prayed, lastDays(7, now))).toBe(7);
  });
  it('counts full days in a row; an unfinished today does not break the streak', () => {
    const k = (i: number) => dayKey(addDays(now, -i));
    expect(fullDayStreak({ [k(0)]: { الفجر: true }, [k(1)]: all, [k(2)]: all, [k(4)]: all }, now)).toBe(2);
    expect(fullDayStreak({ [k(0)]: all, [k(1)]: all }, now)).toBe(2);
    expect(fullDayStreak({ [k(2)]: all }, now)).toBe(0);
  });
  it('records the tick time and clears it when unticked', () => {
    useApp.setState({ prayed: {}, prayedAt: {} });
    useApp.getState().togglePrayed('الظهر', '2026-10-20');
    expect(useApp.getState().prayed['2026-10-20']['الظهر']).toBe(true);
    expect(typeof useApp.getState().prayedAt['2026-10-20']['الظهر']).toBe('number');
    useApp.getState().togglePrayed('الظهر', '2026-10-20');
    expect(useApp.getState().prayed['2026-10-20']['الظهر']).toBe(false);
    expect(useApp.getState().prayedAt['2026-10-20']['الظهر']).toBeUndefined();
  });
});

describe('quran log', () => {
  const now = new Date(2026, 9, 21, 15);
  const today = dayKey(now);
  it('accumulates ayahs (deduplicated) and time per surah and day', () => {
    let log = addToLog({}, today, 2, { read: [3, 1, 2], seconds: 30 }, 1);
    log = addToLog(log, today, 2, { read: [2, 3, 4], heard: [10], seconds: 15 }, 2);
    log = addToLog(log, today, 1, { heard: [1, 2] }, 3);
    expect(log[today][2]).toEqual({ a: [1, 2, 3, 4], l: [10], s: 45, at: 2 });
    expect(dayTotals(log, today)).toEqual({ ayahs: 7, seconds: 45, surahs: 2 });
  });
  it('writes ranges compactly', () => {
    expect(ayahRanges([1, 2, 3, 7, 9, 10])).toBe('1–3، 7، 9–10');
    expect(ayahRanges([])).toBe('');
    expect(durationLabel(20)).toBe('أقل من دقيقة');
    expect(durationLabel(65 * 60)).toBe('1 س 5 د');
  });
  it('counts reading days in a row', () => {
    const k = (i: number) => dayKey(addDays(now, -i));
    const log = { [k(1)]: { 1: { a: [1], l: [], s: 5, at: 1 } }, [k(2)]: { 1: { a: [], l: [2], s: 5, at: 1 } } };
    expect(readingStreak(log, now)).toBe(2);
    expect(readingStreak({}, now)).toBe(0);
  });
  it('merges two devices without losing or double-counting', () => {
    const x: QuranLog = { [today]: { 2: { a: [1, 2], l: [], s: 60, at: 5 } } };
    const y: QuranLog = { [today]: { 2: { a: [2, 3], l: [4], s: 40, at: 9 }, 3: { a: [1], l: [], s: 5, at: 9 } }, '2026-10-01': { 1: { a: [1], l: [], s: 5, at: 1 } } };
    const m = mergeQuranLogs(x, y);
    expect(m[today][2]).toEqual({ a: [1, 2, 3], l: [4], s: 60, at: 9 });
    expect(Object.keys(m).sort()).toEqual(['2026-10-01', today]);
    const local = { ...snapshot({ ...INITIAL_STATE, quranLog: x }), updatedAt: 10 };
    expect(mergeSnapshots(local, snapshot({ ...INITIAL_STATE, quranLog: y }), 5).quranLog).toEqual(m);
  });
});

describe('stories honorifics', () => {
  it('uses the correct honorific per category', () => {
    expect(storySuffix('prophets', 'محمد')).toBe('صلى الله عليه وسلم');
    expect(storySuffix('angels', 'جبريل')).toBe('عليه السلام');
    expect(storySuffix('angels', 'حملة العرش')).toBe('عليهم السلام');
    expect(storyTitle('angels', 'مالك')).toBe('الملك مالك');
    expect(storyTitle('prophets', 'نوح')).toBe('النبي نوح');
  });
});

describe('colour helpers', () => {
  it('reproduces color-mix and oklch', () => {
    expect(mix('#145C4B', 12, '#FFFFFF')).toBe('#E3EBE9');
    expect(oklch(0.4, 0.08, 165)).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('quran pages mapping (Madinah 604 pages)', () => {
  it('maps pages and ayahs accurately across boundaries', () => {
    expect(getPageForAyah(1, 1)).toBe(1);
    expect(getPageForAyah(1, 7)).toBe(1);
    expect(getPageForAyah(2, 1)).toBe(2);
    expect(getPageForAyah(2, 5)).toBe(2);
    expect(getPageForAyah(2, 6)).toBe(3);
    expect(getPageForAyah(114, 6)).toBe(604);
  });

  it('segments surahs into valid contiguous page ranges', () => {
    const fatiha = getPagesForSurah(1);
    expect(fatiha).toHaveLength(1);
    expect(fatiha[0]).toEqual({ page: 1, juz: 1, startAyah: 1, endAyah: 7, hasBasmala: false });

    const baqarah = getPagesForSurah(2);
    expect(baqarah[0]).toEqual({ page: 2, juz: 1, startAyah: 1, endAyah: 5, hasBasmala: true });
    expect(baqarah[1]).toEqual({ page: 3, juz: 1, startAyah: 6, endAyah: 16, hasBasmala: false });
    expect(baqarah[baqarah.length - 1].page).toBe(49);
    expect(baqarah[baqarah.length - 1].endAyah).toBe(286);
  });

  it('formats arabic digits and juz titles', () => {
    expect(toArabicDigits(1)).toBe('١');
    expect(toArabicDigits(604)).toBe('٦٠٤');
    expect(juzName(1)).toBe('الجزء الأول');
    expect(juzName(30)).toBe('الجزء الثلاثون');
  });
});

describe('adhkar counter & reset', () => {
  it('taps, resets single item, and resets category', () => {
    const today = dayKey();
    useApp.setState({ adC: {} });

    // Tap morning m12 3 times
    useApp.getState().tapDhikr('morning', 'm12');
    useApp.getState().tapDhikr('morning', 'm12');
    useApp.getState().tapDhikr('morning', 'm12');
    useApp.getState().tapDhikr('morning', 'm1');
    useApp.getState().tapDhikr('evening', 'e1');

    expect(useApp.getState().adC[today]['morning:m12']).toBe(3);
    expect(useApp.getState().adC[today]['morning:m1']).toBe(1);
    expect(useApp.getState().adC[today]['evening:e1']).toBe(1);

    // Reset single item
    useApp.getState().resetDhikr('morning', 'm12');
    expect(useApp.getState().adC[today]['morning:m12']).toBeUndefined();
    expect(useApp.getState().adC[today]['morning:m1']).toBe(1);

    // Reset whole morning category
    useApp.getState().resetCategoryAdhkar('morning');
    expect(useApp.getState().adC[today]['morning:m1']).toBeUndefined();
    expect(useApp.getState().adC[today]['evening:e1']).toBe(1);
  });

  it('scopes after-prayer buckets per prayer transition and scales Mu-awwidhat dynamically', () => {
    const t = (h: number, m: number, d = 1) => new Date(2026, 11, d, h, m, 0, 0);
    const times: { name: PrayerName; at: Date }[] = [
      { name: 'الفجر', at: t(4, 50) },
      { name: 'الشروق', at: t(6, 20) },
      { name: 'الظهر', at: t(11, 55) },
      { name: 'العصر', at: t(14, 45) },
      { name: 'المغرب', at: t(17, 0) },
      { name: 'العشاء', at: t(18, 25) },
    ];

    const preFajr = activePrayerWindow(t(2, 0), times);
    expect(preFajr.prayer).toBe('العشاء');
    expect(preFajr.slotKey).toBe('2026-11-30:after-prayer:العشاء');
    expect(preFajr.muawwidhatCount).toBe(1);

    const fajr = activePrayerWindow(t(5, 10), times);
    expect(fajr.prayer).toBe('الفجر');
    expect(fajr.slotKey).toBe('2026-12-01:after-prayer:الفجر');
    expect(fajr.muawwidhatCount).toBe(3);

    // Sunrise still belongs to Fajr post-prayer window
    const afterSunrise = activePrayerWindow(t(7, 15), times);
    expect(afterSunrise.prayer).toBe('الفجر');
    expect(afterSunrise.slotKey).toBe(fajr.slotKey);

    const dhuhr = activePrayerWindow(t(12, 15), times);
    expect(dhuhr.prayer).toBe('الظهر');
    expect(dhuhr.slotKey).toBe('2026-12-01:after-prayer:الظهر');
    expect(dhuhr.muawwidhatCount).toBe(1);

    const asr = activePrayerWindow(t(15, 0), times);
    expect(asr.prayer).toBe('العصر');
    expect(asr.muawwidhatCount).toBe(1);

    const maghrib = activePrayerWindow(t(17, 15), times);
    expect(maghrib.prayer).toBe('المغرب');
    expect(maghrib.muawwidhatCount).toBe(3);

    const isha = activePrayerWindow(t(19, 0), times);
    expect(isha.prayer).toBe('العشاء');
    expect(isha.muawwidhatCount).toBe(1);

    // Target resolution for Al-Mu'awwidhat vs normal items
    const muawwidhat = { id: 'ap10', text: 'قراءة المعوذات: الإخلاص والفلق والناس', count: 1 };
    const tasbih = { id: 'ap4', text: 'سبحان الله', count: 33 };
    expect(resolveAfterPrayerTarget(muawwidhat, fajr.muawwidhatCount)).toBe(3);
    expect(resolveAfterPrayerTarget(muawwidhat, dhuhr.muawwidhatCount)).toBe(1);
    expect(resolveAfterPrayerTarget(muawwidhat, maghrib.muawwidhatCount)).toBe(3);
    expect(resolveAfterPrayerTarget(tasbih, fajr.muawwidhatCount)).toBe(33);

    // Counters saved in Fajr bucket automatically start fresh in Dhuhr bucket
    useApp.setState({ adC: {} });
    useApp.getState().tapDhikr('after-prayer', 'ap10', fajr.slotKey);
    expect(useApp.getState().adC[fajr.slotKey]['after-prayer:ap10']).toBe(1);
    expect(useApp.getState().adC[dhuhr.slotKey]).toBeUndefined();

    useApp.getState().tapDhikr('after-prayer', 'ap10', dhuhr.slotKey);
    expect(useApp.getState().adC[dhuhr.slotKey]['after-prayer:ap10']).toBe(1);
    useApp.getState().resetCategoryAdhkar('after-prayer', fajr.slotKey);
    expect(useApp.getState().adC[fajr.slotKey]['after-prayer:ap10']).toBeUndefined();
    expect(useApp.getState().adC[dhuhr.slotKey]['after-prayer:ap10']).toBe(1);
  });
});

describe('quran reader deep-link jump helpers', () => {
  it('resolves list index for Ayat al-Kursi (2:255) and end of Al-Baqarah (2:285) in both modes', () => {
    const segs = getPagesForSurah(2);
    // Page mode: resolves exact segment index for page 42 (ayah 255) and last segment for page 49 (ayah 285)
    const kursiPageIdx = targetListIndexForAyah({ ayah: 255, isPageMode: true, pageSegments: segs, totalAyahs: 286 });
    const akhirPageIdx = targetListIndexForAyah({ ayah: 285, isPageMode: true, pageSegments: segs, totalAyahs: 286 });
    expect(kursiPageIdx).toBeGreaterThan(30);
    expect(segs[kursiPageIdx].page).toBe(getPageForAyah(2, 255));
    expect(akhirPageIdx).toBe(segs.length - 1);
    expect(segs[akhirPageIdx].page).toBe(getPageForAyah(2, 285));

    // Card mode: returns -1 while ayahs haven't loaded yet, exact 0-based index once loaded
    expect(targetListIndexForAyah({ ayah: 255, isPageMode: false, pageSegments: segs, totalAyahs: 0 })).toBe(-1);
    expect(targetListIndexForAyah({ ayah: 255, isPageMode: false, pageSegments: segs, totalAyahs: 286 })).toBe(254);
    expect(targetListIndexForAyah({ ayah: 285, isPageMode: false, pageSegments: segs, totalAyahs: 286 })).toBe(284);

    // Offset estimation advances monotonically even when averageItemLength underestimates earlier items
    const firstJump = nextScrollOffsetEstimate({
      index: akhirPageIdx,
      averageItemLength: 500,
      highestMeasuredFrameIndex: 3,
      isPageMode: true,
      previousOffset: 0,
    });
    expect(firstJump).toBe(500 * akhirPageIdx);

    const retryJump = nextScrollOffsetEstimate({
      index: akhirPageIdx,
      averageItemLength: 480,
      highestMeasuredFrameIndex: 38,
      isPageMode: true,
      previousOffset: firstJump,
    });
    expect(retryJump).toBeGreaterThan(firstJump);
  });

  it('follows recitation only when advancing to a new Mushaf page', () => {
    const yasinPages = getPagesForSurah(36); // Page 440 starts at ayah 1; Page 441 ends at ayah 27
    // Entering first page scrolls once
    const first = nextFollowedPageIndex({ nowAyah: 1, playing: true, pageSegments: yasinPages, lastFollowedPage: null });
    expect(first).toBe(0);

    // Subsequent ayahs on the SAME page (e.g. reaching last ayah on page) must NOT pull back to top
    expect(
      nextFollowedPageIndex({
        nowAyah: yasinPages[0].endAyah,
        playing: true,
        pageSegments: yasinPages,
        lastFollowedPage: first,
      }),
    ).toBeNull();

    // Crossing onto page 2 triggers a single scroll to page index 1
    const second = nextFollowedPageIndex({
      nowAyah: yasinPages[1].startAyah,
      playing: true,
      pageSegments: yasinPages,
      lastFollowedPage: first,
    });
    expect(second).toBe(1);

    // Paused playback does not jump
    expect(
      nextFollowedPageIndex({
        nowAyah: yasinPages[1].endAyah,
        playing: false,
        pageSegments: yasinPages,
        lastFollowedPage: first,
      }),
    ).toBeNull();
  });

  it('anchors deep ayah jumps directly at index 0 of a clean window and expands backwards safely', () => {
    const baqarahPages = getPagesForSurah(2);
    const kursiIdx = targetListIndexForAyah({ ayah: 255, isPageMode: true, pageSegments: baqarahPages, totalAyahs: 286 });
    const akhirIdx = targetListIndexForAyah({ ayah: 285, isPageMode: true, pageSegments: baqarahPages, totalAyahs: 286 });

    expect(computeWindowStart(0)).toBe(0);
    expect(computeWindowStart(2)).toBe(0);
    expect(computeWindowStart(kursiIdx)).toBe(kursiIdx);
    expect(computeWindowStart(akhirIdx)).toBe(akhirIdx);

    const step1 = expandWindowBackwards(akhirIdx, 8);
    expect(step1).toBe(akhirIdx - 8);
    expect(expandWindowBackwards(3, 8)).toBe(0);
    expect(expandWindowBackwards(0, 8)).toBe(0);
  });

  it('estimates monotonic intra-page ayah vertical fractions for direct bookmark scrolling', () => {
    const seg = { startAyah: 120, endAyah: 126, hasBasmala: false };
    const sampleAyahs = Array.from({ length: 130 }, (_, i) => (i >= 119 ? 'نص الآية الكريمة '.repeat((i % 3) + 2) : ''));

    expect(ayahFractionInSegment(sampleAyahs, seg, 120)).toBe(0);
    const f122 = ayahFractionInSegment(sampleAyahs, seg, 122);
    const f125 = ayahFractionInSegment(sampleAyahs, seg, 125);
    expect(f122).toBeGreaterThan(0);
    expect(f125).toBeGreaterThan(f122);
    expect(f125).toBeLessThanOrEqual(0.92);
  });
});

describe('in-app google authentication configuration & fallback', () => {
  it('configures public Google Web Client ID and fails safely when native module is absent in test env', async () => {
    expect(GOOGLE_WEB_CLIENT_ID).toContain('.apps.googleusercontent.com');
    const res = await requestGoogleIdToken();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.length).toBeGreaterThan(5);
    }
  });

  it('extracts PKCE auth code and hash tokens cleanly from Supabase OAuth redirect URLs', () => {
    const pkce = extractOAuthCallbackParams('baseerah://auth/sign-in?code=abc-123-xyz');
    expect(pkce.code).toBe('abc-123-xyz');
    expect(pkce.errorDescription).toBeUndefined();

    const hash = extractOAuthCallbackParams('baseerah://auth/sign-in#access_token=tok1&refresh_token=ref1');
    expect(hash.accessToken).toBe('tok1');
    expect(hash.refreshToken).toBe('ref1');

    const err = extractOAuthCallbackParams('baseerah://auth/sign-in?error_description=access_denied');
    expect(err.errorDescription).toBe('access_denied');
  });
});

describe('comprehensive font-resize scroll anchoring', () => {
  it('keeps the exact Mushaf page and intra-page reading fraction fixed when shrinking or enlarging font', () => {
    const pages = [{ page: 18 }, { page: 19 }, { page: 20 }];
    // Before resize: reading 50% down page 19 (windowStart = 17, page 18 is above)
    const oldHeights: Record<number, number> = { 18: 900, 19: 1000, 20: 900 };
    // page 18 ends at 10 + 900 + 16 = 926; 50% of page 19 is 926 + 500 = 1426 -> scrollY = 1426 - 28 = 1398
    const anchor = resolveListAnchor({
      items: pages,
      windowStart: 17,
      getKey: (p) => p.page,
      heights: oldHeights,
      scrollY: 1398,
      topPad: 10,
      itemGap: 16,
      fallbackHeight: 800,
    });
    expect(anchor).not.toBeNull();
    expect(anchor!.key).toBe(19);
    expect(anchor!.fullIndex).toBe(18);
    expect(anchor!.subFrac).toBeCloseTo(0.5, 2);

    // Waiting for fresh measurements: returns null while target page is not re-measured yet
    expect(
      computeListAnchorOffset({
        items: pages,
        windowStart: 17,
        getKey: (p) => p.page,
        heights: { 18: 650 },
        targetFullIndex: anchor!.fullIndex,
        subFrac: anchor!.subFrac,
        topPad: 10,
        itemGap: 16,
      }),
    ).toBeNull();

    // After shrinking font: page 18 -> 650, page 19 -> 700. Lower page 20 must NOT pull up!
    const shrunkY = computeListAnchorOffset({
      items: pages,
      windowStart: 17,
      getKey: (p) => p.page,
      heights: { 18: 650, 19: 700, 20: 650 },
      targetFullIndex: anchor!.fullIndex,
      subFrac: anchor!.subFrac,
      topPad: 10,
      itemGap: 16,
    });
    // Expected: 56? Here topPad=10, page 19 top = 10 + 650 + 16 = 676; + 0.5*700 (350) - 28 = 998
    expect(shrunkY).toBe(998);
  });

  it('preserves exact paragraph reading position in books/texts across font scale changes', () => {
    const oldRects = {
      p1: { y: 0, height: 180 },
      p2: { y: 194, height: 220 },
      p3: { y: 428, height: 260 },
    };
    // Scrolled halfway through p2: scrollY = 194 + 110 - 24 = 280
    const anchor = findBlockAnchor({
      rects: oldRects,
      scrollY: 280,
      contentHeight: 1200,
      viewportHeight: 600,
    });
    expect(anchor).not.toBeNull();
    expect(anchor!.key).toBe('p2');
    expect(anchor!.withinFrac).toBeCloseTo(0.5, 2);

    // Enlarge font: p1 grew to 260, p2 moved down to y=274 with height=320
    const newRects = {
      p1: { y: 0, height: 260 },
      p2: { y: 274, height: 320 },
      p3: { y: 608, height: 360 },
    };
    const restoredY = computeBlockAnchorScrollY({
      anchor: anchor!,
      rects: newRects,
      contentHeight: 1600,
      viewportHeight: 600,
    });
    // Expected: 274 + 0.5*320 - 24 = 410 (locks p2 halfway cleanly on screen)
    expect(restoredY).toBe(410);
  });
});

describe('complete cloud sync snapshot & merge', () => {
  it('includes khatmah, tasbeeh, sunan, favorites, bookmark, and library prefs in snapshot and merges cleanly', () => {
    const localState = {
      ...INITIAL_STATE,
      onboarded: true,
      bookFs: 2 as const,
      quranBookmark: { surah: 2, ayah: 255, page: 42, at: 100 },
      starAyahs: { '2:255': { surah: 2, ayah: 255, at: 100 } },
      tasbeeh: { daily: { '2026-12-01': 33 }, total: 500, customDhikr: ['سبحان الله'] },
      sunanDone: { '2026-12-01': { fajr: true } },
      khatmah: {
        active: null,
        history: [{ id: 'k1', title: 'ختمة 1', targetDays: 30, completedAt: '2026-11-01', durationDays: 30 }],
      },
      favDuas: ['d1'],
      favNames: [1, 2],
      queue: ['b1'],
    };
    const localSnap = { ...snapshot(localState), updatedAt: 150 };
    expect(localSnap.khatmah).toEqual(localState.khatmah);
    expect(localSnap.tasbeeh).toEqual(localState.tasbeeh);
    expect(localSnap.favDuas).toEqual(['d1']);
    expect(localSnap.favNames).toEqual([1, 2]);
    expect(localSnap.sunanDone).toEqual(localState.sunanDone);

    const remoteState = {
      ...INITIAL_STATE,
      quranBookmark: { surah: 18, ayah: 10, page: 294, at: 250 },
      starAyahs: { '18:10': { surah: 18, ayah: 10, at: 200 } },
      tasbeeh: { daily: { '2026-12-01': 99, '2026-11-30': 33 }, total: 800, customDhikr: ['الحمد لله'] },
      sunanDone: { '2026-11-30': { duha: true } },
      khatmah: {
        active: { id: 'k2', title: 'ختمة 2', targetDays: 30, startPage: 1, currentPage: 120, startDate: '2026-11-20', targetDate: '2026-12-20' },
        history: [
          { id: 'k1', title: 'ختمة 1', targetDays: 30, completedAt: '2026-11-01', durationDays: 30 },
          { id: 'k0', title: 'ختمة 0', targetDays: 15, completedAt: '2026-10-01', durationDays: 15 },
        ],
      },
      favDuas: ['d2'],
      favNames: [3],
      queue: ['b2'],
    };

    const merged = mergeSnapshots(localSnap, snapshot(remoteState), 300);
    expect(merged.quranBookmark).toEqual({ surah: 18, ayah: 10, page: 294, at: 250 });
    expect(Object.keys(merged.starAyahs ?? {}).sort()).toEqual(['18:10', '2:255']);
    expect(merged.tasbeeh).toEqual({
      daily: { '2026-12-01': 99, '2026-11-30': 33 },
      total: 800,
      customDhikr: ['سبحان الله', 'الحمد لله'],
    });
    expect(merged.sunanDone).toEqual({ '2026-11-30': { duha: true }, '2026-12-01': { fajr: true } });
    expect(merged.khatmah?.active?.currentPage).toBe(120);
    expect(merged.khatmah?.history.map((h) => h.id)).toHaveLength(2);
    expect(merged.favDuas).toEqual(['d1', 'd2']);
    expect(merged.favNames).toEqual([1, 2, 3]);
    expect(merged.queue).toEqual(['b1', 'b2']);
    expect(merged.onboarded).toBe(true);
  });

  it('merges Tawheed gateways monotonically keeping best quiz scores and badges', () => {
    const local = {
      unlockedGates: { 'gate-1-tawheed-types': true, 'gate-2-shahada-conditions': true },
      completedGates: { 'gate-1-tawheed-types': true },
      quizScores: { 'gate-1-tawheed-types': 80 },
      hasSeenIntro: true,
      completedAllAt: null,
    };
    const remote = {
      unlockedGates: { 'gate-1-tawheed-types': true, 'gate-2-shahada-conditions': true, 'gate-3-shirk-nullifiers': true },
      completedGates: { 'gate-1-tawheed-types': true, 'gate-2-shahada-conditions': true },
      quizScores: { 'gate-1-tawheed-types': 100, 'gate-2-shahada-conditions': 90 },
      hasSeenIntro: false,
      completedAllAt: 1700000000,
    };
    const merged = mergeTawheedProgress(local, remote);
    expect(merged.unlockedGates['gate-3-shirk-nullifiers']).toBe(true);
    expect(merged.completedGates['gate-2-shahada-conditions']).toBe(true);
    expect(merged.quizScores['gate-1-tawheed-types']).toBe(100);
    expect(merged.quizScores['gate-2-shahada-conditions']).toBe(90);
    expect(merged.hasSeenIntro).toBe(true);
    expect(merged.completedAllAt).toBe(1700000000);
  });
});

describe('developer credits & localized launcher names', () => {
  it('builds safe mailto links and provides Arabic and English app names', () => {
    expect(DEVELOPER_INFO.name).toBe('Mahmoud Abu Teir');
    expect(DEVELOPER_INFO.email).toBe('mahmoudteirdev@gmail.com');
    expect(developerMailtoUrl(false)).toBe('mailto:mahmoudteirdev@gmail.com');
    const supportUrl = developerMailtoUrl(true);
    expect(supportUrl.startsWith('mailto:mahmoudteirdev@gmail.com?subject=')).toBe(true);
    expect(supportUrl).toContain('&body=');

    // Verify native locale files match required Arabic & English app names
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const arLocale = require('../../locales/ar.json');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const enLocale = require('../../locales/en.json');
    expect(arLocale.android.app_name).toBe('بصيرة');
    expect(arLocale.ios.CFBundleDisplayName).toBe('بصيرة');
    expect(enLocale.android.app_name).toBe('Baseerah');
    expect(enLocale.ios.CFBundleDisplayName).toBe('Baseerah');
  });
});

describe('Salafi Names of Allah, thematic paths, and Quran notes', () => {
  it('excludes unauthenticated verb-derived names and verifies all 104 entries have proofs and sources', () => {
    const excluded = ['الخَافِضُ', 'الرَّافِعُ', 'المُعِزُّ', 'المُذِلُّ', 'المُمِيتُ', 'الضَّارُّ', 'النَّافِعُ', 'المُنْتَقِمُ', 'الرَّشِيدُ', 'البَاقِي'];
    const namesSet = new Set(NAMES_OF_ALLAH.map((n) => n.name));
    excluded.forEach((bad) => expect(namesSet.has(bad)).toBe(false));
    expect(NAMES_OF_ALLAH.length).toBe(104);
    expect(NAMES_OF_ALLAH.every((n) => n.proof.length > 5 && (getNameSource(n) === 'quran' || getNameSource(n) === 'sunnah'))).toBe(true);
    expect(NAMES_OF_ALLAH.find((n) => n.name === 'العَلِيُّ')?.proof).toContain('البقرة: 255');
  });

  it('keeps the lightweight name count and stage 3 code list in step with the full data', () => {
    expect(NAMES_OF_ALLAH_COUNT).toBe(NAMES_OF_ALLAH.length);
    expect(DEFAULT_STAGE3_CODES).toEqual(DEFAULT_STAGE3_LESSONS.map((l) => l.code));
  });

  it('points all DEFAULT_PATHS steps to direct specialized screens with summaries', () => {
    for (const path of Object.values(DEFAULT_PATHS)) {
      for (const step of path.steps) {
        expect(step.target).not.toBe('/academy');
        expect(step.target).not.toBe('/sharia');
        expect(step.target).not.toBe('/library');
        expect(step.summary && step.summary.length > 10).toBe(true);
        expect(step.source && step.source.length > 3).toBe(true);
      }
    }
  });

  it('provides colored Quran notes from Tawheed, Vocab, and curated Tafsir/Fiqh and persists user ayahNotes', () => {
    const ayatKursiNotes = getNotesForAyah(2, 255);
    expect(ayatKursiNotes.some((n) => n.kind === 'aqeedah')).toBe(true);
    const wudhuNotes = getNotesForAyah(5, 6);
    expect(wudhuNotes.some((n) => n.kind === 'fiqh')).toBe(true);
    const taghutNotes = getNotesForAyah(2, 256);
    expect(taghutNotes.some((n) => n.kind === 'term' && n.termId === 'taghut')).toBe(true);
    expect(getSurahAnnotatedAyahCount(1)).toBeGreaterThanOrEqual(4);
    expect(getAllCuratedQuranNotes().length).toBeGreaterThanOrEqual(200);
    expect(getQuranNoteTheme('aqeedah', false).accent).not.toBe(getQuranNoteTheme('fiqh', false).accent);

    useApp.getState().setAyahNote(2, 183, { color: 'fiqh', text: 'آية فرض الصيام' });
    expect(useApp.getState().ayahNotes['2:183']).toMatchObject({ color: 'fiqh', text: 'آية فرض الصيام' });
    useApp.getState().setAyahNote(2, 183, null);
    expect(useApp.getState().ayahNotes['2:183']).toBeUndefined();
  });
});
