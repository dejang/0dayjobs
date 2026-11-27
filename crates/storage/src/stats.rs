use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*, sql_query};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};

use crate::{
    error::Result,
    schema::{companies, job_stats},
};

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = job_stats, check_for_backend(Pg))]
struct JobStatsRow {
    total_jobs: i64,
    remote_jobs: i64,
    updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = companies, check_for_backend(Pg))]
pub struct CompanySummary {
    pub provider: String,
    pub slug: String,
    pub name: Option<String>,
    pub job_count: i64,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JobCatalogStats {
    pub total_jobs: i64,
    pub remote_jobs: i64,
    pub updated_at: Option<DateTime<Utc>>,
    pub companies: Vec<CompanySummary>,
}

impl JobCatalogStats {
    #[instrument(
        name = "job_catalog_stats.refresh",
        skip_all,
        fields(total_jobs, companies)
    )]
    pub async fn refresh(connection: &mut AsyncPgConnection) -> Result<Self> {
        sql_query(
            "INSERT INTO job_stats (id, total_jobs, remote_jobs, updated_at) \
             SELECT TRUE, \
                    COUNT(*), \
                    COUNT(*) FILTER (WHERE is_remote IS TRUE OR workplace_type ILIKE '%remote%'), \
                    now() \
             FROM jobs \
             ON CONFLICT (id) DO UPDATE SET \
                total_jobs = EXCLUDED.total_jobs, \
                remote_jobs = EXCLUDED.remote_jobs, \
                updated_at = EXCLUDED.updated_at",
        )
        .execute(connection)
        .await?;

        sql_query(
            "DELETE FROM companies c \
             WHERE NOT EXISTS ( \
                 SELECT 1 FROM jobs j \
                 WHERE j.provider = c.provider AND j.company_slug = c.slug \
             )",
        )
        .execute(connection)
        .await?;

        sql_query(
            "INSERT INTO companies (provider, slug, name, job_count, updated_at) \
             SELECT provider, \
                    company_slug, \
                    MAX(NULLIF(BTRIM(company_name), '')), \
                    COUNT(*), \
                    now() \
             FROM jobs \
             GROUP BY provider, company_slug \
             ON CONFLICT (provider, slug) DO UPDATE SET \
                name = EXCLUDED.name, \
                job_count = EXCLUDED.job_count, \
                updated_at = EXCLUDED.updated_at",
        )
        .execute(connection)
        .await?;

        let stats = Self::load(connection, i64::MAX).await?;
        Span::current().record("total_jobs", display(stats.total_jobs));
        Span::current().record("companies", display(stats.companies.len()));
        Ok(stats)
    }

    #[instrument(name = "job_catalog_stats.load", skip_all, fields(company_limit))]
    pub async fn load(connection: &mut AsyncPgConnection, company_limit: i64) -> Result<Self> {
        let stats_row: Option<JobStatsRow> = job_stats::table
            .select(JobStatsRow::as_select())
            .first(connection)
            .await
            .optional()?;

        let companies_rows = if company_limit <= 0 {
            Vec::new()
        } else {
            companies::table
                .order((companies::job_count.desc(), companies::slug.asc()))
                .limit(company_limit)
                .select(CompanySummary::as_select())
                .load(connection)
                .await?
        };

        Ok(match stats_row {
            Some(row) => Self {
                total_jobs: row.total_jobs,
                remote_jobs: row.remote_jobs,
                updated_at: Some(row.updated_at),
                companies: companies_rows,
            },
            None => Self {
                total_jobs: 0,
                remote_jobs: 0,
                updated_at: None,
                companies: companies_rows,
            },
        })
    }
}
