use std::{
    error::Error,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    body::{Body, to_bytes},
    http::{
        Method, Request, StatusCode,
        header::{CONTENT_TYPE, COOKIE},
    },
};
use dashboard::{Claims, JwtAuth, OAuthClients, OidcClient, OidcConfig, router};
use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
use serde_json::Value;
use storage::{Storage, StorageBuilder};
use tower::ServiceExt;
use url::Url;

pub fn now_secs() -> Result<u64, Box<dyn Error + Send + Sync>> {
    Ok(SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs())
}

pub fn sign(
    claims: &Claims,
    secret: &str,
    algorithm: Algorithm,
) -> Result<String, Box<dyn Error + Send + Sync>> {
    let key = EncodingKey::from_secret(secret.as_bytes())?;
    Ok(encode(&Header::new(algorithm), claims, &key)?)
}

pub fn router_with_storage(
    auth: JwtAuth,
    storage: Storage,
    origin_secret: Option<String>,
) -> Result<axum::Router, Box<dyn Error + Send + Sync>> {
    let origin = Url::parse("http://localhost:5174")?;
    let clients = OAuthClients {
        linkedin: OidcClient::new(OidcConfig::linkedin("cid", "csec", origin.clone())?)?,
        google: OidcClient::new(OidcConfig::google("gcid", "gcsec", origin)?)?,
    };
    Ok(router(auth, clients, storage, origin_secret))
}

pub fn test_router(
    auth: JwtAuth,
    origin_secret: Option<String>,
) -> Result<axum::Router, Box<dyn Error + Send + Sync>> {
    let storage = StorageBuilder::new("postgres://user:pass@127.0.0.1:5433/unused?sslmode=disable")
        .build()?;
    router_with_storage(auth, storage, origin_secret)
}

pub async fn request_api(
    app: &axum::Router,
    method: Method,
    path: &str,
    cookie_header: Option<&str>,
    payload: Option<Value>,
) -> Result<(StatusCode, Value), Box<dyn Error + Send + Sync>> {
    let mut builder = Request::builder().method(method).uri(path);
    if let Some(cookie) = cookie_header {
        builder = builder.header(COOKIE, cookie);
    }
    let body = if let Some(json_body) = payload {
        builder = builder.header(CONTENT_TYPE, "application/json");
        Body::from(serde_json::to_vec(&json_body)?)
    } else {
        Body::empty()
    };
    let response = app.clone().oneshot(builder.body(body)?).await?;
    let status = response.status();
    let bytes = to_bytes(response.into_body(), usize::MAX).await?;
    let body = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes)?
    };
    Ok((status, body))
}

pub async fn send(
    path: &str,
    cookie_header: Option<&str>,
    auth: JwtAuth,
) -> Result<(StatusCode, Value), Box<dyn Error + Send + Sync>> {
    let app = test_router(auth, None)?;
    request_api(&app, Method::GET, path, cookie_header, None).await
}
