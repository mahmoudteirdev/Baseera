/** Content refresh: downloads everything once, then only when something was published, removed or reordered. */
type Row = { id: string; kind: string; slot: string; data: unknown; sort: number; published_at: string };

const mockDb: { rows: Row[]; bodies: number } = { rows: [], bodies: 0 };

jest.mock('@/services/supabase', () => ({
  backendConfigured: true,
  supabase: {
    from: () => {
      let cols = '';
      let keep = (_: Row) => true;
      const q = {
        select: (c: string) => ((cols = c), q),
        not: () => ((keep = (r) => r.kind !== 'tafsir' && r.kind !== 'book'), q),
        neq: (_: string, v: string) => ((keep = (r) => r.kind !== v), q),
        eq: (_: string, v: string) => ((keep = (r) => r.kind === v), q),
        order: () => q,
        range: async (from: number, to: number) => {
          if (cols.includes(' data,')) mockDb.bodies++;
          return { data: mockDb.rows.filter(keep).slice(from, Math.min(to + 1, from + 1000)), error: null };
        },
      };
      return q;
    },
  },
}));

import { useContent } from '@/state/content-store';

const quote = (n: number): Row => ({ id: `q${n}`, kind: 'quote', slot: `q-${n}`, sort: 0, published_at: '2026-01-01T00:00:00Z', data: { cat: 'علم', text: `نص ${n}`, scholar: 'عالم', source: 'مصدر' } });
const refresh = () => useContent.getState().refresh();
const count = () => useContent.getState().quotes.length;

test('reads past the 1000-row limit, then skips the download until the published set changes', async () => {
  mockDb.rows = Array.from({ length: 1500 }, (_, i) => quote(i));
  await refresh();
  expect(count()).toBe(1500);

  mockDb.bodies = 0;
  await refresh();
  expect(mockDb.bodies).toBe(0);
  expect(useContent.getState().status).toBe('ready');

  mockDb.rows = mockDb.rows.slice(1); // unpublished
  await refresh();
  expect(count()).toBe(1499);

  mockDb.rows[0] = { ...mockDb.rows[0], published_at: '2026-02-01T00:00:00Z', data: { cat: 'علم', text: 'معدّل', scholar: 'عالم', source: 'مصدر' } };
  await refresh();
  expect(useContent.getState().quotes.some((q) => q.text === 'معدّل')).toBe(true);

  mockDb.bodies = 0;
  mockDb.rows[1] = { ...mockDb.rows[1], sort: 5 }; // reordered
  await refresh();
  expect(mockDb.bodies).toBeGreaterThan(0);

  mockDb.bodies = 0;
  useContent.setState({ loadedAt: Date.now() - 25 * 60 * 60_000 }); // a day old: always re-read
  await refresh();
  expect(mockDb.bodies).toBeGreaterThan(0);
});
