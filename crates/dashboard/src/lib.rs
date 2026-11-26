mod auth;
mod config;
mod error;

use axum::{
    Extension, Json, Router,
    extract::{Query, Request, State},
    middleware::{self, Next},
    routing::{get, post},
};
use axum_extra::extract::CookieJar;
use serde::Serialize;
use storage::Storage;

pub use auth::{
    AccountService, Claims, JwtAuth, LinkedInClient, LinkedInConfig, LinkedInError,
    LinkedInProfile, OAuthStateClaims,
};
pub use config::ServerConfig;
pub use error::ConfigError;

use auth::{CallbackQuery, OAuthHandlers, StartQuery};

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

#[derive(Serialize)]
struct MeResponse {
    sub: String,
}

pub fn router(auth: JwtAuth, linkedin: LinkedInClient, storage: Storage) -> Router {
    let oauth = OAuthHandlers::new(auth.clone(), linkedin, AccountService::new(storage));

    let protected = Router::new()
        .route(
            "/me",
            get(|Extension(claims): Extension<Claims>| async move {
                Json(MeResponse { sub: claims.sub })
            }),
        )
        .route(
            "/auth/session",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Extension(claims): Extension<Claims>,
                 jar: CookieJar| async move { handlers.session(claims, jar).await },
            ),
        )
        .with_state(oauth.clone())
        .layer(middleware::from_fn_with_state(
            auth,
            |State(auth): State<JwtAuth>, jar: CookieJar, request: Request, next: Next| async move {
                auth.authorize(jar, request, next).await
            },
        ));

    let public_oauth = Router::new()
        .route(
            "/auth/linkedin",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Query(query): Query<StartQuery>,
                 jar: CookieJar| async move { handlers.start_linkedin(query, jar) },
            ),
        )
        .route(
            "/auth/linkedin/callback",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Query(query): Query<CallbackQuery>,
                 jar: CookieJar| async move {
                    handlers.linkedin_callback(query, jar).await
                },
            ),
        )
        .route(
            "/auth/logout",
            post(
                |State(handlers): State<OAuthHandlers>, jar: CookieJar| async move {
                    handlers.logout(jar)
                },
            ),
        )
        .with_state(oauth);

    Router::new()
        .route(
            "/health",
            get(|| async { Json(HealthResponse { status: "ok" }) }),
        )
        .merge(public_oauth)
        .merge(protected)
}
