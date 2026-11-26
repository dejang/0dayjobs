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
    AccountService, Claims, JwtAuth, OAuthClients, OAuthProvider, OAuthStateClaims, OidcClient,
    OidcConfig, OidcError, OidcProfile,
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

pub fn router(auth: JwtAuth, clients: OAuthClients, storage: Storage) -> Router {
    let oauth = OAuthHandlers::new(auth.clone(), clients, AccountService::new(storage));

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
                 jar: CookieJar| async move {
                    handlers.start(OAuthProvider::LinkedIn, query, jar)
                },
            ),
        )
        .route(
            "/auth/linkedin/callback",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Query(query): Query<CallbackQuery>,
                 jar: CookieJar| async move {
                    handlers.callback(OAuthProvider::LinkedIn, query, jar).await
                },
            ),
        )
        .route(
            "/auth/google",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Query(query): Query<StartQuery>,
                 jar: CookieJar| async move {
                    handlers.start(OAuthProvider::Google, query, jar)
                },
            ),
        )
        .route(
            "/auth/google/callback",
            get(
                |State(handlers): State<OAuthHandlers>,
                 Query(query): Query<CallbackQuery>,
                 jar: CookieJar| async move {
                    handlers.callback(OAuthProvider::Google, query, jar).await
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
