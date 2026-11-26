use std::{future::Future, path::Path, pin::Pin};

use diesel::sql_query;
use diesel_async::{
    AsyncConnection, AsyncMigrationHarness, AsyncPgConnection, RunQueryDsl, SimpleAsyncConnection,
    pooled_connection::deadpool::{Object, Pool},
};
use diesel_migrations::{FileBasedMigrations, MigrationHarness};
use tracing::{error, info, instrument};

use crate::error::{Result, StorageError};

pub type Connection = Object<AsyncPgConnection>;

#[derive(Clone)]
pub struct Storage {
    pool: Pool<AsyncPgConnection>,
}

impl Storage {
    pub(crate) fn new(pool: Pool<AsyncPgConnection>) -> Self {
        Self { pool }
    }

    #[instrument(name = "storage.connection", skip_all)]
    pub async fn connection(&self) -> Result<Connection> {
        self.pool
            .get()
            .await
            .inspect_err(|error| error!(?error, "could not get a connection"))
            .map_err(Into::into)
    }

    #[instrument(name = "storage.transaction", skip_all)]
    pub async fn transaction<T, F>(&self, body: F) -> Result<T>
    where
        T: Send,
        F: for<'a> FnOnce(
                &'a mut AsyncPgConnection,
            ) -> Pin<Box<dyn Future<Output = Result<T>> + Send + 'a>>
            + Send,
    {
        let mut connection = self.connection().await?;
        (*connection)
            .transaction(async move |conn| body(conn).await)
            .await
    }

    #[instrument(name = "storage.migrate", skip_all)]
    pub async fn migrate(&self, directory: impl AsRef<Path>) -> Result<()> {
        let migrations = FileBasedMigrations::from_path(directory)
            .inspect_err(|error| error!(%error, "could not read the migrations"))?;
        // Taken out of the pool, so it closes afterwards and the lock goes with it, even on failure.
        let mut connection = Object::take(self.connection().await?);
        connection
            .batch_execute("SET statement_timeout = 0; SET idle_in_transaction_session_timeout = 0")
            .await?;
        // Instances that start together take turns. The lock is per database.
        sql_query(
            "SELECT pg_advisory_lock(oid::bigint) FROM pg_database WHERE datname = current_database()",
        )
        .execute(&mut connection)
        .await?;
        let mut harness = AsyncMigrationHarness::new(connection);
        // The harness blocks, so it must not run on a runtime worker.
        let applied = tokio::task::spawn_blocking(move || {
            harness
                .run_pending_migrations(migrations)
                .map(|applied| applied.iter().map(ToString::to_string).collect::<Vec<_>>())
                .map_err(StorageError::Migration)
        })
        .await?
        .inspect_err(|error| error!(?error, "migration failed"))?;

        info!(?applied, "migrations are up to date");
        Ok(())
    }
}
