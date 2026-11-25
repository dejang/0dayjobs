# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Job seekers in any field or role. The product is public, not limited to software engineers and not a personal tool.

## Product Purpose

0dayjobs helps people find open roles and apply for them on the employer's own site. It finds companies through their applicant tracking system (ATS) boards and reads job listings from those boards.

Open: how success is measured.

## Positioning

- **Wider discovery.** Surfaces companies and roles that aggregators miss, found from the ATS boards themselves.
- **Straight from source.** Listings come from the company's own board: no reposts, ads or sponsored ranking in the listings.
- **Freshness.** New roles show up soon after publishing, so people can apply early.

These are the intended position. None has been measured or compared with another product yet.

## Operating Context

- People use 0dayjobs in a web browser, desktop first; phones are secondary.
- Every dashboard page needs an account. People log in with LinkedIn or Google; there is no email log in, and the first log in creates the account.
- The same verified email is the same account, whichever provider confirms it. Without a verified email there is no account, and log in messages never reveal whether one exists.
- Apply opens the employer's application page. 0dayjobs does not submit applications.
- A companion Chrome and Firefox extension is planned:
  - On the application page, it lets the person customize their resume for that specific job.
  - When the person clicks apply, it marks the job as applied in 0dayjobs.

## Capabilities and Constraints

Built:

- `crates/scout` (Rust) finds company slugs through Common Crawl and has adapters for Ashby, Greenhouse, Lever, Workable and SmartRecruiters. The run cycle currently uses Ashby only, fetches the first company found and prints the jobs.
- A job record has provider, company slug, title and listing URL. Company name, location, remote flag, workplace type, department, published and updated dates, apply URL, description and a link to the full description may be missing. Dates and description formats vary by provider.
- A job record has no salary field.
- `packages/design-system` is `pane-ui`, a React kit built on Base UI, with a playground.
- `apps/dashboard` builds two separate bundles: the log in screen, and the dashboard, which is an empty scaffold.

Not built: the log in backend, the rest of the web app, the browser extension, and any storage of jobs or applications.

Open:

- How resume customization works and where resumes are kept.
- How the extension detects a click on apply across employer sites, and what happens when the extension is not installed.
- Saved, archived, notes and activity, which appear in the playground's sample screen but are not confirmed features.
- Deployment. (The web app is React, TypeScript and Vite.)
- Business model, and whether "no ads or paid ranking" is a permanent promise or only describes the listings today.

## Brand Commitments

- The product's name is 0dayjobs: lowercase, one word, starting with a zero. "0day" is the day a role is posted.
- The logo is a page-a-day calendar showing 0, its bottom right corner folding up. It is label color, and only the fold is the accent. The full logo is for where people first meet the name; the short one, where the calendar is the name's zero, is for inside the app.
- App UI is built with `pane-ui` and follows `packages/design-system/GUIDELINES.md`, including its content voice: short, calm, concrete; sentence case; addresses the person as "you", never speaks as "we" or "I".

Open: marketing identity.

## Evidence on Hand

- Sample screen: `packages/design-system/playground/gallery.jsx` and `packages/design-system/docs/components/JobBoard.md`.
- The jobs, salaries, counts and company details in that screen are invented, including those shown under real company names. Its "Application sent" toast and Undo contradict the confirmed Apply behavior and are not a reference for it.
- There are no users, testimonials, press, coverage numbers, freshness figures or benchmarks. Future work must not invent them.

## Product Principles

1. The employer's own listing is the source of truth, and the person always applies there.
2. Show what the source provides. A missing field is missing, never guessed.
3. Getting to a new role early matters, so when a role was published is part of the information.
4. Serve every kind of job seeker; do not assume a technical reader or a software role.
5. "Applied" records the person's click, seen by the extension. It is not proof that the employer received an application, so the product never says it was sent.

## Accessibility & Inclusion

No product-wide standard has been set. `pane-ui`'s guidelines cover contrast, keyboard access and reduced motion for UI built with the kit.
