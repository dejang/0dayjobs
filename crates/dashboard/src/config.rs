use std::net::SocketAddr;

use crate::{auth::JwtAuth, error::ConfigError};

#[derive(Debug, Clone)]
pub struct ServerConfig {
    bind: SocketAddr,
    jwt_secret: String,
    cookie_name: String,
}

impl ServerConfig {
    pub fn from_variables(variable: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let given = |name: &str| variable(name).filter(|value| !value.is_empty());
        let jwt_secret =
            given("JWT_SECRET").ok_or_else(|| ConfigError::NotSet("JWT_SECRET".into()))?;
        let bind_raw = given("DASHBOARD_BIND").unwrap_or_else(|| "127.0.0.1:3000".into());
        let bind: SocketAddr = bind_raw.parse().map_err(ConfigError::InvalidBindAddress)?;
        let cookie_name = given("JWT_COOKIE_NAME").unwrap_or_else(|| "session".into());
        // Validate eagerly so startup fails immediately on bad config.
        let _ = JwtAuth::new(&jwt_secret, &cookie_name)?;
        Ok(Self {
            bind,
            jwt_secret,
            cookie_name,
        })
    }

    pub fn bind(&self) -> SocketAddr {
        self.bind
    }

    pub fn auth(&self) -> Result<JwtAuth, ConfigError> {
        JwtAuth::new(&self.jwt_secret, &self.cookie_name)
    }
}
