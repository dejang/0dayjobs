use std::time::Duration;

use super::http::{StatusOr, get_json_or_status};
use crate::common::{FetchResult, Job, ProviderName, Result};
use reqwest::Client;
use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct SmartRecruiters {
    base_url: String,
    jobs_url: String,
    page_size: usize,
    page_delay: Duration,
}

impl SmartRecruiters {
    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        let base_url = &self.base_url;
        let jobs_url = &self.jobs_url;
        let limit = self.page_size;
        let mut offset = 0usize;
        let mut all_jobs = Vec::new();
        loop {
            if offset > 0 && !self.page_delay.is_zero() {
                tokio::time::sleep(self.page_delay).await;
            }
            let url =
                format!("{base_url}/v1/companies/{slug}/postings?limit={limit}&offset={offset}");
            let page = match get_json_or_status::<SrResponse>(client, &url).await? {
                StatusOr::Ok(d) => d,
                StatusOr::NotFound if offset == 0 => return Ok(FetchResult::NotFound),
                StatusOr::NotFound => break,
                StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
            };
            let fetched = page.content.len();
            for j in page.content {
                let (location, is_remote, workplace_type) = match j.location {
                    Some(l) => {
                        let wt = if l.remote == Some(true) {
                            Some("Remote".to_string())
                        } else if l.hybrid == Some(true) {
                            Some("Hybrid".to_string())
                        } else {
                            None
                        };
                        (l.full_location, l.remote, wt)
                    }
                    None => (None, None, None),
                };
                let url = format!("{jobs_url}/{slug}/{}", j.id);
                all_jobs.push(Job {
                    provider: ProviderName::SmartRecruiters,
                    company_slug: slug.to_string(),
                    company_name: j.company.and_then(|c| c.name),
                    external_id: j.id,
                    title: j.name,
                    location,
                    is_remote,
                    workplace_type,
                    department: j.department.and_then(|d| d.label),
                    published_at: j.released_date,
                    updated_at: None,
                    url,
                    apply_url: None,
                    description: None,
                    detail_url: j.ref_url,
                });
            }
            offset += fetched;
            if fetched == 0 || offset >= page.total_found {
                break;
            }
        }
        Ok(FetchResult::Ok(all_jobs))
    }
}

#[derive(Debug, Clone)]
pub struct SmartRecruitersBuilder {
    base_url: String,
    jobs_url: String,
    page_size: usize,
    page_delay: Duration,
}

impl Default for SmartRecruitersBuilder {
    fn default() -> Self {
        Self {
            base_url: "https://api.smartrecruiters.com".into(),
            jobs_url: "https://jobs.smartrecruiters.com".into(),
            page_size: 100,
            page_delay: Duration::from_millis(250),
        }
    }
}

impl SmartRecruitersBuilder {
    pub fn base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into();
        self
    }

    pub fn jobs_url(mut self, jobs_url: impl Into<String>) -> Self {
        self.jobs_url = jobs_url.into();
        self
    }

    pub fn page_size(mut self, page_size: usize) -> Self {
        self.page_size = page_size;
        self
    }

    pub fn page_delay(mut self, page_delay: Duration) -> Self {
        self.page_delay = page_delay;
        self
    }

    pub fn build(self) -> SmartRecruiters {
        SmartRecruiters {
            base_url: self.base_url,
            jobs_url: self.jobs_url,
            page_size: self.page_size,
            page_delay: self.page_delay,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SrResponse {
    #[serde(default)]
    total_found: usize,
    #[serde(default)]
    content: Vec<SrJob>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SrJob {
    id: String,
    name: String,
    released_date: Option<String>,
    company: Option<SrCompany>,
    location: Option<SrLocation>,
    department: Option<SrLabel>,
    #[serde(rename = "ref")]
    ref_url: Option<String>,
}
#[derive(Deserialize)]
struct SrCompany {
    name: Option<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SrLocation {
    full_location: Option<String>,
    remote: Option<bool>,
    hybrid: Option<bool>,
}
#[derive(Deserialize)]
struct SrLabel {
    label: Option<String>,
}
