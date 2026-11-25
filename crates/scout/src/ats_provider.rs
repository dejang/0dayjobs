use crate::common::Result;
use reqwest::{Client, StatusCode, Url};
use serde::Deserialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderMode {
    /// Company slug is the first path segment: `jobs.ashbyhq.com/{slug}/...`
    Path,
    /// Company slug is the subdomain: `{slug}.recruitee.com/...`
    Subdomain,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderKind {
    Greenhouse,
    Ashby,
    Workable,
    SmartRecruiters,
    Lever,
}

#[derive(Debug, Clone)]
pub struct Job {
    pub provider: ProviderKind,
    pub company_slug: String,
    pub company_name: Option<String>,
    pub external_id: String,
    pub title: String,
    pub location: Option<String>,
    pub is_remote: Option<bool>,
    pub workplace_type: Option<String>,
    pub department: Option<String>,
    pub published_at: Option<String>, // ISO-8601 (or YYYY-MM-DD for Workable)
    pub updated_at: Option<String>,
    pub url: String,
    pub apply_url: Option<String>,
    pub description: Option<String>, // plain text where available, HTML otherwise
    pub detail_url: Option<String>,  // SmartRecruiters lazy full-description URL
}

#[derive(Debug)]
pub enum FetchResult {
    /// 200 OK (may be empty if the board has 0 open roles)
    Ok(Vec<Job>),
    /// 404 / 410 — slug is dead or company left this ATS
    NotFound,
    /// 429 — back off and retry later
    RateLimited,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Provider {
    pub kind: ProviderKind,
    pub domain: &'static str,
    pub mode: ProviderMode,
    pub reserved: &'static [&'static str],
}

impl Provider {
    pub fn extract_slug(&self, url: &str) -> Option<String> {
        let parsed = Url::parse(&url).ok()?;
        let is_reserved = |s: &str| self.reserved.iter().any(|r| r.eq_ignore_ascii_case(s));
        match self.mode {
            ProviderMode::Subdomain => {
                let host = parsed.host_str()?.to_ascii_lowercase();
                let suffix = format!(".{}", self.domain.to_ascii_lowercase());
                let sub = host.strip_suffix(&suffix)?;
                if sub.is_empty() || sub.contains('.') || is_reserved(sub) {
                    return None;
                }
                Some(sub.to_string())
            }
            ProviderMode::Path => {
                let first = parsed.path_segments()?.find(|s| !s.is_empty())?;
                // Handle legacy Greenhouse iframe embeds: boards.greenhouse.io/embed/job_board?for=stripe
                if first.eq_ignore_ascii_case("embed") && self.domain.contains("greenhouse.io") {
                    let token = parsed
                        .query_pairs()
                        .find(|(k, _)| k == "for")
                        .map(|(_, v)| v.trim().to_string())?;
                    if token.is_empty() || is_reserved(&token) {
                        return None;
                    }
                    return Some(token);
                }
                if first.contains('.') || is_reserved(first) {
                    return None;
                }
                Some(first.to_string())
            }
        }
    }

    pub async fn fetch_jobs(&self, slug: &str) -> Result<FetchResult> {
        let client = Client::builder().build().unwrap();

        match self.kind {
            ProviderKind::Greenhouse => fetch_greenhouse(&client, slug).await,
            ProviderKind::Ashby => fetch_ashby(&client, slug).await,
            ProviderKind::Workable => fetch_workable(&client, slug).await,
            ProviderKind::SmartRecruiters => fetch_smartrecruiters(&client, slug).await,
            ProviderKind::Lever => fetch_lever(&client, slug).await,
        }
    }
}

async fn get_json_or_status<T: for<'de> Deserialize<'de>>(
    client: &Client,
    url: &str,
) -> Result<StatusOr<T>> {
    let resp = client.get(url).send().await?;
    match resp.status() {
        StatusCode::NOT_FOUND | StatusCode::GONE => Ok(StatusOr::NotFound),
        StatusCode::TOO_MANY_REQUESTS => Ok(StatusOr::RateLimited),
        _ => Ok(StatusOr::Ok(resp.error_for_status()?.json::<T>().await?)),
    }
}
enum StatusOr<T> {
    Ok(T),
    NotFound,
    RateLimited,
}

// ---------------------------------------------------------------------------
// Greenhouse
// ---------------------------------------------------------------------------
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
async fn fetch_greenhouse(client: &Client, slug: &str) -> Result<FetchResult> {
    let url = format!("https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true");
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
                provider: ProviderKind::Greenhouse,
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

// ---------------------------------------------------------------------------
// Ashby
// ---------------------------------------------------------------------------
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

async fn fetch_ashby(client: &Client, slug: &str) -> Result<FetchResult> {
    let url =
        format!("https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true");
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
            provider: ProviderKind::Ashby,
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
// ---------------------------------------------------------------------------
// Workable
// ---------------------------------------------------------------------------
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
async fn fetch_workable(client: &Client, slug: &str) -> Result<FetchResult> {
    let url = format!("https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true");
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
                provider: ProviderKind::Workable,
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
// ---------------------------------------------------------------------------
// SmartRecruiters (paginated; list omits descriptions -> use `detail_url` lazily)
// ---------------------------------------------------------------------------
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
async fn fetch_smartrecruiters(client: &Client, slug: &str) -> Result<FetchResult> {
    let limit = 100usize;
    let mut offset = 0usize;
    let mut all_jobs = Vec::new();
    loop {
        let url = format!(
            "https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit={limit}&offset={offset}"
        );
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
            let url = format!("https://jobs.smartrecruiters.com/{slug}/{}", j.id);
            all_jobs.push(Job {
                provider: ProviderKind::SmartRecruiters,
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
// ---------------------------------------------------------------------------
// Lever (top-level array; tries US endpoint then EU fallback on 404)
// ---------------------------------------------------------------------------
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
    description_plain: Option<String>,
    #[serde(default)]
    lists: Vec<LeverList>,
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
async fn fetch_lever(client: &Client, slug: &str) -> Result<FetchResult> {
    let us_url = format!("https://api.lever.co/v0/postings/{slug}?mode=json");
    let raw = match get_json_or_status::<Vec<LeverJob>>(client, &us_url).await? {
        StatusOr::Ok(v) => v,
        StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
        StatusOr::NotFound => {
            let eu_url = format!("https://api.eu.lever.co/v0/postings/{slug}?mode=json");
            match get_json_or_status::<Vec<LeverJob>>(client, &eu_url).await? {
                StatusOr::Ok(v) => v,
                StatusOr::NotFound => return Ok(FetchResult::NotFound),
                StatusOr::RateLimited => return Ok(FetchResult::RateLimited),
            }
        }
    };
    let jobs = raw
        .into_iter()
        .map(|j| {
            let mut desc_parts = Vec::new();
            if let Some(d) = j.description_plain {
                desc_parts.push(d);
            }
            for list in j.lists {
                desc_parts.push(format!("{}\n{}", list.text, list.content));
            }
            if let Some(a) = j.additional_plain {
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
                provider: ProviderKind::Lever,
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
