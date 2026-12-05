import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchBar } from "@/search-bar";
import { JobListProvider, Status, useJobResults, usePagination, usePaginationDisplayLabel, useRequestStatus, useSelectedJob } from "./state";

type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Builds a minimal job as sent by the API. */
function apiJob(id: string, title: string) {
  return {
    id,
    provider: "greenhouse",
    company_slug: "acme",
    company_name: "Acme",
    title,
    location: "Berlin",
    is_remote: true,
    workplace_type: "remote",
    department: null,
    published_at: "2024-05-01T00:00:00Z",
    updated_at: "2024-05-01T00:00:00Z",
    url: `https://acme.example.com/jobs/${id}`,
    apply_url: null,
    description: null,
    created_at: "2024-05-01T00:00:00Z",
  };
}

function listResponse(jobs: unknown[], nextCursor: string | null, totalCount: number = jobs.length) {
  return new Response(
    JSON.stringify({ items: jobs, next_cursor: nextCursor, total_count: totalCount }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

/**
 * Reads the jobs store through its public hooks only. It exists so the test can
 * see what a user sees: the rendered list and the pagination the UI offers.
 */
function Probe(): ReactElement {
  const status = useRequestStatus();
  const jobs = useJobResults();
  const [page, setPage] = usePagination();
  const [selected, setSelected] = useSelectedJob();
  const label = usePaginationDisplayLabel();

  if (status === Status.Loading) return <p data-testid="status">Loading</p>;
  if (status === Status.Error) return <p data-testid="status">Error</p>;

  return (
    <div>
      <p data-testid="page">{page}</p>
      <p data-testid="label">{label}</p>
      <p data-testid="selected">{selected === null ? "none" : String(selected)}</p>
      <ul data-testid="titles">
        {jobs.map((job) => (
          <li key={job.id}>{job.title}</li>
        ))}
      </ul>
      <button type="button" data-testid="next" onClick={() => setPage(page + 1)}>
        Next
      </button>
      <button type="button" data-testid="select" onClick={() => setSelected(0)}>
        Select first
      </button>
    </div>
  );
}

describe("job search", () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
  let holdRemoteResponses: Array<() => void> | null;

  const urlAt = (i: number): URL => {
    const call = fetchMock.mock.calls[i];
    if (call === undefined) throw new Error(`expected fetch call ${i} to exist`);
    return new URL(String(call[0]), "http://localhost/jobs");
  };

  const titles = (): string[] =>
    Array.from(container.querySelectorAll('[data-testid="titles"] li')).map(
      (li) => li.textContent ?? "",
    );

  const page = (): string =>
    container.querySelector('[data-testid="page"]')?.textContent ?? "";

  const label = (): string =>
    container.querySelector('[data-testid="label"]')?.textContent ?? "";

  const selected = (): string =>
    container.querySelector('[data-testid="selected"]')?.textContent ?? "";

  /** Clicks a rendered control the way a user would. */
  const click = async (selector: string) => {
    const button = container.querySelector<HTMLButtonElement>(selector);
    if (button === null) throw new Error(`no element matches ${selector}`);
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };

  const remoteToggle = (): string =>
    container.querySelector("button[aria-pressed]")?.textContent ?? "";

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    fetchMock = vi.fn<Fetch>();
    holdRemoteResponses = null;
    vi.stubGlobal("fetch", fetchMock);
    // Faithful to the backend: page 1+ is reached only via a cursor.
    fetchMock.mockImplementation(async (input, init) => {
      const u = new URL(String(input), "http://localhost/jobs");
      const remote = u.searchParams.get("remote") === "true";
      const cursor = u.searchParams.get("cursor");
      if (!remote) {
        if (cursor === null) return listResponse([apiJob("1", "Local Job A")], "cursor-page-2", 2);
        if (cursor === "cursor-page-2") return listResponse([apiJob("2", "Local Job B")], "cursor-page-3", 2);
        throw new Error(`unexpected cursor ${cursor}`);
      }
      const held = holdRemoteResponses;
      if (cursor === null) {
        if (held !== null) {
          return new Promise<Response>((resolve, reject) => {
            const signal = init?.signal ?? null;
            const abort = () =>
              reject(new DOMException("The operation was aborted.", "AbortError"));
            if (signal?.aborted === true) {
              abort();
              return;
            }
            signal?.addEventListener("abort", abort, { once: true });
            held.push(() => {
              signal?.removeEventListener("abort", abort);
              resolve(listResponse([apiJob("3", "Remote Job A")], "cursor-page-2"));
            });
          });
        }
        return listResponse([apiJob("3", "Remote Job A")], "cursor-page-2");
      }
      // Any other cursor is a stale one from the previous search: the backend
      // resumes wherever that points and the list starts mid-stream.
      return listResponse([apiJob("4", "Head of Brand")], null);
    });

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("never selects a job on its own, even after a search or page change", async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <JobListProvider>
            <SearchBar />
            <Probe />
          </JobListProvider>
        </MemoryRouter>,
      );
    });

    expect(selected()).toBe("none");

    await click('[data-testid="select"]');
    expect(selected()).toBe("0");

    await click('[data-testid="next"]');
    expect(selected()).toBe("none");

    expect(remoteToggle()).toBe("Remote");
    await click("button[aria-pressed]");
    expect(selected()).toBe("none");
  });

  it("restarts a new search at the first page instead of resuming the old cursor", async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <JobListProvider>
            <SearchBar />
            <Probe />
          </JobListProvider>
        </MemoryRouter>,
      );
    });

    // The first search hits the API without a cursor.
    expect(urlAt(0).searchParams.get("remote")).toBe("false");
    expect(urlAt(0).searchParams.get("cursor")).toBe(null);
    expect(urlAt(0).searchParams.get("limit")).toBe("25");
    expect(titles()).toEqual(["Local Job A"]);
    expect(page()).toBe("0");
    expect(label()).toBe("1 of 2 jobs");

    // Paginate forward, the way the pagination controls do.
    await click('[data-testid="next"]');
    expect(urlAt(1).searchParams.get("cursor")).toBe("cursor-page-2");
    expect(titles()).toEqual(["Local Job B"]);
    expect(page()).toBe("1");
    expect(label()).toBe("2 of 2 jobs");

    // Toggling "Remote" starts a new search: it must not resume from the cursor
    // left over by the previous search — the list starts at the first remote job.
    expect(remoteToggle()).toBe("Remote");
    await click("button[aria-pressed]");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(urlAt(2).searchParams.get("remote")).toBe("true");
    expect(urlAt(2).searchParams.get("cursor")).toBe(null);
    expect(titles()).toEqual(["Remote Job A"]);
    expect(page()).toBe("0");
  });

  it("ignores a late response that arrives after a newer search", async () => {
    holdRemoteResponses = [];

    await act(async () => {
      root.render(
        <MemoryRouter>
          <JobListProvider>
            <SearchBar />
            <Probe />
          </JobListProvider>
        </MemoryRouter>,
      );
    });

    expect(titles()).toEqual(["Local Job A"]);

    await click("button[aria-pressed]");
    expect(urlAt(1).searchParams.get("remote")).toBe("true");

    await click("button[aria-pressed]");
    expect(urlAt(2).searchParams.get("remote")).toBe("false");
    expect(titles()).toEqual(["Local Job A"]);

    const lateResponse = holdRemoteResponses.shift();
    if (lateResponse === undefined) {
      throw new Error("no remote response was held back");
    }
    await act(async () => lateResponse());

    expect(container.querySelector('[data-testid="status"]')).toBe(null);
    expect(titles()).toEqual(["Local Job A"]);
    expect(page()).toBe("0");
  });
});
