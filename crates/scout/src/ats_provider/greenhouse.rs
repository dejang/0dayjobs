use super::http::{StatusOr, get_json_or_status};
use crate::common::{FetchResult, Job, ProviderName, Result};
use reqwest::Client;
use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Greenhouse {
    base_url: String,
}

impl Greenhouse {
    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        let base_url = &self.base_url;
        let url = format!("{base_url}/v1/boards/{slug}/jobs?content=true");
        let data = match get_json_or_status::<GhResponse>(client, &url).await? {
            StatusOr::Ok(d) => d,
            StatusOr::NotFound => return Ok(FetchResult::NotFound),
            StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
        };
        let jobs = data
            .jobs
            .into_iter()
            .map(|j| {
                let loc = j.location.and_then(|l| l.name);
                let is_remote = loc
                    .as_deref()
                    .filter(|s| s.to_ascii_lowercase().contains("remote"))
                    .map(|_| true);
                let published_at = j.first_published.or_else(|| j.updated_at.clone());
                Job {
                    provider: ProviderName::Greenhouse,
                    company_slug: slug.to_string(),
                    company_name: j.company_name,
                    external_id: j.id.to_string(),
                    title: j.title,
                    location: loc,
                    is_remote,
                    workplace_type: None,
                    department: j.departments.into_iter().next().map(|d| d.name),
                    published_at,
                    updated_at: j.updated_at,
                    url: j.absolute_url,
                    apply_url: None,
                    description: j.content,
                    detail_url: None,
                }
            })
            .collect();
        Ok(FetchResult::Ok(jobs))
    }
}

#[derive(Debug, Clone)]
pub struct GreenhouseBuilder {
    base_url: String,
}

impl Default for GreenhouseBuilder {
    fn default() -> Self {
        Self {
            base_url: "https://boards-api.greenhouse.io".into(),
        }
    }
}

impl GreenhouseBuilder {
    pub fn base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into();
        self
    }

    pub fn build(self) -> Greenhouse {
        Greenhouse {
            base_url: self.base_url,
        }
    }
}

#[derive(Deserialize)]
struct GhResponse {
    #[serde(default)]
    jobs: Vec<GhJob>,
}
#[derive(Deserialize)]
struct GhJob {
    id: u64,
    title: String,
    company_name: Option<String>,
    absolute_url: String,
    first_published: Option<String>,
    updated_at: Option<String>,
    location: Option<GhLocation>,
    #[serde(default)]
    departments: Vec<GhDepartment>,
    content: Option<String>, // note: HTML-entity-escaped HTML (&lt;div&gt;...)
}
#[derive(Deserialize)]
struct GhLocation {
    name: Option<String>,
}
#[derive(Deserialize)]
struct GhDepartment {
    name: String,
}
