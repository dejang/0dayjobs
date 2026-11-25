use std::sync::Arc;

use axum::{extract::Request, http::StatusCode, middleware::Next, response::Response};
use axum_extra::extract::CookieJar;
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode};
use serde::{Deserialize, Serialize};
use tracing::debug;

use crate::error::ConfigError;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub exp: u64,
}

#[derive(Clone)]
pub struct JwtAuth {
    decoding_key: Arc<DecodingKey>,
    cookie_name: Arc<str>,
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
        Ok(Self {
            decoding_key: Arc::new(DecodingKey::from_secret(secret)?),
            cookie_name: Arc::from(cookie_name),
            leeway: 0,
        })
    }

    pub fn with_leeway(mut self, seconds: u64) -> Self {
        self.leeway = seconds;
        self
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
}
