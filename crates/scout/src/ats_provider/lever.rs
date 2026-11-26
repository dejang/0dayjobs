use super::http::{StatusOr, get_json_or_status};
use crate::common::{FetchResult, Job, ProviderName, Result};
use reqwest::Client;
use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Lever {
    base_urls: Vec<String>,
}

impl Lever {
    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        let mut found = None;
        for base_url in &self.base_urls {
            let url = format!("{base_url}/v0/postings/{slug}?mode=json");
            match get_json_or_status::<Vec<LeverJob>>(client, &url).await? {
                StatusOr::Ok(postings) => {
                    found = Some(postings);
                    break;
                }
                StatusOr::NotFound => {}
                StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
            }
        }
        let Some(raw) = found else {
            return Ok(FetchResult::NotFound);
        };
        let jobs = raw
            .into_iter()
            .map(|j| {
                let mut desc_parts = Vec::new();
                if let Some(d) = j.description.or(j.description_plain) {
                    desc_parts.push(d);
                }
                for list in j.lists {
                    desc_parts.push(format!("<h3>{}</h3><ul>{}</ul>", list.text, list.content));
                }
                if let Some(a) = j.additional.or(j.additional_plain) {
                    desc_parts.push(a);
                }
                let description = (!desc_parts.is_empty()).then(|| desc_parts.join("\n\n"));
                let is_remote = j
                    .workplace_type
                    .as_deref()
                    .map(|w| w.eq_ignore_ascii_case("remote"));
                let (location, department) = match j.categories {
                    Some(c) => (c.location, c.team),
                    None => (None, None),
                };
                Job {
                    provider: ProviderName::Lever,
                    company_slug: slug.to_string(),
                    company_name: None,
                    external_id: j.id,
                    title: j.text,
                    location,
                    is_remote,
                    workplace_type: j.workplace_type,
                    department,
                    published_at: j.created_at.map(unix_ms_to_iso),
                    updated_at: None,
                    url: j.hosted_url,
                    apply_url: j.apply_url,
                    description,
                    detail_url: None,
                }
            })
            .collect();
        Ok(FetchResult::Ok(jobs))
    }
}

#[derive(Debug, Clone)]
pub struct LeverBuilder {
    base_urls: Vec<String>,
}

impl Default for LeverBuilder {
    fn default() -> Self {
        Self {
            base_urls: vec![
                "https://api.lever.co".into(),
                "https://api.eu.lever.co".into(),
            ],
        }
    }
}

impl LeverBuilder {
    pub fn base_urls(mut self, base_urls: Vec<String>) -> Self {
        self.base_urls = base_urls;
        self
    }

    pub fn build(self) -> Lever {
        Lever {
            base_urls: self.base_urls,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LeverJob {
    id: String,
    text: String,
    created_at: Option<i64>, // Unix milliseconds
    hosted_url: String,
    apply_url: Option<String>,
    workplace_type: Option<String>,
    categories: Option<LeverCategories>,
    description: Option<String>,
    description_plain: Option<String>,
    #[serde(default)]
    lists: Vec<LeverList>,
    additional: Option<String>,
    additional_plain: Option<String>,
}
#[derive(Deserialize)]
struct LeverCategories {
    location: Option<String>,
    team: Option<String>,
}
#[derive(Deserialize)]
struct LeverList {
    text: String,
    content: String,
}

fn unix_ms_to_iso(ms: i64) -> String {
    let secs = ms.div_euclid(1000);
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (h, m, s) = (rem / 3600, (rem % 3600) / 60, rem % 60);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let mo = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if mo <= 2 { y + 1 } else { y };
    format!("{y:04}-{mo:02}-{d:02}T{h:02}:{m:02}:{s:02}Z")
}
