use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use chrono::{DateTime, SecondsFormat, TimeDelta, Utc};
use serde::{Deserialize, Serialize};
use storage::{
    CompanySummary, Job, JobCatalogStats, JobCursor, JobFilter, JobPage, Storage, parse_timestamp,
};
use tracing::error;
use uuid::Uuid;

#[derive(Deserialize)]
pub(crate) struct JobsQuery {
    pub(crate) limit: Option<u32>,
    pub(crate) cursor: Option<String>,
    pub(crate) q: Option<String>,
    pub(crate) location: Option<String>,
    pub(crate) company: Option<String>,
    pub(crate) provider: Option<String>,
    pub(crate) remote: Option<bool>,
    pub(crate) published_within_hours: Option<i64>,
    pub(crate) published_after: Option<String>,
    /// Comma-separated skill names; a job matches when at least one appears in the description.
    pub(crate) skills: Option<String>,
}

#[derive(Deserialize)]
pub(crate) struct StatsQuery {
    pub(crate) company_limit: Option<u32>,
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
}

#[derive(Serialize)]
struct JobResponse {
    id: Uuid,
    provider: String,
    company_slug: String,
    company_name: Option<String>,
    title: String,
    location: Option<String>,
    is_remote: Option<bool>,
    workplace_type: Option<String>,
    department: Option<String>,
    published_at: Option<String>,
    updated_at: Option<String>,
    url: String,
    apply_url: Option<String>,
    description: Option<String>,
    created_at: String,
}

impl From<Job> for JobResponse {
    fn from(job: Job) -> Self {
        Self {
            id: job.id,
            provider: job.provider,
            company_slug: job.company_slug,
            company_name: job.company_name,
            title: job.title,
            location: job.location,
            is_remote: job.is_remote,
            workplace_type: job.workplace_type,
            department: job.department,
            published_at: job
                .published_at
                .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Millis, true)),
            updated_at: job
                .updated_at
                .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Millis, true)),
            url: job.url,
            apply_url: job.apply_url,
            description: job.description,
            created_at: job.created_at.to_rfc3339_opts(SecondsFormat::Millis, true),
        }
    }
}

#[derive(Serialize)]
struct JobsPageResponse {
    items: Vec<JobResponse>,
    next_cursor: Option<String>,
    total_count: i64,
}

#[derive(Serialize)]
struct CompanyStatResponse {
    provider: String,
    slug: String,
    name: Option<String>,
    job_count: i64,
}

impl From<CompanySummary> for CompanyStatResponse {
    fn from(company: CompanySummary) -> Self {
        Self {
            provider: company.provider,
            slug: company.slug,
            name: company.name,
            job_count: company.job_count,
        }
    }
}

#[derive(Serialize)]
struct JobStatsResponse {
    total_jobs: i64,
    remote_jobs: i64,
    updated_at: Option<String>,
    companies: Vec<CompanyStatResponse>,
}

#[derive(Clone)]
pub(crate) struct JobsHandlers {
    storage: Storage,
    default_limit: u32,
    max_limit: u32,
    default_company_limit: u32,
    max_within_hours: i64,
}

impl JobsHandlers {
    pub(crate) fn new(storage: Storage) -> Self {
        Self {
            storage,
            default_limit: 25,
            max_limit: 100,
            default_company_limit: 20,
            max_within_hours: 24 * 365,
        }
    }

    pub(crate) async fn list(&self, query: JobsQuery) -> Response {
        let limit = query.limit.unwrap_or(self.default_limit);
        if limit == 0 || limit > self.max_limit {
            return (
                StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: format!("limit must be between 1 and {}", self.max_limit),
                }),
            )
                .into_response();
        }

        let after = match query.cursor.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(raw) => {
                let Some((raw_micros, raw_id)) = raw.split_once('_') else {
                    return (
                        StatusCode::BAD_REQUEST,
                        Json(ErrorBody {
                            error: "invalid cursor".into(),
                        }),
                    )
                        .into_response();
                };
                let parsed = raw_micros
                    .parse::<i64>()
                    .ok()
                    .and_then(DateTime::<Utc>::from_timestamp_micros)
                    .zip(Uuid::parse_str(raw_id).ok());
                let Some((sort_at, id)) = parsed else {
                    return (
                        StatusCode::BAD_REQUEST,
                        Json(ErrorBody {
                            error: "invalid cursor".into(),
                        }),
                    )
                        .into_response();
                };
                Some(JobCursor { sort_at, id })
            }
        };

        let raw_published_after = query
            .published_after
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());

        if query.published_within_hours.is_some() && raw_published_after.is_some() {
            return (
                StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: "cannot specify both published_within_hours and published_after".into(),
                }),
            )
                .into_response();
        }

        let published_after = if let Some(hours) = query.published_within_hours {
            if hours <= 0 || hours > self.max_within_hours {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(ErrorBody {
                        error: format!(
                            "published_within_hours must be between 1 and {}",
                            self.max_within_hours
                        ),
                    }),
                )
                    .into_response();
            }
            Some(Utc::now() - TimeDelta::hours(hours))
        } else if let Some(raw) = raw_published_after {
            let Some(ts) = parse_timestamp(raw) else {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(ErrorBody {
                        error: "invalid published_after date".into(),
                    }),
                )
                    .into_response();
            };
            Some(ts)
        } else {
            None
        };

        let filter = JobFilter {
            query: query.q,
            location: query.location,
            company_slug: query.company,
            provider: query.provider,
            remote_only: query.remote.unwrap_or(false),
            published_after,
            skills: query
                .skills
                .as_deref()
                .map(|raw| {
                    raw.split(',')
                        .map(str::trim)
                        .filter(|skill| !skill.is_empty())
                        .map(ToOwned::to_owned)
                        .collect()
                })
                .unwrap_or_default(),
        };

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(?err, "failed to acquire database connection for jobs");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load jobs".into(),
                    }),
                )
                    .into_response();
            }
        };

        let page = match JobPage::load(&mut conn, i64::from(limit), after, &filter).await {
            Ok(page) => page,
            Err(err) => {
                error!(?err, "failed to load jobs page");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load jobs".into(),
                    }),
                )
                    .into_response();
            }
        };

        let next_cursor = page
            .next_cursor
            .map(|c| format!("{}_{}", c.sort_at.timestamp_micros(), c.id));
        let items = page.items.into_iter().map(JobResponse::from).collect();

        (
            StatusCode::OK,
            Json(JobsPageResponse {
                items,
                next_cursor,
                total_count: page.total_count,
            }),
        )
            .into_response()
    }

    pub(crate) async fn stats(&self, query: StatsQuery) -> Response {
        let company_limit = query.company_limit.unwrap_or(self.default_company_limit);
        if company_limit == 0 || company_limit > self.max_limit {
            return (
                StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: format!("company_limit must be between 1 and {}", self.max_limit),
                }),
            )
                .into_response();
        }

        let mut conn = match self.storage.connection().await {
            Ok(conn) => conn,
            Err(err) => {
                error!(?err, "failed to acquire database connection for job stats");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load job stats".into(),
                    }),
                )
                    .into_response();
            }
        };

        let stats = match JobCatalogStats::load(&mut conn, i64::from(company_limit)).await {
            Ok(stats) => stats,
            Err(err) => {
                error!(?err, "failed to load job stats");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "could not load job stats".into(),
                    }),
                )
                    .into_response();
            }
        };

        let response = JobStatsResponse {
            total_jobs: stats.total_jobs,
            remote_jobs: stats.remote_jobs,
            updated_at: stats
                .updated_at
                .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Millis, true)),
            companies: stats
                .companies
                .into_iter()
                .map(CompanyStatResponse::from)
                .collect(),
        };

        (StatusCode::OK, Json(response)).into_response()
    }
}
