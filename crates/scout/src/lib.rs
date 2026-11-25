use crate::{
    ats_provider::{FetchResult, Provider, ProviderKind, ProviderMode},
    company_slugs::CompanyExtractor,
};

mod ats_provider;
mod common;
mod company_slugs;
mod error;

use common::Result;

pub struct Scout;

impl Scout {
    pub fn new() -> Self {
        Self
    }

    pub fn run_cycle(&self) -> Result<()> {
        Ok(())
    }

    async fn extract_companies(&self) -> Result<()> {
        let company_extractor = CompanyExtractor::new(&[Provider {
            kind: ProviderKind::Ashby,
            domain: "jobs.ashbyhq.com",
            mode: ProviderMode::Path,
            reserved: &["api", "assets", "robots.txt", "sitemap.xml"],
        }]);

        let slugs = company_extractor.extract().await?;
        for (provider, slugs) in slugs {
            let first = slugs.first().unwrap();
            match provider.fetch_jobs(first).await? {
                FetchResult::Ok(jobs) => {
                    println!("{jobs:?}");
                }
                FetchResult::NotFound => println!("Not found"),
                FetchResult::RateLimited => println!("Rate limited"),
            }
        }

        Ok(())
    }
}

#[cfg(test)]
mod test {
    use crate::Scout;

    #[tokio::test]
    async fn it_works() {
        Scout::new().extract_companies().await;
    }
}
