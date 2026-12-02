use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    extract::Request,
    http::{HeaderValue, StatusCode, header::SET_COOKIE},
    middleware::Next,
    response::Response,
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use time::Duration;
use tracing::{debug, error};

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
        Ok(self.build_cookie(self.oauth_cookie_name(), token, "/api/auth", flow_ttl_secs))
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
        self.build_cookie(self.oauth_cookie_name(), String::new(), "/api/auth", 0)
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
        let subject = claims.sub.clone();
        request.extensions_mut().insert(claims);
        let mut response = next.run(request).await;
        match self.session_cookie(&subject, unix_now()) {
            Err(error) => error!(%error, "could not mint the session cookie"),
            Ok(cookie) => {
                let handler_set_cookie =
                    response.headers().get_all(SET_COOKIE).iter().any(|value| {
                        value
                            .to_str()
                            .ok()
                            .and_then(|raw| Cookie::parse_encoded(raw).ok())
                            .is_some_and(|set| set.name() == cookie.name())
                    });
                if handler_set_cookie {
                    debug!(
                        name = cookie.name(),
                        "session cookie already set by a handler"
                    );
                } else if let Ok(value) = HeaderValue::from_str(&cookie.encoded().to_string()) {
                    response.headers_mut().append(SET_COOKIE, value);
                }
            }
        }
        Ok(response)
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

pub(crate) fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
mod tests {
    use std::error::Error;

    use axum::{
        body::Body,
        http::{
            HeaderValue, Method, Request, StatusCode,
            header::{CONTENT_TYPE, COOKIE, SET_COOKIE},
        },
    };
    use storage::StorageBuilder;
    use storage_testing::TestResult;
    use tower::ServiceExt;
    use url::Url;

    use super::*;
    use crate::{OAuthClients, OidcClient, OidcConfig, router};

    async fn set_cookies(
        auth: JwtAuth,
        path: &str,
        cookie: &Cookie<'static>,
    ) -> Result<(StatusCode, Vec<String>), Box<dyn Error + Send + Sync>> {
        let request = Request::builder()
            .method(Method::GET)
            .uri(path)
            .body(Body::empty())?;
        set_cookies_with(auth, request, cookie).await
    }

    async fn set_cookies_with(
        auth: JwtAuth,
        mut request: Request<Body>,
        cookie: &Cookie<'static>,
    ) -> Result<(StatusCode, Vec<String>), Box<dyn Error + Send + Sync>> {
        request.headers_mut().insert(
            COOKIE,
            HeaderValue::from_str(&format!("theme=dark; {}={}", cookie.name(), cookie.value()))?,
        );
        let origin = Url::parse("http://localhost:5174")?;
        let clients = OAuthClients {
            linkedin: OidcClient::new(OidcConfig::linkedin("cid", "csec", origin.clone())?)?,
            google: OidcClient::new(OidcConfig::google("gcid", "gcsec", origin)?)?,
        };
        let storage =
            StorageBuilder::new("postgres://user:pass@127.0.0.1:5433/unused?sslmode=disable")
                .build()?;
        let response = router(auth, clients, storage, None)
            .oneshot(request)
            .await?;
        let status = response.status();
        let mut cookies = Vec::new();
        for value in response.headers().get_all(SET_COOKIE) {
            cookies.push(value.to_str()?.to_owned());
        }
        Ok((status, cookies))
    }

    #[tokio::test]
    async fn every_authenticated_call_slides_the_session_window() -> TestResult {
        let auth =
            JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?.with_ttl_secs(3600)?;
        let issued = auth.session_cookie("user-42", unix_now() - 60)?;

        let before = unix_now();
        let (status, cookies) = set_cookies(auth.clone(), "/me", &issued).await?;
        let after = unix_now();
        assert_eq!(status, StatusCode::OK);
        assert_eq!(cookies.len(), 1, "{cookies:?}");

        let renewed = Cookie::parse(&cookies[0])?;
        assert_eq!(renewed.name(), "session");
        assert_ne!(renewed.value(), issued.value(), "the window must slide");
        assert_eq!(renewed.max_age().map(|age| age.whole_seconds()), Some(3600));
        assert_eq!(renewed.path(), Some("/"));
        assert_eq!(renewed.http_only(), Some(true));
        assert_eq!(renewed.same_site(), Some(SameSite::Lax));

        let claims = auth
            .validate_token(renewed.value())
            .map_err(|status| format!("renewed token does not validate ({status})"))?;
        assert_eq!(claims.sub, "user-42");
        assert!(
            (before + 3600..=after + 3600).contains(&claims.exp),
            "exp={} is not a fresh window from now",
            claims.exp
        );

        let (_, again) = set_cookies(auth.clone(), "/me", &renewed.into_owned()).await?;
        assert_eq!(
            again.len(),
            1,
            "the renewed token must renew too: {again:?}"
        );

        // /jobs is public now, so the rejected leg goes through a protected one.
        // It needs a session with a valid subject for auth to pass: the handler
        // itself is what rejects with BAD_REQUEST.
        let rejected_issued = auth.session_cookie(
            "01234567-89ab-cdef-0123-456789abcdef",
            unix_now() - 60,
        )?;
        let rejected = Request::builder()
            .method(Method::POST)
            .uri("/searches")
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(r#"{"name": "  "}"#))?;
        let (status, cookies) = set_cookies_with(auth.clone(), rejected, &rejected_issued).await?;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(
            cookies.len(),
            1,
            "a rejected request must still slide: {cookies:?}"
        );

        let (status, cookies) = set_cookies(auth, "/auth/session", &issued).await?;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_eq!(cookies.len(), 1, "renewal fought the clear: {cookies:?}");
        assert!(cookies[0].starts_with("session=;"), "{}", cookies[0]);

        Ok(())
    }
}
