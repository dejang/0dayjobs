use chrono::{DateTime, NaiveDate, TimeDelta, Utc};

use crate::error::ScoutError;

pub type Result<T> = std::result::Result<T, ScoutError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderName {
    Greenhouse,
    Ashby,
    Workable,
    SmartRecruiters,
    Lever,
}

#[derive(Debug, Clone)]
pub struct Job {
    pub provider: ProviderName,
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

impl Job {
    pub fn published_at_utc(&self) -> Option<DateTime<Utc>> {
        let raw = self.published_at.as_deref()?.trim();
        DateTime::parse_from_rfc3339(raw)
            .map(|dt| dt.to_utc())
            .ok()
            .or_else(|| {
                NaiveDate::parse_from_str(raw, "%Y-%m-%d")
                    .ok()
                    .and_then(|date| date.and_hms_opt(0, 0, 0))
                    .map(|ndt| ndt.and_utc())
            })
    }

    pub fn age(&self, now: DateTime<Utc>) -> Option<TimeDelta> {
        let published = self.published_at_utc()?;
        Some(now.signed_duration_since(published))
    }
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
