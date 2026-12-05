import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchBar } from "@/search-bar";
import { SearchProvider, type OnSearch, type SearchState } from "@/search-bar/state";

describe("search bar after a failed search", () => {
  let container: HTMLDivElement;
  let root: Root;
  let searches: SearchState[];
  let failNextSearch: boolean;
  let onSearch: ReturnType<typeof vi.fn<OnSearch>>;

  const searchForm = (): HTMLFormElement => {
    const form = container.querySelector<HTMLFormElement>("form[role='search']");
    if (form === null) throw new Error("no search form rendered");
    return form;
  };

  const submitButton = (): HTMLButtonElement => {
    const button = container.querySelector<HTMLButtonElement>(
      "button[type='submit']",
    );
    if (button === null) throw new Error("no submit button rendered");
    return button;
  };

  const submit = async () => {
    await act(async () => {
      searchForm().dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
  };

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();

    searches = [];
    failNextSearch = false;
    onSearch = vi.fn<OnSearch>(async (state: SearchState) => {
      searches.push(state);
      if (failNextSearch) throw new Error("Error loading jobs: 500");
    });

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lets the user search again after a failed search", async () => {
    await act(async () => {
      root.render(
        <SearchProvider onSearch={onSearch}>
          <SearchBar />
        </SearchProvider>,
      );
    });

    expect(submitButton().disabled).toBe(false);

    failNextSearch = true;
    await submit();
    const callsAfterFailure = onSearch.mock.calls.length;
    expect(callsAfterFailure).toBeGreaterThan(0);

    failNextSearch = false;
    expect(submitButton().disabled).toBe(false);

    await submit();
    expect(onSearch.mock.calls.length).toBeGreaterThan(callsAfterFailure);
  });
});