pub mod ashby;
pub mod greenhouse;
mod http;
pub mod lever;
pub mod smart_recruiters;
pub mod workable;

use crate::common::{FetchResult, ProviderName, Result};
use ashby::Ashby;
use greenhouse::Greenhouse;
use lever::Lever;
use reqwest::{Client, Url};
use smart_recruiters::SmartRecruiters;
use workable::Workable;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderMode {
    /// Company slug is the first path segment: `jobs.ashbyhq.com/{slug}/...`
    Path,
    /// Company slug is the subdomain: `{slug}.recruitee.com/...`
    Subdomain,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum ProviderKind {
    Greenhouse(Greenhouse),
    Ashby(Ashby),
    Workable(Workable),
    SmartRecruiters(SmartRecruiters),
    Lever(Lever),
}

impl std::fmt::Display for ProviderKind {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self.name().fmt(f)
    }
}

impl ProviderKind {
    pub fn name(&self) -> ProviderName {
        match self {
            Self::Greenhouse(_) => ProviderName::Greenhouse,
            Self::Ashby(_) => ProviderName::Ashby,
            Self::Workable(_) => ProviderName::Workable,
            Self::SmartRecruiters(_) => ProviderName::SmartRecruiters,
            Self::Lever(_) => ProviderName::Lever,
        }
    }

    pub async fn fetch_jobs(&self, client: &Client, slug: &str) -> Result<FetchResult> {
        match self {
            Self::Greenhouse(greenhouse) => greenhouse.fetch_jobs(client, slug).await,
            Self::Ashby(ashby) => ashby.fetch_jobs(client, slug).await,
            Self::Workable(workable) => workable.fetch_jobs(client, slug).await,
            Self::SmartRecruiters(smart_recruiters) => {
                smart_recruiters.fetch_jobs(client, slug).await
            }
            Self::Lever(lever) => lever.fetch_jobs(client, slug).await,
        }
    }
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
        let parsed = Url::parse(url).ok()?;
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

    pub async fn fetch_jobs(&self, slug: &str, client: &Client) -> Result<FetchResult> {
        self.kind.fetch_jobs(client, slug).await
    }
}
