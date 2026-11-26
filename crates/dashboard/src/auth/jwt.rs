use std::sync::Arc;

use axum::{extract::Request, http::StatusCode, middleware::Next, response::Response};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use time::Duration;
use tracing::debug;

use crate::error::ConfigError;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub exp: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OAuthStateClaims {
    pub provider: String,
    pub nonce: String,
    pub to: String,
    pub exp: u64,
}

#[derive(Clone)]
pub struct JwtAuth {
    decoding_key: Arc<DecodingKey>,
    encoding_key: Arc<EncodingKey>,
    cookie_name: Arc<str>,
    ttl_secs: u64,
    secure_cookies: bool,
    leeway: u64,
}

impl JwtAuth {
    pub fn new(
        secret: impl AsRef<[u8]>,
        cookie_name: impl Into<String>,
    ) -> Result<Self, ConfigError> {
        let min_bytes = 32;
        let secret = secret.as_ref();
        if secret.len() < min_bytes {
            return Err(ConfigError::SecretTooShort { min_bytes });
        }
        let cookie_name = cookie_name.into();
        if cookie_name.trim().is_empty() {
            return Err(ConfigError::EmptyCookieName);
        }
        let seven_days_secs = 7 * 24 * 60 * 60;
        Ok(Self {
            decoding_key: Arc::new(DecodingKey::from_secret(secret)?),
            encoding_key: Arc::new(EncodingKey::from_secret(secret)?),
            cookie_name: Arc::from(cookie_name),
            ttl_secs: seven_days_secs,
            secure_cookies: false,
            leeway: 0,
        })
    }

    pub fn with_ttl_secs(mut self, ttl_secs: u64) -> Result<Self, ConfigError> {
        if ttl_secs == 0 {
            return Err(ConfigError::InvalidJwtTtl);
        }
        self.ttl_secs = ttl_secs;
        Ok(self)
    }

    pub fn with_secure_cookies(mut self, secure: bool) -> Self {
        self.secure_cookies = secure;
        self
    }

    pub fn with_leeway(mut self, seconds: u64) -> Self {
        self.leeway = seconds;
        self
    }

    pub fn cookie_name(&self) -> &str {
        &self.cookie_name
    }

    pub fn oauth_cookie_name(&self) -> String {
        format!("{}_oauth", self.cookie_name)
    }

    pub fn session_cookie(
        &self,
        subject: &str,
        now_secs: u64,
    ) -> Result<Cookie<'static>, jsonwebtoken::errors::Error> {
        let claims = Claims {
            sub: subject.to_string(),
            exp: now_secs.saturating_add(self.ttl_secs),
        };
        let token = encode(&Header::new(Algorithm::HS256), &claims, &self.encoding_key)?;
        Ok(self.build_cookie(self.cookie_name.to_string(), token, "/", self.ttl_secs))
    }

    pub fn clear_session_cookie(&self) -> Cookie<'static> {
        self.build_cookie(self.cookie_name.to_string(), String::new(), "/", 0)
    }

    pub fn oauth_state_cookie(
        &self,
        provider: &str,
        nonce: &str,
        to: &str,
        now_secs: u64,
    ) -> Result<Cookie<'static>, jsonwebtoken::errors::Error> {
        let flow_ttl_secs = 600;
        let claims = OAuthStateClaims {
            provider: provider.to_string(),
            nonce: nonce.to_string(),
            to: to.to_string(),
            exp: now_secs.saturating_add(flow_ttl_secs),
        };
        let token = encode(&Header::new(Algorithm::HS256), &claims, &self.encoding_key)?;
        Ok(self.build_cookie(self.oauth_cookie_name(), token, "/auth", flow_ttl_secs))
    }

    pub fn verify_oauth_state_cookie(
        &self,
        token: &str,
    ) -> Result<OAuthStateClaims, jsonwebtoken::errors::Error> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.leeway = self.leeway;
        Ok(decode::<OAuthStateClaims>(token, &self.decoding_key, &validation)?.claims)
    }

    pub fn clear_oauth_state_cookie(&self) -> Cookie<'static> {
        self.build_cookie(self.oauth_cookie_name(), String::new(), "/auth", 0)
    }

    pub fn validate_token(&self, token: &str) -> Result<Claims, StatusCode> {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.leeway = self.leeway;
        let claims = decode::<Claims>(token, &self.decoding_key, &validation)
            .map_err(|error| {
                debug!(%error, "rejected jwt");
                StatusCode::UNAUTHORIZED
            })?
            .claims;
        if claims.sub.trim().is_empty() {
            debug!("rejected jwt with empty subject");
            return Err(StatusCode::UNAUTHORIZED);
        }
        Ok(claims)
    }

    pub async fn authorize(
        &self,
        jar: CookieJar,
        mut request: Request,
        next: Next,
    ) -> Result<Response, StatusCode> {
        let token = jar
            .get(&self.cookie_name)
            .map(|cookie| cookie.value())
            .ok_or_else(|| {
                debug!("missing session cookie");
                StatusCode::UNAUTHORIZED
            })?;
        let claims = self.validate_token(token)?;
        request.extensions_mut().insert(claims);
        Ok(next.run(request).await)
    }

    fn build_cookie(
        &self,
        name: String,
        value: String,
        path: &'static str,
        max_age_secs: u64,
    ) -> Cookie<'static> {
        let clamped = i64::try_from(max_age_secs).unwrap_or(i64::MAX);
        Cookie::build((name, value))
            .path(path)
            .http_only(true)
            .same_site(SameSite::Lax)
            .secure(self.secure_cookies)
            .max_age(Duration::seconds(clamped))
            .build()
    }
}
