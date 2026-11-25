# storage

0dayjobs' Postgres database, through [Diesel](https://diesel.rs) and diesel-async. Needs Postgres 14 or later.

`StorageBuilder` sets up a `Storage`, which holds a connection pool and runs the migrations. Each table has a model whose methods take a connection, so several calls can share one transaction.

| Table | Model | Columns |
| --- | --- | --- |
| `users` | `User` | `id`, `fname`, `lname` (optional), `email`, `date_joined` |

The database fills in `id` and `date_joined`. Emails are unique and compared without regard to case.

## Use it

```rust
let storage = StorageBuilder::new(database_url).build()?;

let mut connection = storage.connection().await?;
let user = User::create(&mut connection, &new_user).await?;
let found = User::find(&mut connection, user.id).await?;
let found = User::find_by_email(&mut connection, "ada@example.com").await?;
let updated = user.update(&mut connection, &changes).await?;
let deleted = user.delete(&mut connection).await?;
```

`find`, `find_by_email` and `update` return `None` when there is no such user; `delete` returns `false`. In `UserChanges`, a field left as `None` keeps its value, and `lname: Some(None)` removes the last name. An email that is already taken gives `StorageError::AlreadyExists`.

| Builder option | Default | |
| --- | --- | --- |
| `ca_file` | the system's certificates | PEM file to trust instead, for a host with its own certificate authority |
| `max_connections` | 10 | Per `Storage`. Keep the total over all instances under the server's limit. |
| `connection_timeout` | 5 seconds | For each step of getting a connection: waiting for a free one, opening it, checking it |
| `query_timeout` | 30 seconds | The server cancels a query that runs longer. `None` for no limit. Migrations have none. |
| `idle_transaction_timeout` | 60 seconds | The server ends a transaction left idle for longer. `None` for no limit. |
| `keepalive` | 10 seconds | How long a connection is silent before it is probed, and between probes |

Settings in the URL's `options` win over the two time limits.

## TLS

Connections use TLS and verify the server's certificate and host name. They never fall back to plaintext. Add `?sslmode=disable` to the URL to turn TLS off, as the local `.env` does. `verify-ca` and `verify-full` are not accepted; `require`, the default here, already verifies in full.

## Logs

The crate logs through [tracing](https://docs.rs/tracing); the program that uses it installs the subscriber.

| Level | What |
| --- | --- |
| error | A failed connection, query or migration |
| info | Migrations applied |
| debug | A new connection; a value that already exists |

Every call has a span, such as `user.update`, with the user's id. Emails, names and passwords are never logged by this crate. Keep the `tokio_postgres` target above debug: at debug it logs query parameters.

## Run it locally

From the repo root, with Postgres running (`docker compose up -d --wait`):

```sh
set -a; . ./.env; set +a                                          # sets DATABASE_URL
cargo run -p storage --bin migrate -- crates/storage/migrations   # set up the database
cargo test -p storage                                             # a throwaway database per test
```

## Deploy

Run the migrations before starting a new version of the app:

```sh
docker build -f crates/storage/Dockerfile -t 0dayjobs-migrate .
docker run --rm -e DATABASE_URL 0dayjobs-migrate
```

| Variable | |
| --- | --- |
| `DATABASE_URL` | `postgres://user:password@host:port/database` |
| `DATABASE_CA_FILE` | Optional. PEM file inside the container, as `ca_file` above. |
| `RUST_LOG` | Optional. Log filter; `info` when not set. Logs go to stderr. |

Several runs at once take turns. The role must own the database or be allowed to create in it.

Any host that runs containers and any Postgres with TLS will do. Through a transaction pooler, such as Hyperdrive or Neon's `-pooler` endpoint, set both time limits to `None`, because the pooler rejects them, and set them on the role instead:

```sql
ALTER ROLE app SET statement_timeout = '30s';
ALTER ROLE app SET idle_in_transaction_session_timeout = '60s';
```

Migrations always need a direct connection: they hold a session lock.

### Cloudflare

Cloudflare Containers run `linux/amd64` images, so build with `--platform linux/amd64`. They reach Postgres directly when `enableInternet` is on. Postgres runs elsewhere; one that sleeps when idle, such as Neon, costs least, and the pool runs no queries between requests that would keep it awake. Keep `max_connections` small, because every container instance has its own pool. Run the migration image from CI or your machine against the direct endpoint.

## Add a migration

Add `migrations/<date>_<name>/` with `up.sql` and `down.sql`, and update `src/schema.rs` to match. Once a migration has been deployed, change it with a new one.
