import { useSearchParams } from 'react-router';

/** The selected tab lives in the address, so the Back button and links work. */
export function useTab<T extends string>(tabs: readonly T[], fallback: T): [T, (tab: T) => void] {
  const [params, setParams] = useSearchParams();
  const wanted = params.get('onglet') as T | null;
  const tab = wanted && tabs.includes(wanted) ? wanted : fallback;
  return [tab, (next) => setParams({ onglet: next }, { replace: true })];
}
