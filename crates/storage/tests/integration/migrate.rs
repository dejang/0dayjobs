#[cfg(test)]
mod tests {
    use std::process::Command;

    use diesel_async::{AsyncConnection, AsyncPgConnection, SimpleAsyncConnection};
    use storage_testing::TestResult;
    use tokio::task::spawn_blocking;

    use crate::support::{database::test_database, tls::TlsProxy};

    #[tokio::test]
    async fn migrate_sets_up_a_database_over_tls() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let proxy = TlsProxy::start(&url, "localhost").await?;
                let mut migrate = Command::new(env!("CARGO_BIN_EXE_migrate"));
                migrate
                    .arg(migrations)
                    .env("DATABASE_URL", proxy.url.as_str())
                    .env("DATABASE_CA_FILE", &proxy.ca_file)
                    .env_remove("RUST_LOG");

                let output = spawn_blocking(move || migrate.output()).await??;

                assert!(output.status.success(), "{output:?}");
                let log = String::from_utf8(output.stderr)?;
                assert!(log.contains("20261125000000"), "{log}");
                let mut connection = AsyncPgConnection::establish(url.as_str()).await?;
                connection
                    .batch_execute(
                        "INSERT INTO users (fname, email) VALUES ('Ada', 'ada@example.com')",
                    )
                    .await?;
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn migrate_fails_and_says_why_without_a_database_url() -> TestResult {
        let mut migrate = Command::new(env!("CARGO_BIN_EXE_migrate"));
        migrate.arg("migrations").env_remove("DATABASE_URL");

        let output = spawn_blocking(move || migrate.output()).await??;

        assert!(!output.status.success());
        let message = String::from_utf8(output.stderr)?;
        assert!(message.contains("DATABASE_URL"), "{message}");
        Ok(())
    }
}
