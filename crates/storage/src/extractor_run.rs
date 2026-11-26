use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{error::Result, schema::extractor_runs};

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = extractor_runs, check_for_backend(Pg))]
pub struct ExtractorRun {
    pub id: Uuid,
    pub ran_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Insertable)]
#[diesel(table_name = extractor_runs, check_for_backend(Pg))]
struct NewExtractorRun {
    ran_at: DateTime<Utc>,
}

impl ExtractorRun {
    #[instrument(name = "extractor_run.latest", skip_all)]
    pub async fn latest(connection: &mut AsyncPgConnection) -> Result<Option<Self>> {
        Ok(extractor_runs::table
            .order(extractor_runs::ran_at.desc())
            .select(Self::as_select())
            .first(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "extractor_run.record", skip_all, fields(run_id, ran_at = %ran_at))]
    pub async fn record(connection: &mut AsyncPgConnection, ran_at: DateTime<Utc>) -> Result<Self> {
        let created: Self = diesel::insert_into(extractor_runs::table)
            .values(&NewExtractorRun { ran_at })
            .returning(Self::as_returning())
            .get_result(connection)
            .await?;
        Span::current().record("run_id", display(created.id));
        Ok(created)
    }
}
