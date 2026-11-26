use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{
    error::Result,
    schema::{user_identities, users},
};

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = users, check_for_backend(Pg))]
pub struct User {
    pub id: Uuid,
    pub fname: String,
    pub lname: Option<String>,
    pub email: String,
    pub date_joined: DateTime<Utc>,
    pub picture: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Insertable)]
#[diesel(table_name = users, check_for_backend(Pg))]
pub struct NewUser {
    pub fname: String,
    pub lname: Option<String>,
    pub email: String,
    pub picture: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, AsChangeset)]
#[diesel(table_name = users, check_for_backend(Pg))]
pub struct UserChanges {
    pub fname: Option<String>,
    pub lname: Option<Option<String>>,
    pub email: Option<String>,
    pub picture: Option<Option<String>>,
}

impl User {
    #[instrument(name = "user.create", skip_all, fields(user_id))]
    pub async fn create(connection: &mut AsyncPgConnection, user: &NewUser) -> Result<Self> {
        let created: Self = diesel::insert_into(users::table)
            .values(user)
            .returning(Self::as_returning())
            .get_result(connection)
            .await?;
        Span::current().record("user_id", display(created.id));
        Ok(created)
    }

    #[instrument(name = "user.find", skip_all, fields(user_id = %id))]
    pub async fn find(connection: &mut AsyncPgConnection, id: Uuid) -> Result<Option<Self>> {
        Ok(users::table
            .find(id)
            .select(Self::as_select())
            .first(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "user.find_by_email", skip_all)]
    pub async fn find_by_email(
        connection: &mut AsyncPgConnection,
        email: &str,
    ) -> Result<Option<Self>> {
        Ok(users::table
            .filter(users::email.eq(email))
            .select(Self::as_select())
            .first(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "user.find_by_identity", skip_all, fields(provider = %provider))]
    pub async fn find_by_identity(
        connection: &mut AsyncPgConnection,
        provider: &str,
        provider_subject: &str,
    ) -> Result<Option<Self>> {
        Ok(user_identities::table
            .inner_join(users::table)
            .filter(user_identities::provider.eq(provider))
            .filter(user_identities::provider_subject.eq(provider_subject))
            .select(Self::as_select())
            .first(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "user.update", skip_all, fields(user_id = %self.id))]
    pub async fn update(
        &self,
        connection: &mut AsyncPgConnection,
        changes: &UserChanges,
    ) -> Result<Option<Self>> {
        // Diesel refuses to build an UPDATE that sets nothing.
        if *changes == UserChanges::default() {
            return Self::find(connection, self.id).await;
        }
        Ok(diesel::update(users::table.find(self.id))
            .set(changes)
            .returning(Self::as_returning())
            .get_result(connection)
            .await
            .optional()?)
    }

    #[instrument(name = "user.delete", skip_all, fields(user_id = %self.id))]
    pub async fn delete(&self, connection: &mut AsyncPgConnection) -> Result<bool> {
        let deleted = diesel::delete(users::table.find(self.id))
            .execute(connection)
            .await?;
        Ok(deleted > 0)
    }
}
