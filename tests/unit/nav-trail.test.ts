/** Back links: the page before, across tabs, without loops or finished quiz steps. */
import { leave, originOf, stopKey, visit, type Stop } from '@/services/navTrail';

jest.mock('expo-router', () => ({}));

const walk = (...paths: string[]) => paths.reduce<Stop[]>((tr, p) => visit(tr, { key: stopKey(p), href: p, tab: null }), []);
const from = (trail: Stop[]) => originOf(trail, trail[trail.length - 1].key)?.href;

it('returns to the page the user came from', () => {
  expect(from(walk('/account', '/stats'))).toBe('/account');
  expect(from(walk('/library', '/sciences', '/sciences/fiqh', '/academy/subject/fiqh'))).toBe('/sciences/fiqh');
});

it('has nowhere to go on a direct link, and starts again at a tab root', () => {
  expect(from(walk('/stats'))).toBeUndefined();
  expect(from(walk('/stats', '/sunan', '/library'))).toBeUndefined();
});

it('going back shortens the trail, so two pages never point at each other', () => {
  expect(from(walk('/account', '/stats', '/sunan', '/stats'))).toBe('/account');
});

it('skips quiz steps, and a subject never goes back to its own lesson', () => {
  expect(from(walk('/academy', '/academy/subject/fiqh', '/academy/lesson/FQ-01', '/lesson/FQ-01/quiz', '/lesson/FQ-01/result', '/academy/lesson/FQ-02'))).toBe('/academy/subject/fiqh');
  expect(from(walk('/', '/academy/lesson/FQ-01', '/academy/subject/fiqh'))).toBe('/');
});

it('counts the next surah or gate as the same stop, and knows the origin before being recorded', () => {
  expect(from(walk('/quran', '/reader/2', '/reader/3'))).toBe('/quran');
  expect(originOf(walk('/account'), '/stats')?.href).toBe('/account');
  expect(stopKey('/(tabs)/account')).toBe('/account');
});

it('going back from a direct link to its parent does not lead back again', () => {
  const direct = walk('/sciences');
  const atParent = visit(leave(direct, '/sciences'), { key: '/more', href: '/more', tab: null });
  expect(from(atParent)).toBeUndefined();
});
