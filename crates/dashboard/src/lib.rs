mod auth;
mod config;
mod error;
mod jobs;
mod saved_searches;

use axum::{
    Extension, Json, Router,
    extract::{Path, Query, Request, State},
    middleware::{self, Next},
    routing::{get, patch, post},
};
use axum_extra::extract::CookieJar;
use serde::Serialize;
use storage::Storage;
use uuid::Uuid;

pub use auth::{
    AccountService, Claims, JwtAuth, OAuthClients, OAuthProvider, OAuthStateClaims, OidcClient,
    OidcConfig, OidcError, OidcProfile,
};
pub use config::ServerConfig;
pub use error::ConfigError;

use auth::{CallbackQuery, OAuthHandlers, StartQuery};
use jobs::{JobsHandlers, JobsQuery, StatsQuery};
use saved_searches::{SavedSearchPayload, SavedSearchesHandlers};

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

#[derive(Serialize)]
struct MeResponse {
    sub: String,
}

pub fn router(auth: JwtAuth, clients: OAuthClients, storage: Storage) -> Router {
    let oauth = OAuthHandlers::new(auth.clone(), clients, AccountService::new(storage.clone()));
    let jobs = JobsHandlers::new(storage.clone());
    let searches = SavedSearchesHandlers::new(storage);

    let protected_oauth = Router::new()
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
        .with_state(oauth.clone());

    let protected_jobs = Router::new()
        .route(
            "/jobs",
            get(
                |State(handlers): State<JobsHandlers>, Query(query): Query<JobsQuery>| async move {
                    handlers.list(query).await
                },
            ),
        )
        .route(
            "/jobs/stats",
            get(
                |State(handlers): State<JobsHandlers>, Query(query): Query<StatsQuery>| async move {
                    handlers.stats(query).await
                },
            ),
        )
        .with_state(jobs);

    let protected_searches = Router::new()
        .route(
            "/searches",
            get(
                |State(handlers): State<SavedSearchesHandlers>,
                 Extension(claims): Extension<Claims>| async move {
                    handlers.list(claims).await
                },
            )
            .post(
                |State(handlers): State<SavedSearchesHandlers>,
                 Extension(claims): Extension<Claims>,
                 Json(payload): Json<SavedSearchPayload>| async move {
                    handlers.create(claims, payload).await
                },
            ),
        )
        .route(
            "/searches/{id}",
            patch(
                |State(handlers): State<SavedSearchesHandlers>,
                 Extension(claims): Extension<Claims>,
                 Path(id): Path<Uuid>,
                 Json(payload): Json<SavedSearchPayload>| async move {
                    handlers.update(claims, id, payload).await
                },
            )
            .delete(
                |State(handlers): State<SavedSearchesHandlers>,
                 Extension(claims): Extension<Claims>,
                 Path(id): Path<Uuid>| async move { handlers.delete(claims, id).await },
            ),
        )
        .with_state(searches);

    let protected = protected_oauth
        .merge(protected_jobs)
        .merge(protected_searches)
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
