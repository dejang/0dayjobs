#[cfg(test)]
mod tests {
    use chrono::{TimeDelta, Utc};
    use storage::{ExtractorRun, Job, NewJob};
    use storage_testing::TestResult;

    use crate::support::database::test_database;

    fn sample_job(external_id: &str, title: &str) -> NewJob {
        NewJob {
            provider: "ashby".into(),
            company_slug: "acme".into(),
            company_name: Some("Acme".into()),
            external_id: external_id.into(),
            title: title.into(),
            location: Some("Remote".into()),
            is_remote: Some(true),
            workplace_type: Some("Remote".into()),
            department: Some("Engineering".into()),
            published_at: Some(Utc::now()),
            updated_at: None,
            url: format!("https://jobs.ashbyhq.com/acme/{external_id}"),
            apply_url: Some(format!("https://jobs.ashbyhq.com/acme/{external_id}/apply")),
            description: Some("Build great things".into()),
        }
    }

    #[tokio::test]
    async fn job_upsert_many_inserts_deduplicates_and_updates_existing_rows() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;

                assert!(Job::upsert_many(&mut conn, &[]).await?.is_empty());

                // Duplicate keys in the same batch are deduplicated before upsert.
                let first_v1 = sample_job("job-1", "Senior Rust Engineer");
                let first_v2 = sample_job("job-1", "Staff Rust Engineer");
                let second = sample_job("job-2", "Platform Engineer");
                let written = Job::upsert_many(&mut conn, &[first_v1, first_v2, second]).await?;
                assert_eq!(written.len(), 2);

                let rows = Job::list(&mut conn).await?;
                assert_eq!(rows.len(), 2);
                let job1 = rows
                    .iter()
                    .find(|j| j.external_id == "job-1")
                    .ok_or("missing job-1")?;
                assert_eq!(job1.title, "Staff Rust Engineer");
                let original_id = job1.id;

                // Subsequent upsert updates mutable fields in place without creating duplicates.
                let mut updated = sample_job("job-1", "Principal Rust Engineer");
                updated.location = Some("Berlin".into());
                updated.is_remote = Some(false);
                let written2 = Job::upsert_many(&mut conn, &[updated]).await?;
                assert_eq!(written2.len(), 1);

                let rows2 = Job::list(&mut conn).await?;
                assert_eq!(rows2.len(), 2);
                let job1_after = rows2
                    .iter()
                    .find(|j| j.external_id == "job-1")
                    .ok_or("missing job-1 after update")?;
                assert_eq!(job1_after.id, original_id);
                assert_eq!(job1_after.title, "Principal Rust Engineer");
                assert_eq!(job1_after.location.as_deref(), Some("Berlin"));
                assert_eq!(job1_after.is_remote, Some(false));
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn extractor_run_latest_returns_most_recent_timestamp() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;

                assert_eq!(ExtractorRun::latest(&mut conn).await?, None);

                let earlier = Utc::now() - TimeDelta::hours(2);
                let later = Utc::now();
                let first = ExtractorRun::record(&mut conn, earlier).await?;
                let second = ExtractorRun::record(&mut conn, later).await?;

                let latest = ExtractorRun::latest(&mut conn)
                    .await?
                    .ok_or("expected latest run")?;
                assert_eq!(latest.id, second.id);
                assert_ne!(latest.id, first.id);
                assert!(latest.ran_at > first.ran_at);
                Ok(())
            })
            .await
    }
}
