/** Sections by science: every listed section has something to open. */
import { SCIENCES } from '@/data/sciences';
import { ALL_SUBJECTS, BOOK_CATEGORIES } from '@/data/structural';

test('every section points at a real book folder and real lesson subjects', () => {
  const subjects = ALL_SUBJECTS.map((s) => `/academy/subject/${s.id}`);
  for (const s of SCIENCES) {
    expect(BOOK_CATEGORIES).toContain(s.books);
    for (const l of s.links) {
      if (String(l.href).startsWith('/academy/subject/')) expect(subjects).toContain(l.href);
    }
  }
  expect(new Set(SCIENCES.map((s) => s.id)).size).toBe(SCIENCES.length);
});
