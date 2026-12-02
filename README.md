# 0dayjobs

0dayjobs is an open-source job search platform. It collects new job posts directly from employer job boards and shows them in a web application.

## Purpose

The purpose of this project is to:

- Show new job posts on the day that employers publish them.
- Send users directly to the employer job board to apply.
- Keep job search free and open source under the AGPL-3.0 license.

Users can search job posts without an account. With an account, users can save searches. In the future, the project will also let users track job applications and use a browser extension with ATS checks.

## Project structure

This repository is a monorepo with Rust crates and TypeScript packages:

- `crates/scout`: Finds employer job boards through Common Crawl and collects new job posts from Ashby, Greenhouse, Workable, and SmartRecruiters.
- `crates/storage`: Connects to PostgreSQL and runs database migrations.
- `crates/dashboard`: Runs the HTTP API server for job search, statistics, saved searches, and Google or LinkedIn sign-in.
- `apps/dashboard`: Contains the React and Vite web application.
- `packages/design-system`: Contains `pane-ui`, a React library of UI components.

## Before you start

Install these tools on your local computer before you start:

- Node.js (version 22 or higher)
- pnpm (version 11.22.0)
- Rust and Cargo (with support for Rust edition 2024)
- Docker and Docker Compose

## Install on a local computer

Run all commands from the root directory of the repository.

1. Install the JavaScript packages:

   ```sh
   pnpm install
   ```

2. Build `pane-ui`:

   ```sh
   pnpm --filter pane-ui build
   ```

   The web application imports compiled files from `packages/design-system/dist`.

3. Copy the example environment file:

   ```sh
   cp .env.example .env
   ```

4. Open `.env`. Set values for these necessary variables:

   - `POSTGRES_PASSWORD`: Password for the local PostgreSQL database.
   - `JWT_SECRET`: Secret string with a minimum length of 32 bytes.
   - `LINKED_IN_APP_CLIENT_ID` and `LINKED_IN_APP_SECRET`: OAuth credentials for LinkedIn sign-in.
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: OAuth credentials for Google sign-in.

5. Start the local PostgreSQL database:

   ```sh
   docker compose up -d --wait
   ```

   Docker starts PostgreSQL on `127.0.0.1:5433`.

6. Load the environment variables. Then run the database migrations:

   ```sh
   set -a; . ./.env; set +a
   cargo run -p storage --bin migrate -- crates/storage/migrations
   ```

## Run on a local computer

1. Optional: Run `scout` to collect new job posts into the local database:

   ```sh
   cargo run -p scout
   ```

   `scout` reads `.env` automatically and gets live data from Common Crawl and supported ATS boards.

2. Load the environment variables in a terminal. Then start the API server:

   ```sh
   set -a; . ./.env; set +a
   cargo run -p dashboard
   ```

   The API server listens on `http://127.0.0.1:3000`.

3. Start the web application in a second terminal:

   ```sh
   pnpm --filter dashboard dev
   ```

4. Open `http://localhost:5174` in a web browser.

## License

0dayjobs uses the [AGPL-3.0-only](./LICENSE) license.
