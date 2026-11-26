use std::collections::HashMap;

use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*, upsert::excluded};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{error::Result, schema::jobs};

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

impl Job {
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
                jobs::published_at.desc().nulls_last(),
                jobs::created_at.desc(),
            ))
            .select(Self::as_select())
            .load(connection)
            .await?)
    }
}
