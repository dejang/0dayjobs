use std::net::AddrParseError;

use thiserror::Error;

#[derive(Error, Debug)]
pub enum ConfigError {
    #[error("{0} is not set")]
    NotSet(String),
    #[error("JWT_SECRET must be at least {min_bytes} bytes")]
    SecretTooShort { min_bytes: usize },
    #[error("JWT_SECRET is not valid")]
    InvalidSecret(#[from] jsonwebtoken::errors::Error),
    #[error("JWT_COOKIE_NAME must not be empty")]
    EmptyCookieName,
    #[error("JWT_TTL_SECS must be a positive integer")]
    InvalidJwtTtl,
    #[error("DASHBOARD_BIND is not a valid socket address")]
    InvalidBindAddress(#[source] AddrParseError),
    #[error("PUBLIC_ORIGIN must be an http or https origin without a path: {0}")]
    InvalidPublicOrigin(String),
    #[error("LinkedIn endpoint URL is invalid")]
    InvalidLinkedInUrl(#[from] url::ParseError),
}
