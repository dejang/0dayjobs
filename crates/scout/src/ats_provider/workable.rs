use super::http::{StatusOr, get_json_or_status};
use crate::common::{FetchResult, Job, ProviderName, Result};
use reqwest::Client;
use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Workable {
    base_url: String,
}

impl Workable {
    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        let base_url = &self.base_url;
        let url = format!("{base_url}/api/v1/widget/accounts/{slug}?details=true");
        let data = match get_json_or_status::<WorkableResponse>(client, &url).await? {
            StatusOr::Ok(d) => d,
            StatusOr::NotFound => return Ok(FetchResult::NotFound),
            StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
        };
        let company_name = data.name;
        let jobs = data
            .jobs
            .into_iter()
            .map(|j| {
                let parts: Vec<String> = [j.city, j.state, j.country]
                    .into_iter()
                    .flatten()
                    .filter(|s| !s.trim().is_empty())
                    .collect();
                let location = (!parts.is_empty()).then(|| parts.join(", "));
                Job {
                    provider: ProviderName::Workable,
                    company_slug: slug.to_string(),
                    company_name: company_name.clone(),
                    external_id: j.shortcode,
                    title: j.title,
                    location,
                    is_remote: j.telecommuting,
                    workplace_type: None,
                    department: j.department,
                    published_at: j.published_on.or(j.created_at),
                    updated_at: None,
                    url: j.url,
                    apply_url: j.application_url,
                    description: j.description,
                    detail_url: None,
                }
            })
            .collect();
        Ok(FetchResult::Ok(jobs))
    }
}

#[derive(Debug, Clone)]
pub struct WorkableBuilder {
    base_url: String,
}

impl Default for WorkableBuilder {
    fn default() -> Self {
        Self {
            base_url: "https://apply.workable.com".into(),
        }
    }
}

impl WorkableBuilder {
    pub fn base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into();
        self
    }

    pub fn build(self) -> Workable {
        Workable {
            base_url: self.base_url,
        }
    }
}

#[derive(Deserialize)]
struct WorkableResponse {
    name: Option<String>,
    #[serde(default)]
    jobs: Vec<WorkableJob>,
}
#[derive(Deserialize)]
struct WorkableJob {
    shortcode: String,
    title: String,
    url: String,
    application_url: Option<String>,
    telecommuting: Option<bool>,
    department: Option<String>,
    published_on: Option<String>, // date-only: YYYY-MM-DD
    created_at: Option<String>,
    city: Option<String>,
    state: Option<String>,
    country: Option<String>,
    description: Option<String>,
}
