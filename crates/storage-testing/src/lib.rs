use std::{
    env,
    error::Error,
    future::Future,
    path::{Path, PathBuf},
};

use diesel::{QueryableByName, sql_query, sql_types::Text};
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};
use storage::{Storage, StorageBuilder};
use url::Url;
use uuid::Uuid;

pub type TestError = Box<dyn Error + Send + Sync>;
pub type TestResult = Result<(), TestError>;

#[derive(QueryableByName)]
struct SeededUserId {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
}

pub async fn seed_user(
    conn: &mut AsyncPgConnection,
    fname: &str,
    email: &str,
) -> Result<Uuid, TestError> {
    let row: SeededUserId =
        sql_query("INSERT INTO users (fname, email) VALUES ($1, $2) RETURNING id")
            .bind::<Text, _>(fname)
            .bind::<Text, _>(email)
            .get_result(conn)
            .await?;
    Ok(row.id)
}

pub struct TestDatabase {
    server: Url,
    name: String,
    migrations: PathBuf,
}

impl TestDatabase {
    pub fn from_env() -> Result<Self, TestError> {
        let database_url =
            env::var("DATABASE_URL").map_err(|error| format!("DATABASE_URL: {error}"))?;
        Ok(Self {
            server: Url::parse(&database_url)?,
            name: format!("storage_test_{}", Uuid::new_v4().simple()),
            migrations: Path::new(env!("CARGO_MANIFEST_DIR")).join("../storage/migrations"),
        })
    }

    pub async fn run<F, Fut>(self, test: F) -> TestResult
    where
        F: FnOnce(Storage) -> Fut + Send + 'static,
        Fut: Future<Output = TestResult> + Send + 'static,
    {
        self.run_empty(|url, migrations| async move {
            let storage = StorageBuilder::new(url.as_str()).build()?;
            storage.migrate(migrations).await?;
            test(storage).await
        })
        .await
    }

    // The database is dropped afterwards even when the test panics.
    pub async fn run_empty<F, Fut>(self, test: F) -> TestResult
    where
        F: FnOnce(Url, PathBuf) -> Fut,
        Fut: Future<Output = TestResult> + Send + 'static,
    {
        self.administer(format!("CREATE DATABASE {}", self.name))
            .await?;

        let mut url = self.server.clone();
        url.set_path(&self.name);
        let outcome = tokio::spawn(test(url, self.migrations.clone())).await;

        self.administer(format!("DROP DATABASE {} WITH (FORCE)", self.name))
            .await?;
        outcome?
    }

    async fn administer(&self, statement: String) -> TestResult {
        let mut connection = AsyncPgConnection::establish(self.server.as_str()).await?;
        sql_query(statement).execute(&mut connection).await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::{TestDatabase, TestResult, seed_user};

    #[tokio::test]
    async fn run_provisions_isolated_migrated_database() -> TestResult {
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let id = seed_user(&mut conn, "Test", "test@example.com").await?;
                assert!(!id.is_nil());
                Ok(())
            })
            .await
    }
}
