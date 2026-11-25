# Runs the database migrations. Build from the repo root:
#   docker build -f crates/storage/Dockerfile -t 0dayjobs-migrate .
FROM rust:1-slim-trixie AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY crates crates
RUN cargo build --release --locked --package storage --bin migrate

FROM debian:trixie-slim
RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/migrate /usr/local/bin/migrate
COPY crates/storage/migrations /migrations
USER nobody
CMD ["migrate", "/migrations"]
