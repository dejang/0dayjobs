mod auth;
mod config;
mod error;

use axum::{
    Extension, Json, Router,
    extract::{Request, State},
    middleware::{self, Next},
    routing::get,
};
use axum_extra::extract::CookieJar;
use serde::Serialize;

pub use auth::{Claims, JwtAuth};
pub use config::ServerConfig;
pub use error::ConfigError;

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

#[derive(Serialize)]
struct MeResponse {
    sub: String,
}

pub fn router(auth: JwtAuth) -> Router {
    let protected = Router::new()
        .route(
            "/me",
            get(|Extension(claims): Extension<Claims>| async move {
                Json(MeResponse { sub: claims.sub })
            }),
        )
        .layer(middleware::from_fn_with_state(
            auth,
            |State(auth): State<JwtAuth>, jar: CookieJar, request: Request, next: Next| async move {
                auth.authorize(jar, request, next).await
            },
        ));

    Router::new()
        .route(
            "/health",
            get(|| async { Json(HealthResponse { status: "ok" }) }),
        )
        .merge(protected)
}
