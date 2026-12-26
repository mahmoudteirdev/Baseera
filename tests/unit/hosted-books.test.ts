/** Books served with the website: listed beside the published ones, and their files match what the app expects. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOSTED_BOOKS } from '@/data/libraryData';
import { SCIENCES } from '@/data/sciences';
import { cachedItem } from '@/services/content';
import type { EncyclopediaIndex, VolumePayload } from '@/services/encyclopedia';
import { useContent, type LibraryItem } from '@/state/content-store';
import { formatChapterBlocks } from '@/utils/bookFormatter';

const published = { ...HOSTED_BOOKS[0], title: 'نسخة منشورة' } as LibraryItem;

afterEach(() => useContent.setState({ library: [], books: {} }));

test('hosted books stay listed whatever is published, and a published copy wins', () => {
  useContent.setState({ library: [{ ...published, id: 'other' }] });
  expect(cachedItem(HOSTED_BOOKS[0].id)?.title).toBe(HOSTED_BOOKS[0].title);
  useContent.setState({ library: [published] });
  expect(cachedItem(HOSTED_BOOKS[0].id)?.title).toBe('نسخة منشورة');
});

test.each(HOSTED_BOOKS.map((b) => [b.id, b] as const))('%s: files are complete and clean', (id, book) => {
  const read = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'public/books', id, name), 'utf8'));
  const index: EncyclopediaIndex = read('index.json');
  const volume: VolumePayload = read('vol-01.json');

  expect(SCIENCES.some((s) => s.books === book.category)).toBe(true);
  expect(index).toMatchObject({ id, title: book.title, author: book.author, source: book.source, category: book.category, totalPages: book.pages, totalVolumes: 1 });
  expect(volume.chapters).toHaveLength(index.totalChapters);
  const pages = volume.chapters.map((c) => c.page);
  expect(pages).toEqual([...pages].sort((a, b) => a - b));
  for (const c of volume.chapters) {
    const blocks = formatChapterBlocks(c.paragraphs, { reflow: true });
    expect(blocks).toHaveLength(c.paragraphs.length);
    expect(blocks.every((b) => b.kind === 'body')).toBe(true);
    expect(c.title + blocks.map((b) => b.text).join(' ')).not.toMatch(/[A-Za-z#~|<>$_]/);
  }
});
