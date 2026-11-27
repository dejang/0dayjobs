use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use crate::{
    ats_provider::{
        Provider, ProviderKind, ProviderMode, ashby::AshbyBuilder, greenhouse::GreenhouseBuilder,
        smart_recruiters::SmartRecruitersBuilder, workable::WorkableBuilder,
    },
    common::FetchResult,
    company_slugs::CompanyExtractor,
};

pub mod ats_provider;
mod common;
mod company_slugs;
mod error;
mod markdown;

pub use common::Job;

use chrono::{TimeDelta, Utc};
use common::Result;
use reqwest::Client;
use tracing::{debug, error, info, warn};

pub struct Scout {
    published_cutoff: TimeDelta,
    interval_duration: Duration,
}

impl Default for Scout {
    fn default() -> Self {
        Self {
            published_cutoff: TimeDelta::hours(24),
            interval_duration: Duration::from_secs(1),
        }
    }
}

impl Scout {
    pub fn new(published_cutoff: TimeDelta, interval_duration: Duration) -> Self {
        Self {
            published_cutoff,
            interval_duration,
        }
    }

    pub async fn run_cycle(&self) -> Result<HashMap<Provider, Vec<Job>>> {
        let started = Instant::now();
        let providers = vec![
            Provider {
                kind: ProviderKind::Ashby(AshbyBuilder::default().build()),
                domain: "jobs.ashbyhq.com",
                mode: ProviderMode::Path,
                reserved: &["api", "assets", "robots.txt", "sitemap.xml"],
            },
            Provider {
                kind: ProviderKind::Greenhouse(GreenhouseBuilder::default().build()),
                domain: "job-boards.greenhouse.io",
                mode: ProviderMode::Path,
                reserved: &[
                    "embed",
                    "assets",
                    "api",
                    "jobs",
                    "robots.txt",
                    "sitemap.xml",
                ],
            },
            Provider {
                kind: ProviderKind::Workable(WorkableBuilder::default().build()),
                domain: "apply.workable.com",
                mode: ProviderMode::Path,
                reserved: &[
                    "api",
                    "j",
                    "assets",
                    "terms",
                    "privacy",
                    "robots.txt",
                    "sitemap.xml",
                ],
            },
            Provider {
                kind: ProviderKind::SmartRecruiters(SmartRecruitersBuilder::default().build()),
                domain: "careers.smartrecruiters.com",
                mode: ProviderMode::Path,
                reserved: &["api", "assets", "robots.txt", "sitemap.xml"],
            },
        ];
        info!(
            providers = providers.len(),
            cutoff_secs = self.published_cutoff.num_seconds(),
            fetch_interval_secs = self.interval_duration.as_secs(),
            "starting scout extraction cycle"
        );
        let company_extractor = CompanyExtractor::new(&providers)?;

        let slugs = company_extractor.extract().await?;
        let mut new_jobs: HashMap<Provider, Vec<Job>> = HashMap::new();
        let mut futures = Vec::new();

        for (provider, slugs) in slugs {
            futures.push(self.enqueue_extraction(provider, slugs));
        }

        let results = futures::future::join_all(futures).await;
        let mut total_jobs = 0usize;
        for (provider, jobs) in results {
            total_jobs += jobs.len();
            new_jobs.insert(provider, jobs);
        }

        info!(
            providers = new_jobs.len(),
            total_jobs,
            elapsed_secs = started.elapsed().as_secs(),
            "finished scout extraction cycle"
        );
        Ok(new_jobs)
    }

    fn prune_jobs(&self, jobs: Vec<Job>) -> Vec<Job> {
        let now = Utc::now();
        jobs.into_iter()
            .filter(|j| j.is_within_cutoff(now, self.published_cutoff))
            .collect::<Vec<Job>>()
    }

    async fn enqueue_extraction(
        &self,
        provider: Provider,
        slugs: Vec<String>,
    ) -> (Provider, Vec<Job>) {
        let started = Instant::now();
        let total = slugs.len();
        info!(provider = %provider.kind, slugs = total, "starting provider extraction");

        let mut jobs: Vec<Job> = vec![];
        let mut i = 0;
        let mut not_found = 0usize;
        let mut errors = 0usize;
        let client = match Client::builder()
            .user_agent("0dayjobs-scout/0.1")
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(30))
            .build()
        {
            Ok(c) => c,
            Err(err) => {
                error!(provider = %provider.kind, error = ?err, "cannot create HTTP client");
                return (provider, vec![]);
            }
        };

        let mut retries = 0;
        while i < total {
            let slug = &slugs[i];
            let throttled_reason = match provider.fetch_jobs(slug, &client).await {
                Ok(FetchResult::Ok(fetched)) => {
                    let fetched_count = fetched.len();
                    let kept = self.prune_jobs(fetched);
                    debug!(
                        provider = %provider.kind,
                        slug = %slug,
                        fetched = fetched_count,
                        kept = kept.len(),
                        "fetched company jobs"
                    );
                    jobs.extend(kept);
                    None
                }
                Ok(FetchResult::NotFound) => {
                    not_found += 1;
                    debug!(provider = %provider.kind, slug = %slug, "company board not found");
                    None
                }
                Ok(FetchResult::RateLimited) => Some("http 429".to_string()),
                Err(err) if err.is_throttled_transport() => Some(format!("{err:?}")),
                Err(err) => {
                    errors += 1;
                    error!(
                        provider = %provider.kind,
                        slug = %slug,
                        error = ?err,
                        "failed to extract jobs for company"
                    );
                    None
                }
            };

            if let Some(reason) = throttled_reason {
                if retries == 3 {
                    warn!(
                        provider = %provider.kind,
                        slug = %slug,
                        processed = i,
                        remaining = total - i,
                        reason = %reason,
                        "throttled after max retries; stopping provider"
                    );
                    break;
                }
                retries += 1;
                warn!(
                    provider = %provider.kind,
                    slug = %slug,
                    retry = retries,
                    wait_secs = 60,
                    reason = %reason,
                    "provider throttled request; waiting to retry"
                );
                tokio::time::sleep(Duration::from_secs(60)).await;
                continue;
            }

            retries = 0;
            i += 1;
            if i.is_multiple_of(25) && i < total {
                info!(
                    provider = %provider.kind,
                    processed = i,
                    total,
                    jobs = jobs.len(),
                    not_found,
                    errors,
                    "provider extraction progress"
                );
            }
            tokio::time::sleep(self.interval_duration).await;
        }

        info!(
            provider = %provider.kind,
            processed = i,
            total,
            jobs = jobs.len(),
            not_found,
            errors,
            elapsed_secs = started.elapsed().as_secs(),
            "finished provider extraction"
        );
        (provider, jobs)
    }
}

#[cfg(test)]
mod test {
    use crate::Scout;

    #[tokio::test]
    #[ignore = "hits live Common Crawl and Ashby endpoints"]
    async fn it_works() {
        let jobs = Scout::default().run_cycle().await;
        println!("{jobs:?}");
    }
}
