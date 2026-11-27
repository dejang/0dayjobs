use std::fmt;

use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use storage::{NewJob, parse_timestamp};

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

    /// Checks whether the job could have been published within `cutoff` of `now`.
    /// Date-only timestamps (`YYYY-MM-DD`, e.g. Workable) have 24h of precision uncertainty
    /// because they parse to `00:00:00Z`, so their window is padded by one day.
    pub fn is_within_cutoff(&self, now: DateTime<Utc>, cutoff: TimeDelta) -> bool {
        let Some(raw) = self.published_at.as_deref() else {
            return false;
        };
        let Some(published) = parse_timestamp(raw) else {
            return false;
        };
        let effective_cutoff = if NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d").is_ok() {
            cutoff + TimeDelta::days(1)
        } else {
            cutoff
        };
        now.signed_duration_since(published) < effective_cutoff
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
    use chrono::{DateTime, TimeDelta};

    use super::{Job, ProviderName};

    fn sample_job(provider: ProviderName, published_at: Option<&str>) -> Job {
        Job {
            provider,
            company_slug: "acme".into(),
            company_name: Some("Acme".into()),
            external_id: "123".into(),
            title: "Rust Engineer".into(),
            location: Some("Remote".into()),
            is_remote: Some(true),
            workplace_type: Some("Remote".into()),
            department: Some("Engineering".into()),
            published_at: published_at.map(str::to_string),
            updated_at: None,
            url: "https://jobs.ashbyhq.com/acme/123".into(),
            apply_url: None,
            description: Some("<h2>Role</h2><p>Build <strong>things</strong>.</p>".into()),
            detail_url: None,
        }
    }

    #[test]
    fn into_new_job_converts_html_description_to_markdown() {
        let job = sample_job(ProviderName::Ashby, Some("2026-11-26T10:00:00Z"));
        let new_job = job.into_new_job();
        assert_eq!(
            new_job.description.as_deref(),
            Some("## Role\n\nBuild **things**.")
        );
    }

    #[test]
    fn date_only_published_at_is_kept_when_day_overlaps_cutoff() {
        let now = DateTime::parse_from_rfc3339("2026-11-26T20:30:00Z")
            .expect("valid timestamp")
            .to_utc();
        let cutoff = TimeDelta::hours(6);

        assert!(
            sample_job(ProviderName::Workable, Some("2026-11-26")).is_within_cutoff(now, cutoff)
        );
        assert!(
            !sample_job(ProviderName::Workable, Some("2026-11-25")).is_within_cutoff(now, cutoff)
        );
        assert!(
            sample_job(ProviderName::Ashby, Some("2026-11-26T16:00:00Z"))
                .is_within_cutoff(now, cutoff)
        );
        assert!(
            !sample_job(ProviderName::Ashby, Some("2026-11-26T10:00:00Z"))
                .is_within_cutoff(now, cutoff)
        );
    }
}
