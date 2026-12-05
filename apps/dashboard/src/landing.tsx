import { type ReactNode } from "react";
import { LinkButton } from "@/shared/linkbutton";
import { Logo } from "@/shared/logo";
import logo from '@/shared/assets/logo.svg?raw';
import { SearchBar } from "@/search-bar";
import { useNavigate } from "react-router";
import { SearchProvider, type SearchState, serialize } from "@/search-bar/state";

export function Landing() {
  const navigate = useNavigate();

  return (
    <div className="landing flex flex-1 flex-col w-full antialiased [&_*::selection]:bg-accent [&_*::selection]:text-on-accent">
      <a
        className="absolute left-(--edge) -top-20 z-2 inline-flex items-center h-(--control-lg) px-4 rounded-sm bg-surface-control text-label shadow-(--elevation-popover) no-underline focus:top-3 max-narrow:min-h-11 focus-visible:outline-none focus-visible:rounded-sm focus-visible:shadow-(--elevation-focus)"
        href="#work"
      >
        Skip to finding a job
      </a>
      <main>
        <section
          id="work"
          className="grid gap-12 pt-[clamp(3rem,12vh,8rem)] pb-[clamp(4rem,14vh,9rem)] max-wide:gap-9"
          aria-labelledby="headline"
        >
          <h1 id="headline" className="type-display-hero text-balance">
            See a job the day it’s posted.
          </h1>
          <SearchProvider onSearch={async (state: SearchState) => {
            const query = serialize(state);
            navigate(`/jobs?${query}`);
          }}>
            <SearchBar />
          </SearchProvider>
        </section>

        <section className="border-t border-separator py-28 max-wide:py-18" aria-label="Where listings come from">
          <p className="type-display-lede text-pretty">
            Listings come straight from the employer’s own job board, and you apply on their site.
          </p>
        </section>

        <Part id="account" title="With an account">
          <ul className="grid border-b border-separator">
            <AccountLine>Save your searches.</AccountLine>
            <AccountLine>Track your applications.</AccountLine>
            <AccountLine>Get the Chrome extension and its ATS checks.</AccountLine>
          </ul>
        </Part>

        <Part id="why" title="Why it’s free">
          <div className="grid gap-5 max-w-160 type-display-part [&>p]:text-pretty">
            <p>I don’t believe anyone should be forced into a subscription to find a job, least of all someone who has just lost one.</p>
            <p>What job sites charge for is basic, and can now be built with AI.</p>
            <p>People are being let go left and right, and the job market is brutal. We only have each other.</p>
            <p className="font-semibold">Dejan</p>
          </div>
        </Part>

        <Part id="source" title="Open source">
          <div className="grid gap-5 max-w-160 type-display-part [&>p]:text-pretty">
            <p>0dayjobs is open source under AGPL-3.0. Read it, use it, change it, run your own.</p>
            <p className="flex flex-wrap gap-2 mt-1">
              <LinkButton className="h-(--control-lg) px-4" href="https://github.com/dejang/0dayjobs">
                Open GitHub
              </LinkButton>
              <LinkButton className="h-(--control-lg) px-4 bg-transparent shadow-none" href="https://github.com/dejang/0dayjobs/issues">
                Report a problem
              </LinkButton>
            </p>
          </div>
        </Part>
      </main>

      <footer className="flex flex-wrap items-center gap-y-3 gap-x-6 border-t border-separator py-6 type-callout">
        <Logo artwork={logo} title="0dayjobs" className="h-4 mr-auto" />
        <nav
          className="flex flex-wrap gap-6 [&>a]:text-label-secondary [&>a]:no-underline [&>a]:transition-colors [&>a]:hover:text-label [&>a]:focus-visible:outline-none [&>a]:focus-visible:rounded-sm [&>a]:focus-visible:shadow-(--elevation-focus) max-narrow:[&>a]:inline-flex max-narrow:[&>a]:items-center max-narrow:[&>a]:min-h-11"
          aria-label="Footer"
        >
          <a href="https://github.com/dejang/0dayjobs/issues">Report a problem</a>
          <a href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</a>
        </nav>
      </footer>

    </div>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-16 gap-y-6 border-t border-separator py-24 max-wide:grid-cols-1 max-wide:py-18"
      id={id}
      aria-labelledby={id + '-title'}
    >
      <h2 id={id + '-title'} className="type-display-section">
        {title}
      </h2>
      {children}
    </section>
  );
}

function AccountLine({ children }: { children: ReactNode }) {
  return <li className="py-6 border-t border-separator type-display-lede">{children}</li>;
}
