use std::{path::PathBuf, sync::Arc, time::Duration};

use deadpool::Runtime;
use diesel::ConnectionError;
use diesel_async::{
    AsyncPgConnection,
    pooled_connection::{AsyncDieselConnectionManager, ManagerConfig, deadpool::Pool},
};
use rustls::{ClientConfig, RootCertStore, crypto::aws_lc_rs};
use rustls_native_certs::{load_certs_from_paths, load_native_certs};
use tokio_postgres::{Config, config::SslMode};
use tokio_postgres_rustls::MakeRustlsConnect;
use tracing::debug;

use crate::{
    error::{Result, StorageError},
    storage::Storage,
};

pub struct StorageBuilder {
    database_url: String,
    ca_file: Option<PathBuf>,
    max_connections: usize,
    connection_timeout: Duration,
    query_timeout: Option<Duration>,
    idle_transaction_timeout: Option<Duration>,
    keepalive: Duration,
}

impl StorageBuilder {
    pub fn new(database_url: impl Into<String>) -> Self {
        Self {
            database_url: database_url.into(),
            ca_file: None,
            max_connections: 10,
            connection_timeout: Duration::from_secs(5),
            query_timeout: Some(Duration::from_secs(30)),
            idle_transaction_timeout: Some(Duration::from_secs(60)),
            keepalive: Duration::from_secs(10),
        }
    }

    pub fn from_variables(variable: impl Fn(&str) -> Option<String>) -> Result<Self> {
        let given = |name: &str| variable(name).filter(|value| !value.is_empty());
        let name = "DATABASE_URL";
        let database_url = given(name).ok_or_else(|| StorageError::NotSet(name.into()))?;
        let mut builder = Self {
            ca_file: given("DATABASE_CA_FILE").map(Into::into),
            ..Self::new(database_url)
        };
        if let Some(raw) = given("DATABASE_MAX_CONNECTIONS") {
            let parsed = raw.parse::<usize>().ok().filter(|&value| value > 0).ok_or(
                StorageError::InvalidSetting {
                    name: "DATABASE_MAX_CONNECTIONS",
                    value: raw,
                },
            )?;
            builder.max_connections = parsed;
        }
        Ok(builder)
    }

    pub fn ca_file(mut self, ca_file: impl Into<PathBuf>) -> Self {
        self.ca_file = Some(ca_file.into());
        self
    }

    pub fn max_connections(mut self, max_connections: usize) -> Self {
        self.max_connections = max_connections;
        self
    }

    pub fn connection_timeout(mut self, connection_timeout: Duration) -> Self {
        self.connection_timeout = connection_timeout;
        self
    }

    pub fn query_timeout(mut self, query_timeout: impl Into<Option<Duration>>) -> Self {
        self.query_timeout = query_timeout.into();
        self
    }

    pub fn idle_transaction_timeout(
        mut self,
        idle_transaction_timeout: impl Into<Option<Duration>>,
    ) -> Self {
        self.idle_transaction_timeout = idle_transaction_timeout.into();
        self
    }

    pub fn keepalive(mut self, keepalive: Duration) -> Self {
        self.keepalive = keepalive;
        self
    }

    pub fn build(self) -> Result<Storage> {
        let mut config: Config = self
            .database_url
            .parse()
            .map_err(StorageError::DatabaseUrl)?;
        // `prefer` is the default, and would drop to plaintext when the server offers no TLS.
        if config.get_ssl_mode() == SslMode::Prefer {
            config.ssl_mode(SslMode::Require);
        }
        // The time limits run on the server, so a server that is gone has to be noticed here.
        config.keepalives_idle(self.keepalive);
        config.keepalives_interval(self.keepalive);

        let limits = [
            ("statement_timeout", self.query_timeout),
            (
                "idle_in_transaction_session_timeout",
                self.idle_transaction_timeout,
            ),
        ];
        // Postgres reads zero as no limit, and takes the last of two values for one setting.
        let options: Vec<String> = limits
            .into_iter()
            .filter_map(|(setting, limit)| Some((setting, limit?.as_millis().max(1))))
            .map(|(setting, limit)| format!("-c {setting}={limit}"))
            .chain(config.get_options().map(Into::into))
            .collect();
        if !options.is_empty() {
            config.options(options.join(" "));
        }

        let mut roots = RootCertStore::empty();
        if config.get_ssl_mode() != SslMode::Disable {
            let found = match &self.ca_file {
                Some(ca_file) => load_certs_from_paths(Some(ca_file), None),
                None => load_native_certs(),
            };
            let (trusted, _) = roots.add_parsable_certificates(found.certs);
            if trusted == 0 {
                return Err(StorageError::NoTrustedCertificates(found.errors));
            }
        }
        let client = ClientConfig::builder_with_provider(Arc::new(aws_lc_rs::default_provider()))
            .with_safe_default_protocol_versions()
            .map_err(StorageError::Tls)?
            .with_root_certificates(roots)
            .with_no_client_auth();
        let tls = MakeRustlsConnect::new(client);

        let mut manager = ManagerConfig::default();
        manager.custom_setup = Box::new(move |_| {
            let config = config.clone();
            let tls = tls.clone();
            Box::pin(async move {
                let (client, connection) = config
                    .connect(tls)
                    .await
                    .map_err(|error| ConnectionError::BadConnection(format!("{error:?}")))?;
                debug!("connected");
                AsyncPgConnection::try_from_client_and_connection(client, connection).await
            })
        });
        let manager = AsyncDieselConnectionManager::new_with_config(self.database_url, manager);
        let pool = Pool::builder(manager)
            .runtime(Runtime::Tokio1)
            .max_size(self.max_connections)
            .wait_timeout(Some(self.connection_timeout))
            .create_timeout(Some(self.connection_timeout))
            .recycle_timeout(Some(self.connection_timeout))
            .build()?;
        Ok(Storage::new(pool))
    }
}
