/** Arabic/Latin search normalisation: hamza forms, taa marbuta, alif maqsura, case, diacritics. */
export function normalizeSearch(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    // Latin accents; Arabic harakat, hamza/madda marks split off by NFD, dagger alif, tatweel.
    .replace(/[\u0300-\u036f\u064B-\u0655\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}
