mod builder;
mod error;
mod extractor_run;
mod identity;
mod job;
mod saved_search;
mod schema;
mod stats;
mod storage;
mod user;

use chrono::{DateTime, NaiveDate, Utc};

pub use builder::StorageBuilder;
pub use error::{Result, StorageError};
pub use extractor_run::ExtractorRun;
pub use identity::{NewUserIdentity, UserIdentity};
pub use job::{Job, JobCursor, JobFilter, JobPage, NewJob};
pub use saved_search::{NewSavedSearch, SavedSearch, SavedSearchChanges};
pub use stats::{CompanySummary, JobCatalogStats};
pub use storage::{Connection, Storage};
pub use user::{NewUser, User, UserChanges};

/// Parses an RFC 3339 timestamp or `YYYY-MM-DD` date string into UTC.
pub fn parse_timestamp(raw: &str) -> Option<DateTime<Utc>> {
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
