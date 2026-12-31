import { useSyncExternalStore } from 'react';

export const PAGES = ['opportunities', 'knowledge', 'sources', 'tracker', 'how-it-works'] as const;
export type Page = (typeof PAGES)[number];
export interface Route { page: Page; params: URLSearchParams }

/** Hash routing keeps deep links working on static hosting, with no server rewrites. */
export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const page = (PAGES as readonly string[]).includes(path) ? (path as Page) : 'opportunities';
  return { page, params: new URLSearchParams(query) };
}
export function hrefFor(page: Page, params: Record<string, string> | URLSearchParams = {}): string {
  const q = new URLSearchParams(params).toString();
  return `#/${page}${q ? `?${q}` : ''}`;
}

const listeners = new Set<() => void>();
const lastHash = new Map<Page, string>();
const remember = () => lastHash.set(parseHash(location.hash).page, location.hash);
const notify = () => { remember(); listeners.forEach((l) => l()); };
window.addEventListener('hashchange', notify);
remember();

/** Where a nav link goes: back to that page as it was left, filters and selection included. */
export const resumeHref = (page: Page): string => lastHash.get(page) || hrefFor(page);

export function navigate(href: string, replace = false): void {
  if (replace) {
    history.replaceState(null, '', href);
    notify();
  } else location.hash = href;
}
/** Merges params into the current page's URL. Null or empty removes a param. */
export function withParams(patch: Record<string, string | null>): string {
  const { page, params } = parseHash(location.hash);
  for (const [k, v] of Object.entries(patch)) {
    if (v) params.set(k, v);
    else params.delete(k);
  }
  return hrefFor(page, params);
}
export function useRoute(): Route {
  const hash = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => location.hash);
  return parseHash(hash);
}
