use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{error::Result, schema::user_identities};

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = user_identities, check_for_backend(Pg))]
pub struct UserIdentity {
    pub id: Uuid,
    pub user_id: Uuid,
    pub provider: String,
    pub provider_subject: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Insertable)]
#[diesel(table_name = user_identities, check_for_backend(Pg))]
pub struct NewUserIdentity {
    pub user_id: Uuid,
    pub provider: String,
    pub provider_subject: String,
}

impl UserIdentity {
    #[instrument(
        name = "user_identity.create",
        skip_all,
        fields(user_id = %identity.user_id, provider = %identity.provider, identity_id)
    )]
    pub async fn create(
        connection: &mut AsyncPgConnection,
        identity: &NewUserIdentity,
    ) -> Result<Self> {
        let created: Self = diesel::insert_into(user_identities::table)
            .values(identity)
            .returning(Self::as_returning())
            .get_result(connection)
            .await?;
        Span::current().record("identity_id", display(created.id));
        Ok(created)
    }

    #[instrument(name = "user_identity.find", skip_all, fields(provider = %provider))]
    pub async fn find_by_provider_subject(
        connection: &mut AsyncPgConnection,
        provider: &str,
        provider_subject: &str,
    ) -> Result<Option<Self>> {
        Ok(user_identities::table
            .filter(user_identities::provider.eq(provider))
            .filter(user_identities::provider_subject.eq(provider_subject))
            .select(Self::as_select())
            .first(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "user_identity.list_for_user", skip_all, fields(user_id = %user_id))]
    pub async fn list_for_user(
        connection: &mut AsyncPgConnection,
        user_id: Uuid,
    ) -> Result<Vec<Self>> {
        Ok(user_identities::table
            .filter(user_identities::user_id.eq(user_id))
            .order(user_identities::created_at.asc())
            .select(Self::as_select())
            .load(connection)
            .await?)
    }

    #[instrument(name = "user_identity.delete", skip_all, fields(identity_id = %self.id, user_id = %self.user_id))]
    pub async fn delete(&self, connection: &mut AsyncPgConnection) -> Result<bool> {
        let deleted = diesel::delete(user_identities::table.find(self.id))
            .execute(connection)
            .await?;
        Ok(deleted > 0)
    }
}
