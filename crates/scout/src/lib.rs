use std::{collections::HashMap, time::Duration};

use crate::{
    ats_provider::{Provider, ProviderKind, ProviderMode, ashby::AshbyBuilder},
    common::{FetchResult, Job},
    company_slugs::CompanyExtractor,
};

pub mod ats_provider;
mod common;
mod company_slugs;
mod error;

use chrono::{TimeDelta, Utc};
use common::Result;
use reqwest::Client;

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
    pub fn new(cutoff_hours: i64, fetch_interval: u64) -> Self {
        Self {
            published_cutoff: TimeDelta::hours(cutoff_hours),
            interval_duration: Duration::from_secs(fetch_interval),
        }
    }

    pub async fn run_cycle(&self) -> Result<HashMap<Provider, Vec<Job>>> {
        let providers = vec![Provider {
            kind: ProviderKind::Ashby(AshbyBuilder::default().build()),
            domain: "jobs.ashbyhq.com",
            mode: ProviderMode::Path,
            reserved: &["api", "assets", "robots.txt", "sitemap.xml"],
        }];
        let company_extractor = CompanyExtractor::new(&providers)?;

        let slugs = company_extractor.extract().await?;
        let mut new_jobs: HashMap<Provider, Vec<Job>> = HashMap::new();
        let mut futures = Vec::new();

        for (provider, slugs) in slugs {
            futures.push(self.enqueue_extraction(provider, slugs));
        }

        let results = futures::future::join_all(futures).await;
        for (provider, jobs) in results {
            new_jobs.insert(provider, jobs);
        }

        Ok(new_jobs)
    }

    fn prune_jobs(&self, jobs: Vec<Job>) -> Vec<Job> {
        let now = Utc::now();
        jobs.into_iter()
            .filter(|j| j.age(now).is_some_and(|age| age < self.published_cutoff))
            .collect::<Vec<Job>>()
    }

    async fn enqueue_extraction(
        &self,
        provider: Provider,
        slugs: Vec<String>,
    ) -> (Provider, Vec<Job>) {
        let mut jobs: Vec<Job> = vec![];
        let mut i = 0;
        let client = match Client::builder().timeout(Duration::from_secs(15)).build() {
            Ok(c) => c,
            Err(err) => {
                log::error!("Cannot create request client: {err:?}");
                return (provider, vec![]);
            }
        };

        let mut retries = 0;
        while i < slugs.len() {
            let slug = &slugs[i];
            match provider.fetch_jobs(slug, &client).await {
                Ok(FetchResult::Ok(fetched)) => {
                    let prunned = self.prune_jobs(fetched);
                    println!("Extracted {slug}: {}", prunned.len());
                    jobs.extend(prunned);
                }
                Ok(FetchResult::NotFound) => {}
                Ok(FetchResult::RateLimited) => {
                    log::error!("Provider {} rate limited us.", provider.kind);
                    if retries == 3 {
                        break;
                    }
                    tokio::time::sleep(Duration::from_secs(60)).await;
                    retries += 1;
                    continue;
                }
                Err(err) => {
                    log::error!(
                        "Failed to extract jobs for {} ({slug}): {err:?}",
                        provider.kind
                    );
                }
            }
            retries = 0;
            i += 1;
            tokio::time::sleep(self.interval_duration).await;
        }

        (provider, jobs)
    }
}

#[cfg(test)]
mod test {
    use crate::Scout;

    #[tokio::test]
    async fn it_works() {
        let jobs = Scout::default().run_cycle().await;
        println!("{jobs:?}");
    }
}
