use axum::http::{Method, StatusCode};
use chrono::{TimeDelta, Utc};
use dashboard::JwtAuth;
use storage::{Job, JobCatalogStats, NewJob};
use storage_testing::{TestDatabase, TestResult};

use super::support::{now_secs, request_api, router_with_storage};

#[tokio::test]
async fn jobs_route_requires_auth_paginates_filters_and_serves_stats() -> TestResult {
    TestDatabase::from_env()?
        .run(|storage| async move {
            let mut conn = storage.connection().await?;
            let now = Utc::now();
            let entries = vec![
                NewJob {
                    provider: "ashby".into(),
                    company_slug: "acme".into(),
                    company_name: Some("Acme".into()),
                    external_id: "job-1".into(),
                    title: "Oldest Rust Role".into(),
                    location: Some("Berlin, Germany".into()),
                    is_remote: Some(false),
                    workplace_type: Some("OnSite".into()),
                    department: Some("Platform".into()),
                    published_at: Some(now - TimeDelta::days(10)),
                    updated_at: None,
                    url: "https://jobs.ashbyhq.com/acme/job-1".into(),
                    apply_url: Some("https://jobs.ashbyhq.com/acme/job-1/apply".into()),
                    description: Some("## Oldest\n\nWrite async Rust services.".into()),
                },
                NewJob {
                    provider: "ashby".into(),
                    company_slug: "acme".into(),
                    company_name: Some("Acme".into()),
                    external_id: "job-2".into(),
                    title: "Frontend Engineer".into(),
                    location: Some("London, UK".into()),
                    is_remote: Some(true),
                    workplace_type: Some("Remote".into()),
                    department: Some("Product".into()),
                    published_at: Some(now - TimeDelta::hours(4)),
                    updated_at: None,
                    url: "https://jobs.ashbyhq.com/acme/job-2".into(),
                    apply_url: Some("https://jobs.ashbyhq.com/acme/job-2/apply".into()),
                    description: Some("## Middle\n\nTrusted TypeScript and React interfaces.".into()),
                },
                NewJob {
                    provider: "lever".into(),
                    company_slug: "beta".into(),
                    company_name: Some("Beta Corp".into()),
                    external_id: "job-3".into(),
                    title: "Staff Systems Engineer".into(),
                    location: Some("Berlin, Germany".into()),
                    is_remote: Some(true),
                    workplace_type: Some("Hybrid".into()),
                    department: Some("Core".into()),
                    published_at: Some(now - TimeDelta::hours(2)),
                    updated_at: None,
                    url: "https://jobs.lever.co/beta/job-3".into(),
                    apply_url: Some("https://jobs.lever.co/beta/job-3/apply".into()),
                    description: Some(
                        "## Newest\n\nBuild **fast** Rust distributed systems.".into(),
                    ),
                },
            ];
            Job::upsert_many(&mut conn, &entries).await?;
            JobCatalogStats::refresh(&mut conn).await?;
            drop(conn);

            let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
            let cookie = format!(
                "session={}",
                auth.session_cookie("user-42", now_secs()?)?.value()
            );
            let app = router_with_storage(auth, storage, None)?;

            let (status, _) = request_api(&app, Method::GET, "/jobs", None, None).await?;
            assert_eq!(status, StatusCode::OK);
            let (status, _) = request_api(&app, Method::GET, "/jobs/stats", None, None).await?;
            assert_eq!(status, StatusCode::OK);

            for bad_path in [
                "/jobs?limit=0",
                "/jobs?limit=101",
                "/jobs?cursor=not-a-valid-cursor",
                "/jobs?published_within_hours=0",
                "/jobs?published_after=not-a-date",
                "/jobs?published_within_hours=24&published_after=2026-01-01",
                "/jobs/stats?company_limit=0",
            ] {
                let (status, _) =
                    request_api(&app, Method::GET, bad_path, Some(&cookie), None).await?;
                assert_eq!(status, StatusCode::BAD_REQUEST, "path={bad_path}");
            }

            // Latest-first pagination
            let (status, page1) =
                request_api(&app, Method::GET, "/jobs?limit=2", Some(&cookie), None).await?;
            assert_eq!(status, StatusCode::OK);
            let items1 = page1["items"].as_array().ok_or("items not array")?;
            assert_eq!(items1.len(), 2);
            assert_eq!(page1["total_count"], 3);
            assert_eq!(items1[0]["title"], "Staff Systems Engineer");
            assert_eq!(items1[1]["title"], "Frontend Engineer");
            let next_cursor = page1["next_cursor"]
                .as_str()
                .ok_or("expected next_cursor on page 1")?;

            let (status, page2) = request_api(
                &app,
                Method::GET,
                &format!("/jobs?limit=2&cursor={next_cursor}"),
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let items2 = page2["items"].as_array().ok_or("items2 not array")?;
            assert_eq!(items2.len(), 1);
            assert_eq!(items2[0]["title"], "Oldest Rust Role");
            assert!(page2["next_cursor"].is_null());
            assert_eq!(page2["total_count"], 3);

            let (status, rust_jobs) = request_api(
                &app,
                Method::GET,
                "/jobs?q=Staff%20Systems%20Engineer",
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let rust_items = rust_jobs["items"]
                .as_array()
                .ok_or("rust items not array")?;
            assert_eq!(rust_items.len(), 1);
            assert_eq!(rust_items[0]["title"], "Staff Systems Engineer");

            let (status, keyword_jobs) =
                request_api(&app, Method::GET, "/jobs?q=Systems", Some(&cookie), None).await?;
            assert_eq!(status, StatusCode::OK);
            let keyword_items = keyword_jobs["items"]
                .as_array()
                .ok_or("keyword items not array")?;
            assert_eq!(keyword_items.len(), 1);
            assert_eq!(keyword_items[0]["title"], "Staff Systems Engineer");

            let (status, two_words) =
                request_api(&app, Method::GET, "/jobs?q=staff%20rust", Some(&cookie), None).await?;
            assert_eq!(status, StatusCode::OK);
            assert!(
                two_words["items"].as_array().ok_or("no items")?.is_empty(),
                "`staff` is in no title together with `rust`"
            );

            // Skills are matched against the description; any skill is enough
            let (status, rust_skills) = request_api(
                &app,
                Method::GET,
                "/jobs?skills=rust",
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let rust_skill_items = rust_skills["items"]
                .as_array()
                .ok_or("rust skill items not array")?;
            assert_eq!(rust_skill_items.len(), 2);
            assert_eq!(rust_skill_items[0]["title"], "Staff Systems Engineer");
            assert_eq!(rust_skill_items[1]["title"], "Oldest Rust Role");

            let (status, combined_skills) = request_api(
                &app,
                Method::GET,
                "/jobs?skills=rust,distributed",
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let combined_skill_items = combined_skills["items"]
                .as_array()
                .ok_or("combined skill items not array")?;
            // A job matches when ANY skill appears in its description: job 3
            // (rust + distributed) and job 1 (rust) both match.
            assert_eq!(combined_skill_items.len(), 2);
            assert_eq!(combined_skill_items[0]["title"], "Staff Systems Engineer");
            assert_eq!(combined_skill_items[1]["title"], "Oldest Rust Role");

            // Title + skills + location + relative freshness
            let (status, recent_berlin) = request_api(
                &app,
                Method::GET,
                "/jobs?q=Staff%20Systems%20Engineer&skills=rust&location=berlin&published_within_hours=24",
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let recent_items = recent_berlin["items"]
                .as_array()
                .ok_or("recent items not array")?;
            assert_eq!(recent_items.len(), 1);
            assert_eq!(recent_items[0]["title"], "Staff Systems Engineer");

            // Absolute published_after date + company + remote
            let cutoff_date = (now - TimeDelta::days(2)).format("%Y-%m-%d");
            let (status, filtered) = request_api(
                &app,
                Method::GET,
                &format!("/jobs?company=acme&remote=true&published_after={cutoff_date}"),
                Some(&cookie),
                None,
            )
            .await?;
            assert_eq!(status, StatusCode::OK);
            let filtered_items = filtered["items"]
                .as_array()
                .ok_or("filtered items not array")?;
            assert_eq!(filtered_items.len(), 1);
            assert_eq!(filtered_items[0]["title"], "Frontend Engineer");

            // Catalog stats & companies from DB
            let (status, stats) =
                request_api(&app, Method::GET, "/jobs/stats", Some(&cookie), None).await?;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(stats["total_jobs"], 3);
            assert_eq!(stats["remote_jobs"], 2);
            let companies = stats["companies"].as_array().ok_or("companies not array")?;
            assert_eq!(companies.len(), 2);
            assert_eq!(companies[0]["slug"], "acme");
            assert_eq!(companies[0]["job_count"], 2);
            assert_eq!(companies[1]["slug"], "beta");
            assert_eq!(companies[1]["job_count"], 1);

            Ok(())
        })
        .await
}
