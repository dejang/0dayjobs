use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use chrono::{DateTime, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};
use storage::{NewSavedSearch, SavedSearch, SavedSearchChanges, Storage, parse_timestamp};
use tracing::error;
use uuid::Uuid;

use crate::auth::Claims;

#[derive(Deserialize)]
pub(crate) struct SavedSearchPayload {
    name: String,
    keywords: Option<String>,
    location: Option<String>,
    published_within_hours: Option<i32>,
    published_after: Option<String>,
}

impl SavedSearchPayload {
    fn validate(
        self,
        max_name_len: usize,
        max_within_hours: i32,
    ) -> Result<ValidatedSearch, (StatusCode, String)> {
        let name = self.name.trim().to_string();
        if name.is_empty() {
            return Err((StatusCode::BAD_REQUEST, "name is required".into()));
        }
        if name.chars().count() > max_name_len {
            return Err((
                StatusCode::BAD_REQUEST,
                format!("name must be at most {max_name_len} characters"),
            ));
        }

        let keywords = self
            .keywords
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let location = self
            .location
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let raw_after = self
            .published_after
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty());

        if self.published_within_hours.is_some() && raw_after.is_some() {
            return Err((
                StatusCode::BAD_REQUEST,
                "cannot specify both published_within_hours and published_after".into(),
            ));
        }

        if let Some(hours) = self.published_within_hours
            && (hours <= 0 || hours > max_within_hours)
        {
            return Err((
                StatusCode::BAD_REQUEST,
                format!("published_within_hours must be between 1 and {max_within_hours}"),
            ));
        }

        let published_after = match raw_after {
            None => None,
            Some(raw) => match parse_timestamp(raw) {
                Some(ts) => Some(ts),
                None => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        "invalid published_after date".into(),
                    ));
                }
            },
        };

        Ok(ValidatedSearch {
            name,
            keywords,
            location,
            published_within_hours: self.published_within_hours,
            published_after,
        })
    }
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
}

#[derive(Serialize)]
struct SavedSearchResponse {
    id: Uuid,
    name: String,
    keywords: Option<String>,
    location: Option<String>,
    published_within_hours: Option<i32>,
    published_after: Option<String>,
    created_at: String,
    updated_at: String,
}

impl From<SavedSearch> for SavedSearchResponse {
    fn from(search: SavedSearch) -> Self {
        Self {
            id: search.id,
            name: search.name,
            keywords: search.keywords,
            location: search.location,
            published_within_hours: search.published_within_hours,
            published_after: search
                .published_after
                .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Millis, true)),
            created_at: search
                .created_at
                .to_rfc3339_opts(SecondsFormat::Millis, true),
            updated_at: search
                .updated_at
                .to_rfc3339_opts(SecondsFormat::Millis, true),
        }
    }
}

#[derive(Serialize)]
struct SavedSearchListResponse {
    items: Vec<SavedSearchResponse>,
}

struct ValidatedSearch {
    name: String,
    keywords: Option<String>,
    location: Option<String>,
    published_within_hours: Option<i32>,
    published_after: Option<DateTime<Utc>>,
}

#[derive(Clone)]
pub(crate) struct SavedSearchesHandlers {
    storage: Storage,
    max_name_len: usize,
    max_within_hours: i32,
}

impl SavedSearchesHandlers {
    pub(crate) fn new(storage: Storage) -> Self {
        Self {
            storage,
            max_name_len: 100,
            max_within_hours: 24 * 365,
        }
    }

    fn parse_user_id(&self, claims: &Claims) -> Result<Uuid, (StatusCode, String)> {
        Uuid::parse_str(claims.sub.trim())
            .map_err(|_| (StatusCode::UNAUTHORIZED, "invalid session subject".into()))
    }

    pub(crate) async fn list(&self, claims: Claims) -> Response {
        let user_id = match self.parse_user_id(&claims) {
            Ok(id) => id,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(
                    ?err,
                    "failed to acquire database connection for saved searches"
                );
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load saved searches".into(),
                    }),
                )
                    .into_response();
            }
        };

        let items = match SavedSearch::list_for_user(&mut conn, user_id).await {
            Ok(rows) => rows.into_iter().map(SavedSearchResponse::from).collect(),
            Err(err) => {
                error!(?err, "failed to list saved searches");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load saved searches".into(),
                    }),
                )
                    .into_response();
            }
        };

        (StatusCode::OK, Json(SavedSearchListResponse { items })).into_response()
    }

    pub(crate) async fn create(&self, claims: Claims, payload: SavedSearchPayload) -> Response {
        let user_id = match self.parse_user_id(&claims) {
            Ok(id) => id,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };
        let validated = match payload.validate(self.max_name_len, self.max_within_hours) {
            Ok(v) => v,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(
                    ?err,
                    "failed to acquire database connection for saved search create"
                );
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not save search".into(),
                    }),
                )
                    .into_response();
            }
        };

        let entry = NewSavedSearch {
            user_id,
            name: validated.name,
            keywords: validated.keywords,
            location: validated.location,
            published_within_hours: validated.published_within_hours,
            published_after: validated.published_after,
        };

        match SavedSearch::create(&mut conn, &entry).await {
            Ok(created) => (
                StatusCode::CREATED,
                Json(SavedSearchResponse::from(created)),
            )
                .into_response(),
            Err(err) => {
                error!(?err, "failed to create saved search");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not save search".into(),
                    }),
                )
                    .into_response()
            }
        }
    }

    pub(crate) async fn update(
        &self,
        claims: Claims,
        id: Uuid,
        payload: SavedSearchPayload,
    ) -> Response {
        let user_id = match self.parse_user_id(&claims) {
            Ok(id) => id,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };
        let validated = match payload.validate(self.max_name_len, self.max_within_hours) {
            Ok(v) => v,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(
                    ?err,
                    "failed to acquire database connection for saved search update"
                );
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not update search".into(),
                    }),
                )
                    .into_response();
            }
        };

        let changes = SavedSearchChanges {
            name: Some(validated.name),
            keywords: Some(validated.keywords),
            location: Some(validated.location),
            published_within_hours: Some(validated.published_within_hours),
            published_after: Some(validated.published_after),
            updated_at: None,
        };

        match SavedSearch::update_for_user(&mut conn, id, user_id, &changes).await {
            Ok(Some(updated)) => {
                (StatusCode::OK, Json(SavedSearchResponse::from(updated))).into_response()
            }
            Ok(None) => (
                StatusCode::NOT_FOUND,
                Json(ErrorBody {
                    error: "saved search not found".into(),
                }),
            )
                .into_response(),
            Err(err) => {
                error!(?err, "failed to update saved search");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not update search".into(),
                    }),
                )
                    .into_response()
            }
        }
    }

    pub(crate) async fn delete(&self, claims: Claims, id: Uuid) -> Response {
        let user_id = match self.parse_user_id(&claims) {
            Ok(id) => id,
            Err((status, error)) => return (status, Json(ErrorBody { error })).into_response(),
        };

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(
                    ?err,
                    "failed to acquire database connection for saved search delete"
                );
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not delete search".into(),
                    }),
                )
                    .into_response();
            }
        };

        match SavedSearch::delete_for_user(&mut conn, id, user_id).await {
            Ok(Some(_)) => StatusCode::NO_CONTENT.into_response(),
            Ok(None) => (
                StatusCode::NOT_FOUND,
                Json(ErrorBody {
                    error: "saved search not found".into(),
                }),
            )
                .into_response(),
            Err(err) => {
                error!(?err, "failed to delete saved search");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not delete search".into(),
                    }),
                )
                    .into_response()
            }
        }
    }
}
