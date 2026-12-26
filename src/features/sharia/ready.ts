/** Which encyclopedia chapters have content. Pending ones stay out of the list and the knowledge map until published. */
import { SHARIA_TOPICS } from '@/data/structural';
import { useContent } from '@/state/content-store';

/** Chapters bundled in DEFAULT_SHARIA (kept here so the list does not load that large file; checked by a test). */
export const BUNDLED_SHARIA_SLOTS = ['0/0', '0/1', '0/2', '0/3', '0/4'];

/** The chapter a knowledge-map node stands for; published map links only point at plain /sharia. */
const NODE_SLOT: Record<string, string> = {
  taharah: '0/0',
  salah: '0/1',
  zakat: '0/2',
  siyam: '0/3',
  hajj: '0/4',
  muamalat: '1/0',
  ahwal: '2/0',
  mawarith: '3/0',
  qada: '4/0',
  usul: '6/0',
};

export function readyTopics(published: Record<string, unknown>) {
  return SHARIA_TOPICS.map((tp, ti) => ({
    name: tp.name,
    ti,
    subs: tp.subs.map((name, si) => ({ name, si })).filter(({ si }) => isReady(`${ti}/${si}`, published)),
  })).filter((tp) => tp.subs.length > 0);
}

function isReady(slot: string, published: Record<string, unknown>): boolean {
  return !!published[slot] || BUNDLED_SHARIA_SLOTS.includes(slot);
}

/** Where a map link should go: its own chapter when ready, null when there is nothing to read yet. */
export function resolveShariaTarget(nodeId: string, target: string, published: Record<string, unknown>): string | null {
  if (target !== '/sharia' && !target.startsWith('/sharia/')) return target;
  const slot = target === '/sharia' ? NODE_SLOT[nodeId] : target.slice('/sharia/'.length);
  return slot && isReady(slot, published) ? `/sharia/${slot}` : null;
}

export const usePublishedSharia = () => useContent((s) => s.sharia);
