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

#[cfg(test)]
mod tests {
    use chrono::Utc;
    use storage_testing::{TestDatabase, TestResult};

    use crate::{Job, JobCatalogStats, NewJob};

    fn sample_job(
        company_slug: &str,
        company_name: &str,
        external_id: &str,
        is_remote: bool,
    ) -> NewJob {
        NewJob {
            provider: "ashby".into(),
            company_slug: company_slug.into(),
            company_name: Some(company_name.into()),
            external_id: external_id.into(),
            title: format!("Role {external_id}"),
            location: Some(if is_remote { "Remote" } else { "Berlin" }.into()),
            is_remote: Some(is_remote),
            workplace_type: Some(if is_remote { "Remote" } else { "On-site" }.into()),
            department: Some("Engineering".into()),
            published_at: Some(Utc::now()),
            updated_at: None,
            url: format!("https://jobs.ashbyhq.com/{company_slug}/{external_id}"),
            apply_url: None,
            description: Some("Details".into()),
        }
    }

    #[tokio::test]
    async fn refresh_and_load_record_global_and_company_counts() -> TestResult {
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;

                let empty = JobCatalogStats::load(&mut conn, 10).await?;
                assert_eq!(empty.total_jobs, 0);
                assert_eq!(empty.remote_jobs, 0);
                assert_eq!(empty.updated_at, None);
                assert!(empty.companies.is_empty());

                Job::upsert_many(
                    &mut conn,
                    &[
                        sample_job("acme", "Acme", "j1", false),
                        sample_job("northwind", "Northwind", "j2", true),
                        sample_job("northwind", "Northwind", "j3", false),
                    ],
                )
                .await?;

                let refreshed = JobCatalogStats::refresh(&mut conn).await?;
                assert_eq!(refreshed.total_jobs, 3);
                assert_eq!(refreshed.remote_jobs, 1);
                assert!(refreshed.updated_at.is_some());
                assert_eq!(refreshed.companies.len(), 2);
                assert_eq!(refreshed.companies[0].slug, "northwind");
                assert_eq!(refreshed.companies[0].job_count, 2);
                assert_eq!(refreshed.companies[1].slug, "acme");
                assert_eq!(refreshed.companies[1].job_count, 1);

                let limited = JobCatalogStats::load(&mut conn, 1).await?;
                assert_eq!(limited.total_jobs, 3);
                assert_eq!(limited.companies.len(), 1);
                assert_eq!(limited.companies[0].slug, "northwind");

                let zero_limit = JobCatalogStats::load(&mut conn, 0).await?;
                assert!(zero_limit.companies.is_empty());

                Ok(())
            })
            .await
    }
}
