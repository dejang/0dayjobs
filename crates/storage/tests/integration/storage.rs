#[cfg(test)]
mod tests {
    use std::{
        fs, io,
        path::{Path, PathBuf},
        time::Duration,
    };

    use diesel::{QueryableByName, sql_query, sql_types::Text};
    use diesel_async::{RunQueryDsl, SimpleAsyncConnection};
    use storage::StorageBuilder;
    use storage_testing::TestResult;
    use tokio::{
        net::TcpListener,
        time::{sleep, timeout},
    };
    use uuid::Uuid;

    use crate::support::{database::test_database, logs::Logs, tls::TlsProxy};

    #[derive(QueryableByName)]
    struct Setting {
        #[diesel(sql_type = Text)]
        value: String,
    }

    struct Migrations {
        directory: PathBuf,
    }

    impl Migrations {
        fn with(up: &str) -> io::Result<Self> {
            let directory = Path::new(env!("CARGO_TARGET_TMPDIR"))
                .join(format!("migrations_{}", Uuid::new_v4().simple()));
            let migration = directory.join("2026-01-01-000000_test");
            fs::create_dir_all(&migration)?;
            fs::write(migration.join("up.sql"), up)?;
            fs::write(migration.join("down.sql"), "SELECT 1;")?;
            Ok(Self { directory })
        }
    }

    impl Drop for Migrations {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.directory);
        }
    }

    #[tokio::test]
    async fn tls_connects_to_a_server_the_ca_file_vouches_for() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let proxy = TlsProxy::start(&url, "localhost").await?;

                let storage = StorageBuilder::new(proxy.url.as_str())
                    .ca_file(&proxy.ca_file)
                    .build()?;

                storage.migrate(migrations).await?;
                let mut connection = storage.connection().await?;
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
    async fn settings_can_come_from_variables() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let proxy = TlsProxy::start(&url, "localhost").await?;

                let storage = StorageBuilder::from_variables(|name| match name {
                    "DATABASE_URL" => Some(proxy.url.to_string()),
                    "DATABASE_CA_FILE" => Some(proxy.ca_file.display().to_string()),
                    "DATABASE_MAX_CONNECTIONS" => Some("2".into()),
                    _ => None,
                })?
                .build()?;

                storage.migrate(migrations).await?;
                Ok(())
            })
            .await
    }

    #[test]
    fn a_database_url_that_is_missing_or_empty_is_named() -> TestResult {
        for value in [None, Some(String::new())] {
            let Err(error) = StorageBuilder::from_variables(|_| value.clone()) else {
                return Err("accepted without a url".into());
            };
            assert_eq!(error.to_string(), "DATABASE_URL is not set");
        }
        Ok(())
    }

    #[test]
    fn an_empty_ca_file_variable_is_no_ca_file() -> TestResult {
        let url = "postgres://nobody@127.0.0.1:1/nothing";

        let storage = StorageBuilder::from_variables(|name| match name {
            "DATABASE_URL" => Some(url.into()),
            _ => Some(String::new()),
        })?
        .build();

        assert!(storage.is_ok());
        Ok(())
    }

    #[test]
    fn invalid_max_connections_variable_is_rejected() -> TestResult {
        let url = "postgres://nobody@127.0.0.1:1/nothing";
        for bad in ["0", "-1", "abc"] {
            let Err(error) = StorageBuilder::from_variables(|name| match name {
                "DATABASE_URL" => Some(url.into()),
                "DATABASE_MAX_CONNECTIONS" => Some(bad.into()),
                _ => None,
            }) else {
                return Err(format!("accepted invalid max connections {bad}").into());
            };
            assert!(
                error.to_string().contains("DATABASE_MAX_CONNECTIONS"),
                "{error}"
            );
        }
        Ok(())
    }

    #[tokio::test]
    async fn tls_rejects_a_server_signed_by_another_ca() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let proxy = TlsProxy::start(&url, "localhost").await?;
                let stranger = TlsProxy::start(&url, "localhost").await?;

                let storage = StorageBuilder::new(proxy.url.as_str())
                    .ca_file(&stranger.ca_file)
                    .build()?;

                let error = storage.connection().await.err().ok_or("it connected")?;
                assert!(
                    format!("{error:?}").contains("InvalidCertificate"),
                    "{error:?}"
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn tls_rejects_a_certificate_for_another_host() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let proxy = TlsProxy::start(&url, "elsewhere.example").await?;

                let storage = StorageBuilder::new(proxy.url.as_str())
                    .ca_file(&proxy.ca_file)
                    .build()?;

                let error = storage.connection().await.err().ok_or("it connected")?;
                assert!(
                    format!("{error:?}").contains("InvalidCertificate"),
                    "{error:?}"
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_url_without_sslmode_never_falls_back_to_plaintext() -> TestResult {
        test_database()?
            .run_empty(|mut url, _| async move {
                url.set_query(None);

                let storage = StorageBuilder::new(url.as_str()).build()?;

                let error = storage.connection().await.err().ok_or("it connected")?;
                assert!(format!("{error:?}").contains("TLS"), "{error:?}");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn build_fails_when_the_ca_file_is_missing() -> TestResult {
        let missing = Path::new(env!("CARGO_TARGET_TMPDIR")).join("no_such_ca.pem");

        let outcome = StorageBuilder::new("postgres://someone@localhost/somewhere")
            .ca_file(missing)
            .build();

        assert!(outcome.is_err());
        Ok(())
    }

    #[tokio::test]
    async fn build_fails_when_the_ca_file_holds_no_certificate() -> TestResult {
        let empty = Path::new(env!("CARGO_TARGET_TMPDIR"))
            .join(format!("empty_{}.pem", Uuid::new_v4().simple()));
        fs::write(&empty, "")?;

        let outcome = StorageBuilder::new("postgres://someone@localhost/somewhere")
            .ca_file(&empty)
            .build();

        fs::remove_file(&empty)?;
        assert!(outcome.is_err());
        Ok(())
    }

    #[tokio::test]
    async fn connection_gives_up_when_every_connection_is_in_use() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let storage = StorageBuilder::new(url.as_str())
                    .max_connections(1)
                    .connection_timeout(Duration::from_millis(300))
                    .build()?;
                let held = storage.connection().await?;

                let second = timeout(Duration::from_secs(5), storage.connection()).await?;
                assert!(second.is_err());

                drop(held);
                let third = storage.connection().await;
                assert!(third.is_ok(), "{:?}", third.err());
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn connection_gives_up_on_a_server_that_never_answers() -> TestResult {
        let silent = TcpListener::bind("127.0.0.1:0").await?;
        let port = silent.local_addr()?.port();
        let storage =
            StorageBuilder::new(format!("postgres://a@127.0.0.1:{port}/b?sslmode=disable"))
                .connection_timeout(Duration::from_millis(300))
                .build()?;

        let outcome = timeout(Duration::from_secs(5), storage.connection()).await?;

        assert!(outcome.is_err());
        Ok(())
    }

    #[tokio::test]
    async fn several_instances_can_migrate_at_once() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let mut instances = tokio::task::JoinSet::new();
                for _ in 0..8 {
                    let storage = StorageBuilder::new(url.as_str()).build()?;
                    let migrations = migrations.clone();
                    instances.spawn(async move { storage.migrate(migrations).await });
                }

                while let Some(outcome) = timeout(Duration::from_secs(30), instances.join_next())
                    .await?
                    .transpose()?
                {
                    outcome?;
                }
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_failed_migration_does_not_block_the_next_one() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let broken = Migrations::with("SELECT no_such_column;")?;
                let failing = StorageBuilder::new(url.as_str()).build()?;
                let healthy = StorageBuilder::new(url.as_str()).build()?;

                let failure = failing.migrate(&broken.directory).await;

                assert!(failure.is_err());
                timeout(Duration::from_secs(10), healthy.migrate(migrations)).await??;
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn migrating_accepts_a_citext_extension_the_host_installed() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let storage = StorageBuilder::new(url.as_str()).build()?;
                let mut connection = storage.connection().await?;
                connection.batch_execute("CREATE EXTENSION citext").await?;

                storage.migrate(migrations).await?;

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
    async fn migrating_twice_keeps_existing_rows() -> TestResult {
        test_database()?
            .run_empty(|url, migrations| async move {
                let storage = StorageBuilder::new(url.as_str()).build()?;
                storage.migrate(&migrations).await?;
                let mut connection = storage.connection().await?;
                connection
                    .batch_execute(
                        "INSERT INTO users (fname, email) VALUES ('Ada', 'ada@example.com')",
                    )
                    .await?;

                timeout(Duration::from_secs(10), storage.migrate(&migrations)).await??;

                let rows = sql_query("SELECT FROM users")
                    .execute(&mut connection)
                    .await?;
                assert_eq!(rows, 1);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_query_over_the_time_limit_is_cancelled() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let storage = StorageBuilder::new(url.as_str())
                    .query_timeout(Duration::from_millis(200))
                    .build()?;
                let mut connection = storage.connection().await?;

                let outcome = timeout(
                    Duration::from_secs(5),
                    sql_query("SELECT pg_sleep(30)").execute(&mut connection),
                )
                .await?;

                assert!(outcome.is_err());
                sql_query("SELECT 1").execute(&mut connection).await?;
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn an_idle_transaction_over_the_time_limit_is_ended() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let storage = StorageBuilder::new(url.as_str())
                    .idle_transaction_timeout(Duration::from_millis(200))
                    .build()?;
                let mut connection = storage.connection().await?;
                connection.batch_execute("BEGIN").await?;

                sleep(Duration::from_secs(1)).await;

                let outcome = sql_query("SELECT 1").execute(&mut connection).await;
                assert!(outcome.is_err());
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn time_limits_apply_unless_turned_off() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let limited = StorageBuilder::new(url.as_str()).build()?;
                let unlimited = StorageBuilder::new(url.as_str())
                    .query_timeout(None)
                    .idle_transaction_timeout(None)
                    .build()?;

                for setting in ["statement_timeout", "idle_in_transaction_session_timeout"] {
                    let query = format!("SELECT current_setting('{setting}') AS value");
                    let on: Setting = sql_query(&query)
                        .get_result(&mut limited.connection().await?)
                        .await?;
                    let off: Setting = sql_query(&query)
                        .get_result(&mut unlimited.connection().await?)
                        .await?;
                    assert_ne!(on.value, "0", "{setting}");
                    assert_eq!(off.value, "0", "{setting}");
                }
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_time_limit_under_a_millisecond_does_not_turn_it_off() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let storage = StorageBuilder::new(url.as_str())
                    .idle_transaction_timeout(Duration::from_micros(1))
                    .build()?;

                let setting: Setting = sql_query(
                    "SELECT current_setting('idle_in_transaction_session_timeout') AS value",
                )
                .get_result(&mut storage.connection().await?)
                .await?;

                assert_eq!(setting.value, "1ms");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn settings_in_the_url_win_over_the_time_limits() -> TestResult {
        test_database()?
            .run_empty(|mut url, _| async move {
                url.query_pairs_mut()
                    .append_pair("options", "-cstatement_timeout=1234");
                let storage = StorageBuilder::new(url.as_str()).build()?;

                let setting: Setting =
                    sql_query("SELECT current_setting('statement_timeout') AS value")
                        .get_result(&mut storage.connection().await?)
                        .await?;

                assert_eq!(setting.value, "1234ms");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn migrations_and_waiting_for_them_have_no_time_limit() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let slow = Migrations::with("SELECT pg_sleep(1);")?;
                let build = || {
                    StorageBuilder::new(url.as_str())
                        .query_timeout(Duration::from_millis(300))
                        .build()
                };
                let (first, second) = (build()?, build()?);

                let (first, second) = tokio::join!(
                    first.migrate(&slow.directory),
                    second.migrate(&slow.directory)
                );

                first?;
                second?;
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn migrating_logs_each_migration_applied() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let migrations = Migrations::with("SELECT 1;")?;
                let storage = StorageBuilder::new(url.as_str()).build()?;
                let logs = Logs::default();

                logs.record(storage.migrate(&migrations.directory)).await?;

                let text = logs.text()?;
                assert!(text.contains("INFO"), "{text}");
                assert!(text.contains("20260101000000"), "{text}");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_failed_migration_is_logged_as_an_error() -> TestResult {
        test_database()?
            .run_empty(|url, _| async move {
                let broken = Migrations::with("SELECT no_such_column;")?;
                let storage = StorageBuilder::new(url.as_str()).build()?;
                let logs = Logs::default();

                let outcome = logs.record(storage.migrate(&broken.directory)).await;

                assert!(outcome.is_err());
                let text = logs.text()?;
                assert!(text.contains("ERROR"), "{text}");
                assert!(text.contains("no_such_column"), "{text}");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_failed_connection_is_logged_without_the_password() -> TestResult {
        test_database()?
            .run_empty(|mut url, _| async move {
                url.set_password(Some("wr0ng-s3cret"))
                    .map_err(|()| "the url cannot have a password")?;
                let storage = StorageBuilder::new(url.as_str()).build()?;
                let logs = Logs::default();

                let outcome = logs.record(storage.connection()).await;

                assert!(outcome.is_err());
                let text = logs.text()?;
                assert!(text.contains("ERROR"), "{text}");
                assert!(text.contains("authentication failed"), "{text}");
                assert!(!text.contains("wr0ng-s3cret"), "{text}");
                Ok(())
            })
            .await
    }
}
