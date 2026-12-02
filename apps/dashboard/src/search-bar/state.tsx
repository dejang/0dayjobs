import { createHook, Store } from "bonsai-react";
import { createContext, useContext, useMemo, useState } from "react";
import type { PropsWithChildren } from "react";

export const DatePostedMapping = new Map<number, string>([
  [0, "Any"],
  [24, "24 hours"],
  [168, "7 days"],
]);

export interface SearchState {
  searchQuery: string;
  place: string;
  datePosted: number;
  remote: boolean;
  isSearching: boolean;
}

export type OnSearch = (searchParams: SearchState) => Promise<void>;

const inialState: SearchState = {
  searchQuery: "",
  place: "",
  datePosted: 0,
  remote: false,
  isSearching: false,
};

class SearchStore extends Store<SearchState> {
  onSearch: OnSearch;
  constructor(initial: SearchState, onSearch: OnSearch) {
    const url = new URL(location.href);
    if (url.pathname === "/jobs") {
      initial = deserialize(url.searchParams);
    }

    super(initial);
    this.onSearch = onSearch;

    this.subscribeWithSelector(
      (s) => s.isSearching,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => {
          this.update({isSearching: false})
        });
      },
    );

    this.subscribeWithSelector(
      (s) => s.datePosted,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => {
          this.update({isSearching: false})
        });
      },
    );

    this.subscribeWithSelector(
      (s) => s.remote,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => {
          this.update({isSearching: false})
        });
      },
    );
  }
}

const SearchContext = createContext<SearchStore | null>(null);

export const SearchProvider = ({
  children,
  onSearch,
}: PropsWithChildren & { onSearch: OnSearch }) => {
  const [state] = useState(new SearchStore(inialState, onSearch));

  return <SearchContext value={state}>{children}</SearchContext>;
};

function useSearchStore(): SearchStore {
  const store = useContext(SearchContext);
  if (store === null) throw new Error("Must be used within a SearchProvider");
  return store;
}

function useSlice<K extends keyof SearchState>(key: K) {
  const store = useSearchStore();
  const useSliceHook = useMemo(
    () =>
      createHook(
        store,
        (s) => s[key],
        (v) => ({ [key]: v }) as Partial<SearchState>,
      ),
    [store, key],
  );
  return useSliceHook();
}

export const useSearchQuery = () => useSlice("searchQuery");
export const useSearchPlace = () => useSlice("place");
export const useDatePosted = () => useSlice("datePosted");
export const useRemote = () => useSlice("remote");
export const useIsSearching = () => useSlice("isSearching");

export function deserialize(params: URLSearchParams): SearchState {
  const hours = Number(params.get("published_within_hours"));
  return {
    searchQuery: params.get("q") || inialState.searchQuery,
    place: params.get("location") || inialState.place,
    datePosted: DatePostedMapping.has(hours) ? hours : inialState.datePosted,
    remote: params.get("remote") === "true",
    isSearching: false,
  };
}

export function serialize(state: SearchState): string {
  const urlParams = new URLSearchParams();
  let { searchQuery, place, datePosted, remote } = state;

  searchQuery = searchQuery.trim();
  place = place.trim();

  if (searchQuery) {
    urlParams.append("q", searchQuery);
  }

  if (place) {
    urlParams.append("location", place);
  }

  urlParams.append("remote", `${remote}`);

  if (datePosted > 0) {
    urlParams.append("published_within_hours", `${datePosted}`);
  }

  return urlParams.toString();
}
