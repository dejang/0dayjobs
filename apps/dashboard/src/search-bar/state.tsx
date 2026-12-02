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
  skills: string[];
  datePosted: number;
  remote: boolean;
  isSearching: boolean;
}

export type OnSearch = (searchParams: SearchState) => Promise<void>;

const inialState: SearchState = {
  searchQuery: "",
  place: "",
  skills: [],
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
        this.onSearch(snapshot).then(() => this.update({ isSearching: false }));
      },
    );

    this.subscribeWithSelector(
      (s) => s.datePosted,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => this.update({ isSearching: false }));
      },
    );

    this.subscribeWithSelector(
      (s) => s.remote,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => this.update({ isSearching: false }));
      },
    );

    this.subscribeWithSelector(
      (s) => s.skills,
      () => {
        const snapshot = this.getSnapshot();
        this.onSearch(snapshot).then(() => this.update({ isSearching: false }));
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
  return useMemo(
    () =>
      createHook(
        store,
        (s) => s[key],
        (v) => ({ [key]: v }) as Partial<SearchState>,
      ),
    [store, key],
  )();
}

export const useSearchQuery = () => useSlice("searchQuery");
export const useSearchPlace = () => useSlice("place");
export const useDatePosted = () => useSlice("datePosted");
export const useRemote = () => useSlice("remote");
export const useSkills = () => useSlice("skills");
export const useIsSearching = () => useSlice("isSearching");

/** Normalizes a typed skill: strips stray commas, collapses whitespace. */
export function normalizeSkill(skill: string): string {
  return skill.replace(/,/g, " ").trim().replace(/\s+/g, " ");
}

/** Dedupes skills case-insensitively, keeping the first spelling. */
export function normalizeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const skill of skills) {
    const normalized = normalizeSkill(skill);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

export function deserialize(params: URLSearchParams): SearchState {
  const hours = Number(params.get("published_within_hours"));
  return {
    searchQuery: params.get("q") || inialState.searchQuery,
    place: params.get("location") || inialState.place,
    skills: normalizeSkills((params.get("skills") ?? "").split(",")),
    datePosted: DatePostedMapping.has(hours) ? hours : inialState.datePosted,
    remote: params.get("remote") === "true",
    isSearching: false,
  };
}

export function serialize(state: SearchState): string {
  const urlParams = new URLSearchParams();
  const searchQuery = state.searchQuery.trim();
  const place = state.place.trim();
  const skills = normalizeSkills(state.skills);

  if (searchQuery) {
    urlParams.append("q", searchQuery);
  }

  if (place) {
    urlParams.append("location", place);
  }

  if (skills.length > 0) {
    urlParams.append("skills", skills.join(","));
  }

  urlParams.append("remote", `${state.remote}`);

  if (state.datePosted > 0) {
    urlParams.append("published_within_hours", `${state.datePosted}`);
  }

  return urlParams.toString();
}
