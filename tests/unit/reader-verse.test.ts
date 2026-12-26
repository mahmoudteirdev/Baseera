import { splitVerse } from '@/features/library/readerType';

describe('splitVerse', () => {
  it('splits a numbered verse into its two halves', () => {
    expect(splitVerse('12. صدر البيت * عجز البيت')).toEqual({ n: '12', halves: ['صدر البيت', 'عجز البيت'] });
    expect(splitVerse('صدر البيت ... عجز البيت')).toEqual({ n: '', halves: ['صدر البيت', 'عجز البيت'] });
  });

  it('leaves prose alone', () => {
    expect(splitVerse('إنما الأعمال بالنيات')).toBeNull();
    expect(splitVerse('أول ... ثان ... ثالث')).toBeNull();
    expect(splitVerse(`${'كلمة '.repeat(30)}... تتمة`)).toBeNull();
  });
});
