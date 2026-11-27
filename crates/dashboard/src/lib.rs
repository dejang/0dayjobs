mod auth;
mod config;
mod error;
mod jobs;
mod saved_searches;

use std::sync::Arc;

use axum::{
    Extension, Json, Router,
    extract::{Path, Query, Request, State},
    http::{
        HeaderValue, Method, StatusCode,
        header::{CACHE_CONTROL, PRAGMA},
    },
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, patch, post},
};
use axum_extra::extract::CookieJar;
use serde::Serialize;
use storage::Storage;
use subtle::ConstantTimeEq;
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

async fn require_origin_secret(
    State(expected): State<Arc<str>>,
    request: Request,
    next: Next,
) -> Response {
    if request.method() == Method::GET && request.uri().path() == "/health" {
        return next.run(request).await;
    }
    let authorized = request
        .headers()
        .get("x-origin-secret")
        .and_then(|value| value.to_str().ok())
        .is_some_and(|provided| bool::from(provided.as_bytes().ct_eq(expected.as_bytes())));
    if !authorized {
        return StatusCode::FORBIDDEN.into_response();
    }
    next.run(request).await
}

async fn set_no_store_cache(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers
        .entry(CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    headers
        .entry(PRAGMA)
        .or_insert(HeaderValue::from_static("no-cache"));
    response
}

pub fn router(
    auth: JwtAuth,
    clients: OAuthClients,
    storage: Storage,
    origin_secret: Option<String>,
) -> Router {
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

    let api = public_oauth
        .merge(protected)
        .layer(middleware::from_fn(set_no_store_cache));

    let app = Router::new()
        .route(
            "/health",
            get(|| async { Json(HealthResponse { status: "ok" }) }),
        )
        .merge(api);

    if let Some(secret) = origin_secret.filter(|value| !value.is_empty()) {
        app.layer(middleware::from_fn_with_state(
            Arc::<str>::from(secret),
            require_origin_secret,
        ))
    } else {
        app
    }
}
