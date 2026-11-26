import { useCallback, useSyncExternalStore } from 'react';

const getServerSnapshot = () => false;

/** Whether a media query holds. False on the server, so hydration matches prerendered HTML. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onStoreChange);
      return () => media.removeEventListener('change', onStoreChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    getServerSnapshot,
  );
}
