import { useSyncExternalStore } from "react";

const SPLIT_QUERY = "(min-width: 56rem)";

function subscribe(onStoreChange: () => void) {
  const query = window.matchMedia(SPLIT_QUERY);
  query.addEventListener("change", onStoreChange);
  return () => query.removeEventListener("change", onStoreChange);
}

function getSnapshot() {
  return !window.matchMedia(SPLIT_QUERY).matches;
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot);
}