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
    origin_secret: Option<String>,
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
        let bind_raw = given("DASHBOARD_BIND")
            .or_else(|| given("PORT").map(|port| format!("0.0.0.0:{port}")))
            .unwrap_or_else(|| "127.0.0.1:3000".into());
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

        let origin_secret = given("ORIGIN_SECRET");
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
            origin_secret,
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

    pub fn origin_secret(&self) -> Option<&str> {
        self.origin_secret.as_deref()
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

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use crate::{ConfigError, OidcClient, ServerConfig};

    #[test]
    fn config_from_variables_validates_required_and_optional_settings()
    -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let secret = "0123456789abcdef0123456789abcdef";

        let empty: HashMap<&str, &str> = HashMap::new();
        let outcome = ServerConfig::from_variables(|k| empty.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "JWT_SECRET"),
            "{outcome:?}"
        );

        let missing_linkedin = HashMap::from([("JWT_SECRET", secret)]);
        let outcome =
            ServerConfig::from_variables(|k| missing_linkedin.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "LINKED_IN_APP_CLIENT_ID"),
            "{outcome:?}"
        );

        let missing_google = HashMap::from([
            ("JWT_SECRET", secret),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
        ]);
        let outcome =
            ServerConfig::from_variables(|k| missing_google.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "GOOGLE_CLIENT_ID"),
            "{outcome:?}"
        );

        let missing_google_secret = HashMap::from([
            ("JWT_SECRET", secret),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
        ]);
        let outcome = ServerConfig::from_variables(|k| {
            missing_google_secret.get(k).map(|v| (*v).to_string())
        });
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "GOOGLE_CLIENT_SECRET"),
            "{outcome:?}"
        );

        let short = HashMap::from([
            ("JWT_SECRET", "too-short"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| short.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::SecretTooShort { min_bytes: 32 })),
            "{outcome:?}"
        );

        let bad_ttl = HashMap::from([
            ("JWT_SECRET", secret),
            ("JWT_TTL_SECS", "0"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| bad_ttl.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::InvalidJwtTtl)),
            "{outcome:?}"
        );

        let bad_origin = HashMap::from([
            ("JWT_SECRET", secret),
            ("PUBLIC_ORIGIN", "https://example.com/with-path"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| bad_origin.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::InvalidPublicOrigin(_))),
            "{outcome:?}"
        );

        let cloud_run_port = HashMap::from([
            ("JWT_SECRET", secret),
            ("PORT", "8080"),
            ("ORIGIN_SECRET", "edge-secret"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let cloud_run_config =
            ServerConfig::from_variables(|k| cloud_run_port.get(k).map(|v| (*v).to_string()))?;
        assert_eq!(cloud_run_config.bind().to_string(), "0.0.0.0:8080");
        assert_eq!(cloud_run_config.origin_secret(), Some("edge-secret"));

        let valid = HashMap::from([
            ("JWT_SECRET", secret),
            ("DASHBOARD_BIND", "0.0.0.0:8080"),
            ("JWT_COOKIE_NAME", "auth_token"),
            ("JWT_TTL_SECS", "3600"),
            ("PUBLIC_ORIGIN", "https://app.zerodayjobs.dev"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let config = ServerConfig::from_variables(|k| valid.get(k).map(|v| (*v).to_string()))?;
        assert_eq!(config.bind().to_string(), "0.0.0.0:8080");
        assert_eq!(config.origin_secret(), None);
        assert_eq!(
            config.public_origin().as_str(),
            "https://app.zerodayjobs.dev/"
        );
        let auth = config.auth()?;
        let cookie = auth.session_cookie("user-1", 1000)?;
        assert_eq!(cookie.secure(), Some(true));

        let linkedin = OidcClient::new(config.linkedin()?)?;
        let linkedin_url = linkedin.authorization_url("state-ln");
        assert_eq!(
            linkedin.redirect_uri(),
            "https://app.zerodayjobs.dev/api/auth/linkedin/callback"
        );
        assert!(
            !linkedin_url.query_pairs().any(|(k, _)| k == "prompt"),
            "{linkedin_url}"
        );

        let google = OidcClient::new(config.google()?)?;
        let google_url = google.authorization_url("state-g");
        assert_eq!(
            google.redirect_uri(),
            "https://app.zerodayjobs.dev/api/auth/google/callback"
        );
        assert!(
            google_url
                .query_pairs()
                .any(|(k, v)| k == "prompt" && v == "select_account"),
            "{google_url}"
        );

        Ok(())
    }
}
