#[cfg(test)]
mod tests {
    use chrono::{TimeDelta, Utc};
    use diesel_async::AsyncPgConnection;
    use storage::{
        ExtractorRun, Job, JobFilter, JobPage, NewJob, NewSavedSearch, SavedSearch,
        SavedSearchChanges, StorageError,
    };
    use storage_testing::{TestResult, seed_user};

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
    async fn job_page_paginates_latest_jobs_without_duplicates_when_new_jobs_arrive() -> TestResult
    {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let base = Utc::now() - TimeDelta::hours(10);
                let filter = JobFilter::default();

                let entries: Vec<NewJob> = [
                    ("oldest", base),
                    ("mid-a", base + TimeDelta::hours(2)),
                    ("mid-b", base + TimeDelta::hours(2)),
                    ("recent", base + TimeDelta::hours(4)),
                    ("newest", base + TimeDelta::hours(6)),
                ]
                .into_iter()
                .map(|(id, ts)| {
                    let mut job = sample_job(id, id);
                    job.published_at = Some(ts);
                    job
                })
                .collect();
                Job::upsert_many(&mut conn, &entries).await?;

                let page1 = JobPage::load(&mut conn, 2, None, &filter).await?;
                assert_eq!(page1.items.len(), 2);
                assert_eq!(page1.total_count, 5);
                assert_eq!(page1.items[0].external_id, "newest");
                assert_eq!(page1.items[1].external_id, "recent");
                let cursor1 = page1.next_cursor.ok_or("expected next_cursor on page 1")?;

                let mut arrived = sample_job("arrived-later", "Arrived Later");
                arrived.published_at = Some(base + TimeDelta::hours(8));
                Job::upsert_many(&mut conn, &[arrived]).await?;

                let page2 = JobPage::load(&mut conn, 2, Some(cursor1), &filter).await?;
                assert_eq!(page2.items.len(), 2);
                let mut mid_ids: Vec<&str> =
                    page2.items.iter().map(|j| j.external_id.as_str()).collect();
                mid_ids.sort_unstable();
                assert_eq!(mid_ids, vec!["mid-a", "mid-b"]);
                assert!(page2.items[0].id > page2.items[1].id);
                let cursor2 = page2.next_cursor.ok_or("expected next_cursor on page 2")?;

                let page3 = JobPage::load(&mut conn, 2, Some(cursor2), &filter).await?;
                assert_eq!(page3.items.len(), 1);
                assert_eq!(page3.total_count, 6);
                assert_eq!(page3.items[0].external_id, "oldest");
                assert_eq!(page3.next_cursor, None);

                let empty = JobPage::load(&mut conn, 0, None, &filter).await?;
                assert!(empty.items.is_empty());
                assert_eq!(empty.next_cursor, None);

                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn job_page_filters_by_title_skills_location_date_company_and_remote() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let now = Utc::now();

                let mut rust_berlin = sample_job("j1", "Backend Engineer");
                rust_berlin.description =
                    Some("Build distributed **Postgres** pipelines in Rust.".into());
                rust_berlin.location = Some("Berlin, Germany".into());
                rust_berlin.is_remote = Some(false);
                rust_berlin.workplace_type = Some("Hybrid".into());
                rust_berlin.published_at = Some(now - TimeDelta::hours(2));

                let mut rust_remote = sample_job("j2", "Senior Rust Systems Engineer");
                rust_remote.company_slug = "northwind".into();
                rust_remote.company_name = Some("Northwind".into());
                rust_remote.description = Some("Trusted low-latency ingestion services.".into());
                rust_remote.location = Some("Remote - EU".into());
                rust_remote.is_remote = Some(true);
                rust_remote.workplace_type = Some("Remote".into());
                rust_remote.published_at = Some(now - TimeDelta::days(5));

                let mut design_paris = sample_job("j3", "Product Designer");
                design_paris.company_slug = "northwind".into();
                design_paris.company_name = Some("Northwind".into());
                design_paris.description = Some("Design crisp interfaces in Figma.".into());
                design_paris.location = Some("Paris".into());
                design_paris.is_remote = Some(false);
                design_paris.workplace_type = Some("On-site".into());
                design_paris.published_at = Some(now - TimeDelta::hours(1));

                Job::upsert_many(&mut conn, &[rust_berlin, rust_remote, design_paris]).await?;

                let exact = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        query: Some("Backend Engineer".into()),
                        ..JobFilter::default()
                    },
                )
                .await?;
                let ids: Vec<&str> = exact.items.iter().map(|j| j.external_id.as_str()).collect();
                assert_eq!(ids, vec!["j1"]);

                let lower = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        query: Some("backend engineer".into()),
                        ..JobFilter::default()
                    },
                )
                .await?;
                assert_eq!(lower.items.len(), 1);
                assert_eq!(lower.items[0].external_id, "j1");

                let keyword = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        query: Some("engineer".into()),
                        ..JobFilter::default()
                    },
                )
                .await?;
                let keyword_ids: Vec<&str> = keyword
                    .items
                    .iter()
                    .map(|j| j.external_id.as_str())
                    .collect();
                assert_eq!(keyword_ids, vec!["j1", "j2"]);

                let both_words = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        query: Some("engineer rust".into()),
                        ..JobFilter::default()
                    },
                )
                .await?;
                let both_ids: Vec<&str> = both_words
                    .items
                    .iter()
                    .map(|j| j.external_id.as_str())
                    .collect();
                assert_eq!(both_ids, vec!["j2"]);

                // Skills are matched against the description; any skill is enough.
                let postgres = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        skills: vec!["postgres".into()],
                        ..JobFilter::default()
                    },
                )
                .await?;
                let ids: Vec<&str> = postgres
                    .items
                    .iter()
                    .map(|j| j.external_id.as_str())
                    .collect();
                assert_eq!(ids, vec!["j1"]);

                // A job matches when ANY of the skills appears in its description.
                let combined_skills = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        skills: vec!["postgres".into(), "figma".into()],
                        ..JobFilter::default()
                    },
                )
                .await?;
                let combined_ids: Vec<&str> = combined_skills
                    .items
                    .iter()
                    .map(|j| j.external_id.as_str())
                    .collect();
                assert_eq!(combined_ids, vec!["j3", "j1"]);

                // Skills match whole words: `rust` must not match "trusted".
                let whole_word = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        skills: vec!["rust".into()],
                        ..JobFilter::default()
                    },
                )
                .await?;
                let whole_word_ids: Vec<&str> = whole_word
                    .items
                    .iter()
                    .map(|j| j.external_id.as_str())
                    .collect();
                assert_eq!(whole_word_ids, vec!["j1"]);

                // Title + skills + location + published_after narrows accurately.
                let combined = JobPage::load(
                    &mut conn,
                    10,
                    None,
                    &JobFilter {
                        query: Some("Backend Engineer".into()),
                        skills: vec!["postgres".into()],
                        location: Some("berlin".into()),
                        published_after: Some(now - TimeDelta::hours(24)),
                        ..JobFilter::default()
                    },
                )
                .await?;
                assert_eq!(combined.items.len(), 1);
                assert_eq!(combined.items[0].external_id, "j1");

                Ok(())
            })
            .await
    }

    async fn search_titles(
        connection: &mut AsyncPgConnection,
        query: &str,
    ) -> Result<Vec<String>, StorageError> {
        let page = JobPage::load(
            connection,
            10,
            None,
            &JobFilter {
                query: Some(query.into()),
                ..JobFilter::default()
            },
        )
        .await?;
        let mut ids: Vec<String> = page.items.iter().map(|j| j.external_id.clone()).collect();
        ids.sort();
        Ok(ids)
    }

    #[tokio::test]
    async fn job_page_matches_a_single_title_keyword_against_every_title_containing_it()
    -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let now = Utc::now();

                let titles = [
                    ("senior-engineer", "Senior Software Engineer"),
                    ("junior-engineer", "Junior Software Engineer"),
                    ("eng-manager", "Engineering Manager"),
                    ("data-analyst", "Data Analyst"),
                    ("designer", "Product Designer"),
                ];
                let entries: Vec<NewJob> = titles
                    .iter()
                    .enumerate()
                    .map(|(index, (external_id, title))| {
                        let mut job = sample_job(external_id, title);
                        job.published_at = Some(now - TimeDelta::minutes(index as i64));
                        job
                    })
                    .collect();
                Job::upsert_many(&mut conn, &entries).await?;

                assert_eq!(
                    search_titles(&mut conn, "engineer").await?,
                    vec!["eng-manager", "junior-engineer", "senior-engineer"]
                );
                assert_eq!(
                    search_titles(&mut conn, "senior").await?,
                    vec!["senior-engineer"]
                );
                assert_eq!(
                    search_titles(&mut conn, "manager").await?,
                    vec!["eng-manager"]
                );
                assert_eq!(
                    search_titles(&mut conn, "analyst").await?,
                    vec!["data-analyst"]
                );

                assert_eq!(search_titles(&mut conn, "ENGINEER").await?.len(), 3);
                assert_eq!(
                    search_titles(&mut conn, "Software Engineer").await?,
                    vec!["junior-engineer", "senior-engineer"]
                );

                let mut designer = sample_job("designer", "Product Designer");
                designer.description = Some("We hire Rust engineers.".into());
                designer.published_at = Some(now);
                Job::upsert_many(&mut conn, &[designer]).await?;
                assert!(
                    !search_titles(&mut conn, "engineer")
                        .await?
                        .iter()
                        .any(|id| id == "designer"),
                    "the title box searches titles, not descriptions"
                );

                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn saved_searches_are_scoped_to_their_user_and_support_crud() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let alice_id = seed_user(&mut conn, "Alice", "alice@example.com").await?;
                let bob_id = seed_user(&mut conn, "Bob", "bob@example.com").await?;

                let created = SavedSearch::create(
                    &mut conn,
                    &NewSavedSearch {
                        user_id: alice_id,
                        name: "Rust in Berlin".into(),
                        keywords: Some("rust postgres".into()),
                        location: Some("Berlin".into()),
                        published_within_hours: Some(24),
                        published_after: None,
                    },
                )
                .await?;
                assert_eq!(created.name, "Rust in Berlin");
                assert_eq!(created.published_within_hours, Some(24));

                assert_eq!(
                    SavedSearch::list_for_user(&mut conn, alice_id).await?.len(),
                    1
                );
                assert!(
                    SavedSearch::list_for_user(&mut conn, bob_id)
                        .await?
                        .is_empty()
                );

                // Bob cannot update or delete Alice's saved search.
                let bob_update = SavedSearch::update_for_user(
                    &mut conn,
                    created.id,
                    bob_id,
                    &SavedSearchChanges {
                        name: Some("Hijacked".into()),
                        ..SavedSearchChanges::default()
                    },
                )
                .await?;
                assert_eq!(bob_update, None);
                assert_eq!(
                    SavedSearch::delete_for_user(&mut conn, created.id, bob_id).await?,
                    None
                );

                // Alice can switch from relative window to custom start date.
                let custom_since = Utc::now() - TimeDelta::days(3);
                let updated = SavedSearch::update_for_user(
                    &mut conn,
                    created.id,
                    alice_id,
                    &SavedSearchChanges {
                        name: Some("EU Rust".into()),
                        published_within_hours: Some(None),
                        published_after: Some(Some(custom_since)),
                        ..SavedSearchChanges::default()
                    },
                )
                .await?
                .ok_or("expected updated saved search")?;
                assert_eq!(updated.name, "EU Rust");
                assert_eq!(updated.published_within_hours, None);
                assert!(updated.published_after.is_some());

                assert!(
                    SavedSearch::delete_for_user(&mut conn, created.id, alice_id)
                        .await?
                        .is_some()
                );
                assert!(
                    SavedSearch::list_for_user(&mut conn, alice_id)
                        .await?
                        .is_empty()
                );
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
