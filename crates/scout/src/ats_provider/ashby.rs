use super::http::{StatusOr, get_json_or_status};
use crate::common::{FetchResult, Job, ProviderName, Result};
use reqwest::Client;
use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Ashby {
    base_url: String,
}

impl Ashby {
    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        let base_url = &self.base_url;
        let url = format!("{base_url}/posting-api/job-board/{slug}?includeCompensation=true");
        let data = match get_json_or_status::<AshbyResponse>(client, &url).await? {
            StatusOr::Ok(d) => d,
            StatusOr::NotFound => return Ok(FetchResult::NotFound),
            StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
        };
        let jobs = data
            .jobs
            .into_iter()
            .filter(|j| j.is_listed.unwrap_or(true))
            .map(|j| Job {
                provider: ProviderName::Ashby,
                company_slug: slug.to_string(),
                company_name: None,
                external_id: j.id,
                title: j.title,
                location: j.location,
                is_remote: j.is_remote,
                workplace_type: j.workplace_type,
                department: j.department,
                published_at: j.published_at,
                updated_at: None,
                url: j.job_url,
                apply_url: j.apply_url,
                description: j.description_plain.or(j.description_html),
                detail_url: None,
            })
            .collect();
        Ok(FetchResult::Ok(jobs))
    }
}

#[derive(Debug, Clone)]
pub struct AshbyBuilder {
    base_url: String,
}

impl Default for AshbyBuilder {
    fn default() -> Self {
        Self {
            base_url: "https://api.ashbyhq.com".into(),
        }
    }
}

impl AshbyBuilder {
    pub fn base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into();
        self
    }

    pub fn build(self) -> Ashby {
        Ashby {
            base_url: self.base_url,
        }
    }
}

#[derive(Deserialize)]
struct AshbyResponse {
    #[serde(default)]
    jobs: Vec<AshbyJob>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AshbyJob {
    id: String,
    title: String,
    location: Option<String>,
    is_remote: Option<bool>,
    workplace_type: Option<String>,
    department: Option<String>,
    published_at: Option<String>,
    is_listed: Option<bool>,
    job_url: String,
    apply_url: Option<String>,
    description_plain: Option<String>,
    description_html: Option<String>,
}
