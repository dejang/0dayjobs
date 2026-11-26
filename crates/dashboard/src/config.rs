use std::net::SocketAddr;

use url::Url;

use crate::{
    auth::{JwtAuth, OidcConfig},
    error::ConfigError,
};

#[derive(Debug, Clone)]
pub struct ServerConfig {
    bind: SocketAddr,
    jwt_secret: String,
    cookie_name: String,
    jwt_ttl_secs: u64,
    public_origin: Url,
    linkedin_client_id: String,
    linkedin_client_secret: String,
    google_client_id: String,
    google_client_secret: String,
}

impl ServerConfig {
    pub fn from_variables(variable: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let given = |name: &str| variable(name).filter(|value| !value.is_empty());
        let required = |name: &str| given(name).ok_or_else(|| ConfigError::NotSet(name.into()));
        let jwt_secret = required("JWT_SECRET")?;
        let bind_raw = given("DASHBOARD_BIND").unwrap_or_else(|| "127.0.0.1:3000".into());
        let bind: SocketAddr = bind_raw.parse().map_err(ConfigError::InvalidBindAddress)?;
        let cookie_name = given("JWT_COOKIE_NAME").unwrap_or_else(|| "session".into());
        let seven_days_secs = 7 * 24 * 60 * 60;
        let jwt_ttl_secs = match given("JWT_TTL_SECS") {
            Some(raw) => raw.parse::<u64>().map_err(|_| ConfigError::InvalidJwtTtl)?,
            None => seven_days_secs,
        };
        let public_origin_raw =
            given("PUBLIC_ORIGIN").unwrap_or_else(|| "http://localhost:5174".into());
        let public_origin = Url::parse(&public_origin_raw)
            .map_err(|_| ConfigError::InvalidPublicOrigin(public_origin_raw.clone()))?;
        let valid_scheme = matches!(public_origin.scheme(), "http" | "https");
        let clean_path = public_origin.path() == "/"
            && public_origin.query().is_none()
            && public_origin.fragment().is_none();
        if !valid_scheme || public_origin.host_str().is_none() || !clean_path {
            return Err(ConfigError::InvalidPublicOrigin(public_origin_raw));
        }

        let linkedin_client_id = required("LINKED_IN_APP_CLIENT_ID")?;
        let linkedin_client_secret = required("LINKED_IN_APP_SECRET")?;
        let google_client_id = required("GOOGLE_CLIENT_ID")?;
        let google_client_secret = required("GOOGLE_CLIENT_SECRET")?;

        // Validate eagerly so startup fails immediately on bad config.
        let _ = JwtAuth::new(&jwt_secret, &cookie_name)?.with_ttl_secs(jwt_ttl_secs)?;
        let _ = OidcConfig::linkedin(
            &linkedin_client_id,
            &linkedin_client_secret,
            public_origin.clone(),
        )?;
        let _ = OidcConfig::google(
            &google_client_id,
            &google_client_secret,
            public_origin.clone(),
        )?;

        Ok(Self {
            bind,
            jwt_secret,
            cookie_name,
            jwt_ttl_secs,
            public_origin,
            linkedin_client_id,
            linkedin_client_secret,
            google_client_id,
            google_client_secret,
        })
    }

    pub fn bind(&self) -> SocketAddr {
        self.bind
    }

    pub fn public_origin(&self) -> &Url {
        &self.public_origin
    }

    pub fn auth(&self) -> Result<JwtAuth, ConfigError> {
        let secure_cookies = self.public_origin.scheme() == "https";
        JwtAuth::new(&self.jwt_secret, &self.cookie_name)?
            .with_ttl_secs(self.jwt_ttl_secs)
            .map(|auth| auth.with_secure_cookies(secure_cookies))
    }

    pub fn linkedin(&self) -> Result<OidcConfig, ConfigError> {
        OidcConfig::linkedin(
            &self.linkedin_client_id,
            &self.linkedin_client_secret,
            self.public_origin.clone(),
        )
    }

    pub fn google(&self) -> Result<OidcConfig, ConfigError> {
        OidcConfig::google(
            &self.google_client_id,
            &self.google_client_secret,
            self.public_origin.clone(),
        )
    }
}
