use crate::{
    ats_provider::{Provider, ProviderKind, ProviderMode, ashby::AshbyBuilder},
    common::FetchResult,
    company_slugs::CompanyExtractor,
};

pub mod ats_provider;
mod common;
mod company_slugs;
mod error;

use common::Result;

#[derive(Default)]
pub struct Scout;

impl Scout {
    pub fn new() -> Self {
        Self
    }

    pub async fn run_cycle(&self) -> Result<()> {
        self.extract_companies().await
    }

    async fn extract_companies(&self) -> Result<()> {
        let company_extractor = CompanyExtractor::new(&[Provider {
            kind: ProviderKind::Ashby(AshbyBuilder::default().build()),
            domain: "jobs.ashbyhq.com",
            mode: ProviderMode::Path,
            reserved: &["api", "assets", "robots.txt", "sitemap.xml"],
        }])?;

        let slugs = company_extractor.extract().await?;
        for (provider, slugs) in slugs {
            let Some(first) = slugs.first() else {
                continue;
            };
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
    use crate::{Scout, common::Result};

    #[tokio::test]
    async fn it_works() -> Result<()> {
        Scout::new().run_cycle().await
    }
}
