use std::fmt;

use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use storage::NewJob;

use crate::{error::ScoutError, markdown};

pub type Result<T> = std::result::Result<T, ScoutError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderName {
    Greenhouse,
    Ashby,
    Workable,
    SmartRecruiters,
    Lever,
}

impl ProviderName {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Greenhouse => "greenhouse",
            Self::Ashby => "ashby",
            Self::Workable => "workable",
            Self::SmartRecruiters => "smart_recruiters",
            Self::Lever => "lever",
        }
    }
}

impl fmt::Display for ProviderName {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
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
    pub description: Option<String>, // HTML or plain text; converted to Markdown on persistence
    pub detail_url: Option<String>,  // SmartRecruiters lazy full-description URL
}

impl Job {
    pub fn published_at_utc(&self) -> Option<DateTime<Utc>> {
        parse_timestamp(self.published_at.as_deref()?)
    }

    pub fn updated_at_utc(&self) -> Option<DateTime<Utc>> {
        parse_timestamp(self.updated_at.as_deref()?)
    }

    pub fn age(&self, now: DateTime<Utc>) -> Option<TimeDelta> {
        let published = self.published_at_utc()?;
        Some(now.signed_duration_since(published))
    }

    pub fn into_new_job(self) -> NewJob {
        let published_at = self.published_at_utc();
        let updated_at = self.updated_at_utc();
        let description = self.description.as_deref().and_then(markdown::to_markdown);
        NewJob {
            provider: self.provider.as_str().into(),
            company_slug: self.company_slug,
            company_name: self.company_name,
            external_id: self.external_id,
            title: self.title,
            location: self.location,
            is_remote: self.is_remote,
            workplace_type: self.workplace_type,
            department: self.department,
            published_at,
            updated_at,
            url: self.url,
            apply_url: self.apply_url,
            description,
        }
    }
}

fn parse_timestamp(raw: &str) -> Option<DateTime<Utc>> {
    let trimmed = raw.trim();
    DateTime::parse_from_rfc3339(trimmed)
        .map(|dt| dt.to_utc())
        .ok()
        .or_else(|| {
            NaiveDate::parse_from_str(trimmed, "%Y-%m-%d")
                .ok()
                .and_then(|date| date.and_hms_opt(0, 0, 0))
                .map(|ndt| ndt.and_utc())
        })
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

#[cfg(test)]
mod tests {
    use super::{Job, ProviderName};

    #[test]
    fn into_new_job_converts_html_description_to_markdown() {
        let job = Job {
            provider: ProviderName::Ashby,
            company_slug: "acme".into(),
            company_name: Some("Acme".into()),
            external_id: "123".into(),
            title: "Rust Engineer".into(),
            location: Some("Remote".into()),
            is_remote: Some(true),
            workplace_type: Some("Remote".into()),
            department: Some("Engineering".into()),
            published_at: Some("2026-11-26T10:00:00Z".into()),
            updated_at: None,
            url: "https://jobs.ashbyhq.com/acme/123".into(),
            apply_url: None,
            description: Some("<h2>Role</h2><p>Build <strong>things</strong>.</p>".into()),
            detail_url: None,
        };

        let new_job = job.into_new_job();
        assert_eq!(
            new_job.description.as_deref(),
            Some("## Role\n\nBuild **things**.")
        );
    }
}
