use chrono::{DateTime, Utc};
use diesel::{pg::Pg, prelude::*};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use tracing::{Span, field::display, instrument};
use uuid::Uuid;

use crate::{error::Result, schema::saved_searches};

#[derive(Debug, Clone, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = saved_searches, check_for_backend(Pg))]
pub struct SavedSearch {
    pub id: Uuid,
    pub user_id: Uuid,
    pub name: String,
    pub keywords: Option<String>,
    pub location: Option<String>,
    pub published_within_hours: Option<i32>,
    pub published_after: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Insertable)]
#[diesel(table_name = saved_searches, check_for_backend(Pg))]
pub struct NewSavedSearch {
    pub user_id: Uuid,
    pub name: String,
    pub keywords: Option<String>,
    pub location: Option<String>,
    pub published_within_hours: Option<i32>,
    pub published_after: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, AsChangeset)]
#[diesel(table_name = saved_searches, check_for_backend(Pg))]
pub struct SavedSearchChanges {
    pub name: Option<String>,
    pub keywords: Option<Option<String>>,
    pub location: Option<Option<String>>,
    pub published_within_hours: Option<Option<i32>>,
    pub published_after: Option<Option<DateTime<Utc>>>,
    pub updated_at: Option<DateTime<Utc>>,
}

impl SavedSearch {
    #[instrument(name = "saved_search.list_for_user", skip_all, fields(user_id = %user_id))]
    pub async fn list_for_user(
        connection: &mut AsyncPgConnection,
        user_id: Uuid,
    ) -> Result<Vec<Self>> {
        Ok(saved_searches::table
            .filter(saved_searches::user_id.eq(user_id))
            .order(saved_searches::created_at.asc())
            .select(Self::as_select())
            .load(connection)
            .await?)
    }

    #[instrument(name = "saved_search.create", skip_all, fields(search_id, user_id = %entry.user_id))]
    pub async fn create(
        connection: &mut AsyncPgConnection,
        entry: &NewSavedSearch,
    ) -> Result<Self> {
        let created: Self = diesel::insert_into(saved_searches::table)
            .values(entry)
            .returning(Self::as_returning())
            .get_result(connection)
            .await?;
        Span::current().record("search_id", display(created.id));
        Ok(created)
    }

    #[instrument(name = "saved_search.update_for_user", skip_all, fields(search_id = %id, user_id = %user_id))]
    pub async fn update_for_user(
        connection: &mut AsyncPgConnection,
        id: Uuid,
        user_id: Uuid,
        changes: &SavedSearchChanges,
    ) -> Result<Option<Self>> {
        let mut with_timestamp = changes.clone();
        with_timestamp.updated_at = Some(Utc::now());
        Ok(diesel::update(
            saved_searches::table
                .filter(saved_searches::id.eq(id))
                .filter(saved_searches::user_id.eq(user_id)),
        )
        .set(&with_timestamp)
        .returning(Self::as_returning())
        .get_result(connection)
        .await
        .optional()?)
    }

    #[instrument(name = "saved_search.delete_for_user", skip_all, fields(search_id = %id, user_id = %user_id))]
    pub async fn delete_for_user(
        connection: &mut AsyncPgConnection,
        id: Uuid,
        user_id: Uuid,
    ) -> Result<Option<Self>> {
        Ok(diesel::delete(
            saved_searches::table
                .filter(saved_searches::id.eq(id))
                .filter(saved_searches::user_id.eq(user_id)),
        )
        .returning(Self::as_returning())
        .get_result(connection)
        .await
        .optional()?)
    }
}
