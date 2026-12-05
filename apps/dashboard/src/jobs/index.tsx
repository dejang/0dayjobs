import { LogInPopover } from "@/log-in/log-in-popover";
import { SearchBar } from "@/search-bar";
import { useIsMobile } from "@/shared/use-is-mobile";
import { useAuthSession } from "@/state/auth-store";
import {
  Status,
  useRequestStatus,
  useJobResults,
  useSelectedJob,
  type Job,
  JobListProvider,
  useTotalCount,
  usePagination,
  useMoreResults,
} from "./state";
import { Button, buttonClasses } from "pane-ui/atoms/button";
import { Spinner } from "pane-ui/atoms/spinner";
import { cx } from "pane-ui/cx";
import { JobDescription } from "./job-description";
import { Icon } from "pane-ui/atoms/icon";

export function Jobs() {
  return (
    <JobListProvider>
      <div className="page-pinned flex flex-col flex-1 min-h-0 w-full pt-3">
        <SearchBar />
        <ResultsHeader />
        <JobsInternal />
      </div>
    </JobListProvider>
  );
}

function onSave() {}

function ResultsHeader() {
  const totalCount = useTotalCount();
  const [authSession] = useAuthSession();

  const savedMatch = false;
  const saveDestination = "";

  return (
    <div className="flex-none flex w-full items-center justify-between gap-x-4 gap-y-2 mt-6 mb-3">
      <p
        className="m-0 type-display-band text-label-secondary tabular-nums"
        aria-live="polite"
      >
        {totalCount === null
          ? " "
          : totalCount === 1
            ? "1 job"
            : `${totalCount.toLocaleString("en")} jobs`}
      </p>
      {authSession ? (
        <Button icon={savedMatch ? "check" : "bookmark"} onClick={onSave}>
          {savedMatch ? "Saved" : "Save this search"}
        </Button>
      ) : (
        <LogInPopover
          align="end"
          say="Log in to save this search."
          destination={saveDestination}
          trigger={<Button icon="bookmark">Save this search</Button>}
        />
      )}
    </div>
  );
}

function JobsInternal() {
  const requestStatus = useRequestStatus();

  const results = useJobResults();
  const [selectedJobIndex, setSelectedJobIndex] = useSelectedJob();
  const [page, setPage] = usePagination();
  const hasMore = useMoreResults();
  const isMobile = useIsMobile();

  const effectiveIndex =
    selectedJobIndex ?? (isMobile || results.length === 0 ? null : 0);
  const selectedJob =
    effectiveIndex !== null ? (results[effectiveIndex] ?? null) : null;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <h1 className="sr-only">Jobs</h1>

      <div className="flex-1 min-h-0 grid gap-6 w-full pb-6 split:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] split:grid-rows-[minmax(0,1fr)]">
        <section
          className="min-h-0 -mx-3 px-3 split:overflow-x-hidden split:overflow-y-auto [scrollbar-width:thin] overscroll-contain"
          aria-label="Jobs"
        >
          {requestStatus === Status.Loading ? (
            <div className="grid justify-items-center gap-3 py-16">
              <Spinner size="lg" label="Looking for jobs" />
            </div>
          ) : requestStatus === Status.Error ? (
            <div className="grid justify-items-start gap-3 py-8" role="alert">
              <p className="m-0 type-display-band">Couldn’t load jobs</p>
              {/*<p className="m-0 type-body text-label-secondary">{results.error}</p>
              <Button variant="primary" onClick={() => store.retry()}>
                Try again
              </Button>*/}
            </div>
          ) : results.length === 0 ? (
            <p className="py-8 type-display-band text-label-secondary">
              Nothing posted for this search yet.
            </p>
          ) : (
            <ol className="border-t border-separator">
              {results.map((job, i) => {
                return (
                  <li key={job.id} className="border-b border-separator">
                    <button
                      type="button"
                      className={cx(
                        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 w-[calc(100%_+_1.5rem)] -mx-3 px-3 py-3.5 rounded-sm text-left cursor-default transition-colors hover:bg-fill-hover focus-visible:outline-none focus-visible:shadow-(--elevation-focus)",
                        job.id === selectedJob?.id && "split:bg-fill-selected",
                      )}
                      aria-current={
                        job.id === selectedJob?.id ? "true" : undefined
                      }
                      onClick={() => setSelectedJobIndex(i)}
                    >
                      <span className="min-w-0 type-title-3">
                        {job.title}
                        {/*{application && (
                          <Badge tone="accent" className="ml-2 align-[0.1em]">
                            {statusName(application.status)}
                          </Badge>
                        )}*/}
                      </span>
                      <span className="type-callout text-label-secondary tabular-nums whitespace-nowrap">
                        {job.postedAge}
                      </span>
                      <span className="col-span-2 min-w-0 type-callout text-label-secondary truncate">
                        {job.subtitle}
                      </span>
                    </button>
                  </li>
                );
              })}
              {(page > 0 || hasMore) && (
                <li className="flex items-center justify-between py-4">
                  <Button
                    variant="plain"
                    disabled={page === 0}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="plain"
                    disabled={!hasMore}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </li>
              )}
            </ol>
          )}
        </section>

        {selectedJob !== null && (
          <article
            key={selectedJob.id}
            className={cx(
              "min-h-0 p-8 rounded-lg bg-surface-content shadow-(--elevation-card) split:overflow-y-auto [scrollbar-width:thin] overscroll-contain max-split:fixed max-split:inset-0 max-split:z-(--z-index-dialog) max-split:overflow-y-auto max-split:px-(--edge) max-split:pt-0 max-split:rounded-none max-split:shadow-none",
            )}
            aria-label="Listing"
          >
            <div className="hidden max-split:flex sticky top-0 z-1 items-center h-12 -mx-(--edge) px-(--edge) mb-4 bg-surface-content border-b border-separator">
              <Button
                variant="plain"
                icon="chevron-left"
                className="-ml-3"
                onClick={() => setSelectedJobIndex(null)}
              >
                Back to results
              </Button>
            </div>
            <Listing job={selectedJob} />
          </article>
        )}
      </div>
    </div>
  );
}

interface ListingProps {
  job: Job;
}

function Listing({ job }: ListingProps) {
  return (
    <>
      <h2 className="m-0 type-large-title text-balance">{job.title}</h2>
      <p className="mt-2 mb-0 type-body text-label-secondary">
        {job.subtitle} · Posted {job.postedAge} ago
      </p>
      {job.applyUrl && (
        <div className="flex flex-wrap gap-2 mt-6">
          <a
            className={cx(
              buttonClasses({ variant: "primary", size: "lg" }),
              "gap-2 no-underline hover:no-underline",
            )}
            href={job.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Apply on their site
            <Icon name="external" />
          </a>
        </div>
      )}
      <div className="mt-8 pt-8 border-t border-separator">
        <JobDescription description={job.description} postingUrl={job.url} />
      </div>
    </>
  );
}
