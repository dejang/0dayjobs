use std::{
    collections::HashMap,
    env,
    error::Error,
    fs, io,
    time::{Duration, Instant},
};

use chrono::{TimeDelta, Utc};
use scout::{Job, Scout};
use storage::{ExtractorRun, Job as StoredJob, JobCatalogStats, NewJob, StorageBuilder};
use tracing::info;
use tracing_subscriber::{EnvFilter, filter::LevelFilter};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let filter = EnvFilter::builder()
        .with_default_directive(LevelFilter::INFO.into())
        .from_env()?;
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_writer(io::stderr)
        .with_ansi(false)
        .init();

    let started = Instant::now();

    // Load root `.env` as fallback so cron and `cargo run -p scout` work without `source .env`.
    let mut dotenv: HashMap<String, String> = HashMap::new();
    if let Ok(contents) = fs::read_to_string(".env") {
        for raw_line in contents.lines() {
            let line = raw_line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some((key, value)) = line.split_once('=') {
                let key = key.trim();
                let mut expanded = value.trim().trim_matches('"').to_string();
                for (known_key, known_val) in &dotenv {
                    expanded = expanded.replace(&format!("${{{known_key}}}"), known_val);
                }
                dotenv.insert(key.to_string(), expanded);
            }
        }
    }

    let variable = |name: &str| {
        env::var(name)
            .ok()
            .filter(|v| !v.is_empty())
            .or_else(|| dotenv.get(name).cloned().filter(|v| !v.is_empty()))
    };

    let run_interval_secs: i64 = match variable("SCOUT_RUN_INTERVAL_SECS") {
        Some(raw) => raw.parse()?,
        None => 24 * 60 * 60,
    };
    let fetch_interval_secs: u64 = match variable("SCOUT_FETCH_INTERVAL_SECS") {
        Some(raw) => raw.parse()?,
        None => 1,
    };
    let initial_cutoff_hours: i64 = match variable("SCOUT_INITIAL_CUTOFF_HOURS") {
        Some(raw) => raw.parse()?,
        None => 24,
    };

    // Disable statement_timeout for bulk job upserts and catalog stats refresh on small DB tiers.
    let storage = StorageBuilder::from_variables(variable)?
        .query_timeout(None)
        .build()?;
    let last_run = {
        let mut conn = storage.connection().await?;
        ExtractorRun::latest(&mut conn).await?.map(|run| run.ran_at)
    };

    let now = Utc::now();
    let run_interval = TimeDelta::seconds(run_interval_secs);
    let cutoff = match last_run {
        None => {
            info!(
                initial_cutoff_hours,
                fetch_interval_secs, "no previous scout run found; starting initial extraction"
            );
            TimeDelta::hours(initial_cutoff_hours)
        }
        Some(last) => {
            let elapsed = now.signed_duration_since(last);
            if elapsed < run_interval {
                info!(
                    last_run = %last,
                    elapsed_secs = elapsed.num_seconds(),
                    run_interval_secs,
                    "scout skipped; last run is within interval"
                );
                return Ok(());
            }
            info!(
                last_run = %last,
                cutoff_secs = elapsed.num_seconds(),
                fetch_interval_secs,
                "scout run is due; starting extraction"
            );
            elapsed
        }
    };

    let scout = Scout::new(cutoff, Duration::from_secs(fetch_interval_secs));
    let extracted = scout.run_cycle().await?;
    let new_jobs: Vec<NewJob> = extracted
        .into_values()
        .flatten()
        .map(Job::into_new_job)
        .collect();

    info!(
        jobs = new_jobs.len(),
        "persisting extracted jobs and refreshing catalog stats"
    );
    let (saved, stats) = storage
        .transaction(move |conn| {
            Box::pin(async move {
                let rows = StoredJob::upsert_many(conn, &new_jobs).await?;
                ExtractorRun::record(conn, now).await?;
                let stats = JobCatalogStats::refresh(conn).await?;
                Ok((rows.len(), stats))
            })
        })
        .await?;

    info!(
        saved,
        total_jobs = stats.total_jobs,
        remote_jobs = stats.remote_jobs,
        companies = stats.companies.len(),
        elapsed_secs = started.elapsed().as_secs(),
        ran_at = %now,
        "scout extraction complete"
    );
    Ok(())
}
