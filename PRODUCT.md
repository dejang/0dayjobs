# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Job seekers in any field or role. The product is public, not limited to software engineers and not a personal tool.

## Product Purpose

0dayjobs helps people find open roles and apply for them on the employer's own site. It finds companies through their applicant tracking system (ATS) boards and reads job listings from those boards.

The product is the dashboard, where people search for jobs, and a Chrome and Firefox extension that reads the application a person is on and tailors their resume to it through their own AI provider. Both are free, because nobody should be forced into a subscription to find a job, least of all someone who has lost one.

Open: how success is measured.

## Positioning

- **Wider discovery.** Surfaces companies and roles that aggregators miss, found from the ATS boards themselves.
- **Straight from source.** Listings come from the company's own board: no reposts, ads or sponsored ranking in the listings.
- **Freshness.** New roles show up soon after publishing, so people can apply early.
- **Free and open.** No subscription and nothing to pay to anyone: the extension also works with an AI provider that runs free on the person's computer. The code is open source under AGPL-3.0, built by people who need it.

These are the intended position. None has been measured or compared with another product yet.

## Operating Context

- People use 0dayjobs in a web browser, desktop first; phones are secondary.
- Every dashboard page needs an account. People log in with LinkedIn or Google; there is no email log in, and the first log in creates the account.
- The same verified email is the same account, whichever provider confirms it. Without a verified email there is no account, and log in messages never reveal whether one exists.
- Apply opens the employer's application page. 0dayjobs does not submit applications.
- The landing page is public and opens at `/`, the dashboard at `/dashboard`. `/log-in` is the landing page with log in open.
- The Chrome and Firefox extension is planned. It has no store pages yet, so the landing page describes it without a link:
  - On the application page, it tailors the person's resume to that specific job, through their own AI provider. At least one way of using it costs nothing.
  - When the person clicks apply, it marks the job as applied in 0dayjobs.

## Capabilities and Constraints

Built:

- `crates/scout` (Rust) finds company slugs through Common Crawl and has adapters for Ashby, Greenhouse, Lever, Workable and SmartRecruiters. The run cycle currently uses Ashby only, fetches the first company found and prints the jobs.
- A job record has provider, company slug, title and listing URL. Company name, location, remote flag, workplace type, department, published and updated dates, apply URL, description and a link to the full description may be missing. Dates and description formats vary by provider.
- A job record has no salary field.
- `packages/design-system` is `pane-ui`, a React kit built on Base UI, with a playground.
- `apps/dashboard` builds two separate bundles: the landing page, which holds log in, and the dashboard, which is an empty scaffold.

Job matching is planned, not offered. It will be free too.

Not built: the log in backend, the rest of the web app, the browser extension, and any storage of jobs or applications.

Open:

- How resume customization works and where resumes are kept.
- How the extension detects a click on apply across employer sites, and what happens when the extension is not installed.
- Saved, archived, notes and activity, which appear in the playground's sample screen but are not confirmed features.
- Deployment. (The web app is React, TypeScript and Vite.)
- Whether "no ads or paid ranking" is a permanent promise or only describes the listings today.
- The site's address, which link previews need.

## Brand Commitments

- The product's name is 0dayjobs: lowercase, one word, starting with a zero. "0day" is the day a role is posted.
- The logo is a page-a-day calendar showing 0, its bottom right corner folding up. It is label color, and only the fold is the accent. The full logo is for where people first meet the name; the short one, where the calendar is the name's zero, is for inside the app.
- App UI is built with `pane-ui` and follows `packages/design-system/GUIDELINES.md`, including its content voice: short, calm, concrete; sentence case; addresses the person as "you", never speaks as "we" or "I".
- The landing page has its own world, Isotype picture statistics: a row of people in every trade, where red is only ever the person. It is documented in `apps/dashboard/DESIGN.md`. The app keeps Pane.
- The landing page's voice is blunt and warm, without swearing. It speaks as "we", and as "I" only where Dejan signs. It is never a startup selling something, pity or doom, only for programmers, or a protest poster.

## Evidence on Hand

- Sample screen: `packages/design-system/playground/gallery.jsx` and `packages/design-system/docs/components/JobBoard.md`.
- The jobs, salaries, counts and company details in that screen are invented, including those shown under real company names. Its "Application sent" toast and Undo contradict the confirmed Apply behavior and are not a reference for it.
- The landing page's copy describes the finished product and is for publishing once the dashboard, log in and the extension work.
- There are no users, testimonials, press, coverage numbers, freshness figures or benchmarks. Future work must not invent them.

## Product Principles

1. The employer's own listing is the source of truth, and the person always applies there.
2. Show what the source provides. A missing field is missing, never guessed.
3. Getting to a new role early matters, so when a role was published is part of the information.
4. Serve every kind of job seeker; do not assume a technical reader or a software role.
5. "Applied" records the person's click, seen by the extension. It is not proof that the employer received an application, so the product never says it was sent.

## Accessibility & Inclusion

No product-wide standard has been set. `pane-ui`'s guidelines cover contrast, keyboard access and reduced motion for UI built with the kit.
