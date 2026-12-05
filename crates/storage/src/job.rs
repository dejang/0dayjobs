use std::collections::HashMap;

use chrono::{DateTime, Utc};
use diesel::{
    dsl::sql,
    pg::Pg,
    prelude::*,
    sql_types::{Bool, Nullable, Text, Timestamptz},
    upsert::excluded,
};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{error::Result, schema::jobs};

diesel::define_sql_function! {
    fn coalesce(x: Nullable<Timestamptz>, y: Timestamptz) -> Timestamptz;
}

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = jobs, check_for_backend(Pg))]
pub struct Job {
    pub id: Uuid,
    pub provider: String,
    pub company_slug: String,
    pub company_name: Option<String>,
    pub external_id: String,
    pub title: String,
    pub location: Option<String>,
    pub is_remote: Option<bool>,
    pub workplace_type: Option<String>,
    pub department: Option<String>,
    pub published_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
    pub url: String,
    pub apply_url: Option<String>,
    pub description: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Insertable)]
#[diesel(table_name = jobs, check_for_backend(Pg))]
pub struct NewJob {
    pub provider: String,
    pub company_slug: String,
    pub company_name: Option<String>,
    pub external_id: String,
    pub title: String,
    pub location: Option<String>,
    pub is_remote: Option<bool>,
    pub workplace_type: Option<String>,
    pub department: Option<String>,
    pub published_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
    pub url: String,
    pub apply_url: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct JobCursor {
    pub sort_at: DateTime<Utc>,
    pub id: Uuid,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct JobFilter {
    /// Words to find in the job title, case-insensitively, in any order. Matches no
    /// other fields; use `skills` for the description.
    pub query: Option<String>,
    pub location: Option<String>,
    pub company_slug: Option<String>,
    pub provider: Option<String>,
    pub remote_only: bool,
    pub published_after: Option<DateTime<Utc>>,
    /// Skills to match against the description; a job matches when at least one appears.
    pub skills: Vec<String>,
}

/// Escapes `\`, `%` and `_` so `raw` can be used inside an ILIKE pattern.
fn escape_like_pattern(raw: &str) -> String {
    raw.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

/// Escapes regex metacharacters so a skill is matched literally.
fn escape_regex(raw: &str) -> String {
    let mut out = String::new();
    for ch in raw.chars() {
        if "\\.^$*+?()[]{}|".contains(ch) {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JobPage {
    pub items: Vec<Job>,
    pub next_cursor: Option<JobCursor>,
    pub total_count: i64,
}

impl Job {
    pub fn cursor(&self) -> JobCursor {
        JobCursor {
            sort_at: self.published_at.unwrap_or(self.created_at),
            id: self.id,
        }
    }

    #[instrument(name = "job.upsert_many", skip_all, fields(input = entries.len(), written))]
    pub async fn upsert_many(
        connection: &mut AsyncPgConnection,
        entries: &[NewJob],
    ) -> Result<Vec<Self>> {
        if entries.is_empty() {
            Span::current().record("written", display(0));
            return Ok(Vec::new());
        }

        // Postgres rejects ON CONFLICT DO UPDATE if one batch contains duplicate conflict keys.
        let mut deduped: HashMap<(&str, &str, &str), &NewJob> =
            HashMap::with_capacity(entries.len());
        for entry in entries {
            deduped.insert(
                (&entry.provider, &entry.company_slug, &entry.external_id),
                entry,
            );
        }
        let unique: Vec<&NewJob> = deduped.into_values().collect();

        let mut saved = Vec::with_capacity(unique.len());
        for chunk in unique.chunks(500) {
            let rows: Vec<Self> = diesel::insert_into(jobs::table)
                .values(chunk.to_vec())
                .on_conflict((jobs::provider, jobs::company_slug, jobs::external_id))
                .do_update()
                .set((
                    jobs::company_name.eq(excluded(jobs::company_name)),
                    jobs::title.eq(excluded(jobs::title)),
                    jobs::location.eq(excluded(jobs::location)),
                    jobs::is_remote.eq(excluded(jobs::is_remote)),
                    jobs::workplace_type.eq(excluded(jobs::workplace_type)),
                    jobs::department.eq(excluded(jobs::department)),
                    jobs::published_at.eq(excluded(jobs::published_at)),
                    jobs::updated_at.eq(excluded(jobs::updated_at)),
                    jobs::url.eq(excluded(jobs::url)),
                    jobs::apply_url.eq(excluded(jobs::apply_url)),
                    jobs::description.eq(excluded(jobs::description)),
                ))
                .returning(Self::as_returning())
                .load(connection)
                .await?;
            saved.extend(rows);
        }
        Span::current().record("written", display(saved.len()));
        Ok(saved)
    }

    #[instrument(name = "job.list", skip_all)]
    pub async fn list(connection: &mut AsyncPgConnection) -> Result<Vec<Self>> {
        Ok(jobs::table
            .order((
                coalesce(jobs::published_at, jobs::created_at).desc(),
                jobs::id.desc(),
            ))
            .select(Self::as_select())
            .load(connection)
            .await?)
    }
}

impl JobPage {
    #[instrument(
        name = "job_page.load",
        skip_all,
        fields(
            limit,
            has_cursor = after.is_some(),
            has_query = filter.query.is_some(),
            has_location = filter.location.is_some(),
            remote_only = filter.remote_only,
            skills = filter.skills.len()
        )
    )]
    pub async fn load(
        connection: &mut AsyncPgConnection,
        limit: i64,
        after: Option<JobCursor>,
        filter: &JobFilter,
    ) -> Result<Self> {
        if limit <= 0 {
            return Ok(Self {
                items: Vec::new(),
                next_cursor: None,
                total_count: 0,
            });
        }

        let mut query = jobs::table.into_boxed_clone::<Pg>();

        if let Some(search) = filter
            .query
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            for word in search.split_whitespace() {
                query = query.filter(jobs::title.ilike(format!("%{}%", escape_like_pattern(word))));
            }
        }

        let skills: Vec<String> = {
            let mut seen = std::collections::HashSet::new();
            let mut out = Vec::new();
            for skill in filter
                .skills
                .iter()
                .map(|skill| skill.trim())
                .filter(|skill| !skill.is_empty())
            {
                if seen.insert(skill.to_lowercase()) {
                    out.push(skill.to_owned());
                }
            }
            out
        };

        if !skills.is_empty() {
            // Match whole words only, so `rust` does not match `trusted`. The
            // boundaries are Unicode word chars, then the skill, then a boundary.
            let pattern = skills
                .iter()
                .map(|skill| format!("([^[:alnum:]_]|^){}([^[:alnum:]_]|$)", escape_regex(skill)))
                .collect::<Vec<_>>()
                .join("|");
            query = query.filter(
                sql::<Bool>("(description ~* ")
                    .bind::<Text, _>(pattern)
                    .sql(")"),
            );
        }

        if let Some(location) = filter
            .location
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            let pattern = format!("%{}%", escape_like_pattern(location));
            query = query.filter(
                jobs::location
                    .ilike(pattern.clone())
                    .or(jobs::workplace_type.ilike(pattern)),
            );
        }

        if let Some(company_slug) = filter
            .company_slug
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            query = query.filter(jobs::company_slug.eq(company_slug));
        }

        if let Some(provider) = filter
            .provider
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            query = query.filter(jobs::provider.eq(provider));
        }

        if filter.remote_only {
            query = query.filter(
                jobs::is_remote
                    .eq(true)
                    .or(jobs::workplace_type.ilike("%remote%")),
            );
        }

        if let Some(published_after) = filter.published_after {
            let sort_at = coalesce(jobs::published_at, jobs::created_at);
            query = query.filter(sort_at.ge(published_after));
        }

        let total_count = query.clone().count().get_result::<i64>(connection).await?;

        if let Some(cursor) = after {
            let sort_at = coalesce(jobs::published_at, jobs::created_at);
            query = query.filter(
                sort_at
                    .lt(cursor.sort_at)
                    .or(sort_at.eq(cursor.sort_at).and(jobs::id.lt(cursor.id))),
            );
        }

        let page_size = usize::try_from(limit).unwrap_or(usize::MAX);
        let mut items: Vec<Job> = query
            .order((
                coalesce(jobs::published_at, jobs::created_at).desc(),
                jobs::id.desc(),
            ))
            .limit(limit.saturating_add(1))
            .select(Job::as_select())
            .load(connection)
            .await?;

        let has_more = items.len() > page_size;
        if has_more {
            items.truncate(page_size);
        }
        let next_cursor = if has_more {
            items.last().map(Job::cursor)
        } else {
            None
        };

        Ok(Self {
            items,
            next_cursor,
            total_count,
        })
    }
}
