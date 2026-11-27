# syntax=docker/dockerfile:1

FROM rust:1.100-bookworm AS builder

WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates

RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    --mount=type=cache,target=/app/target \
    cargo build --release --locked --bin dashboard --bin scout --bin migrate \
    && mkdir -p /app/out \
    && cp /app/target/release/dashboard /app/target/release/scout /app/target/release/migrate /app/out/ \
    && strip --strip-debug /app/out/dashboard /app/out/scout /app/out/migrate

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --no-create-home app

WORKDIR /app

COPY --from=builder /app/out/dashboard /usr/local/bin/dashboard
COPY --from=builder /app/out/scout /usr/local/bin/scout
COPY --from=builder /app/out/migrate /usr/local/bin/migrate
COPY crates/storage/migrations /app/migrations

USER app

EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/dashboard"]
