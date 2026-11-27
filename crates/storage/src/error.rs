use std::error::Error;

use diesel::result::{DatabaseErrorKind, Error as DieselError};
use diesel_async::pooled_connection::deadpool::{BuildError, PoolError};
use diesel_migrations::MigrationError;
use thiserror::Error;
use tokio::task::JoinError;
use tracing::{debug, error};

pub type Result<T> = std::result::Result<T, StorageError>;

#[derive(Error, Debug)]
pub enum StorageError {
    #[error("already exists: {constraint:?}")]
    AlreadyExists { constraint: Option<String> },
    #[error("query failed")]
    Query(#[source] DieselError),
    #[error("{0} is not set")]
    NotSet(String),
    #[error("{name} is not valid: {value}")]
    InvalidSetting { name: &'static str, value: String },
    #[error("the database url is not valid")]
    DatabaseUrl(#[source] tokio_postgres::Error),
    #[error("no trusted certificates found: {0:?}")]
    NoTrustedCertificates(Vec<rustls_native_certs::Error>),
    #[error("could not set up TLS")]
    Tls(#[source] rustls::Error),
    #[error("could not create the connection pool")]
    PoolBuild(#[from] BuildError),
    #[error("could not get a connection")]
    Pool(#[from] PoolError),
    #[error("could not read the migrations")]
    MigrationSource(#[from] MigrationError),
    #[error("migration failed")]
    Migration(#[source] Box<dyn Error + Send + Sync>),
    #[error("migration did not finish")]
    MigrationTask(#[from] JoinError),
}

impl From<DieselError> for StorageError {
    fn from(error: DieselError) -> Self {
        match error {
            DieselError::DatabaseError(DatabaseErrorKind::UniqueViolation, details) => {
                let constraint = details.constraint_name().map(Into::into);
                debug!(?constraint, "already exists");
                Self::AlreadyExists { constraint }
            }
            error => {
                // The message only: the details can quote the row.
                error!(%error, "query failed");
                Self::Query(error)
            }
        }
    }
}
