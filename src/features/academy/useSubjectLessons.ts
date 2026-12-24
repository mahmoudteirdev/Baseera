import { useMemo } from 'react';

import { lessonsFor, type Lesson } from '@/data/content';
import { DEFAULT_STAGE3_LESSONS } from '@/data/stage3Lessons';
import { useContent } from '@/state/content-store';

/** Published lessons of a subject (re-renders when content refreshes). */
export function useSubjectLessons(prefix: string): Lesson[] {
  const lessons = useContent((s) => s.lessons);
  return useMemo(() => {
    const list = lessonsFor(lessons, prefix);
    if (list.length) return list;
    const stage3 = DEFAULT_STAGE3_LESSONS.filter((l) => l.code.startsWith(prefix + '-'));
    if (stage3.length) return stage3;
    return [];
  }, [lessons, prefix]);
}
