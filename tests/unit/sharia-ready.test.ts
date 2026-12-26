/** Encyclopedia: only chapters with content are listed or linked from the knowledge map. */
import { DEFAULT_SHARIA } from '@/data/defaults';
import { APP_SECTIONS } from '@/data/sections';
import { BUNDLED_SHARIA_SLOTS, readyTopics, resolveShariaTarget } from '@/features/sharia/ready';

test('the bundled list matches the bundled content', () => {
  expect([...BUNDLED_SHARIA_SLOTS].sort()).toEqual(Object.keys(DEFAULT_SHARIA).sort());
});

test('a pending chapter appears once it is published', () => {
  expect(readyTopics({}).map((t) => t.name)).toEqual(['العبادات']);
  const topics = readyTopics({ '1/2': {} });
  expect(topics.map((t) => t.name)).toEqual(['العبادات', 'المعاملات']);
  expect(topics[1]).toMatchObject({ ti: 1, subs: [{ name: 'الشركات', si: 2 }] });
});

test('map links open their own chapter, or are hidden while it is pending', () => {
  expect(resolveShariaTarget('salah', '/sharia', {})).toBe('/sharia/0/1');
  expect(resolveShariaTarget('muamalat', '/sharia', {})).toBeNull();
  expect(resolveShariaTarget('muamalat', '/sharia', { '1/0': {} })).toBe('/sharia/1/0');
  expect(resolveShariaTarget('mawarith', '/sharia/3/2', {})).toBeNull();
  expect(resolveShariaTarget('hadith', '/sharia', {})).toBeNull();
  expect(resolveShariaTarget('hadith', '/academy/subject/hadith', {})).toBe('/academy/subject/hadith');
});

test('no two sections open the same page', () => {
  const hrefs = APP_SECTIONS.flatMap((s) => s.items.map((i) => String(i.href)));
  expect(new Set(hrefs).size).toBe(hrefs.length);
});
