use storage::{NewUser, NewUserIdentity, Storage, StorageError, User, UserChanges, UserIdentity};
use tracing::warn;
use uuid::Uuid;

use super::linkedin::LinkedInProfile;

#[derive(Clone)]
pub struct AccountService {
    storage: Storage,
}

impl AccountService {
    pub fn new(storage: Storage) -> Self {
        Self { storage }
    }

    pub async fn find_user(&self, user_id: Uuid) -> Result<Option<User>, StorageError> {
        let mut connection = self.storage.connection().await?;
        User::find(&mut connection, user_id).await
    }

    pub async fn sign_in_with_linkedin(
        &self,
        profile: &LinkedInProfile,
    ) -> Result<User, StorageError> {
        let profile = profile.clone();
        self.storage
            .transaction(move |conn| {
                Box::pin(async move {
                    if let Some(existing) =
                        User::find_by_identity(conn, "linkedin", &profile.subject).await?
                    {
                        let mut sync_email = existing.email != profile.email;
                        if sync_email
                            && let Some(owner) = User::find_by_email(conn, &profile.email).await?
                            && owner.id != existing.id
                        {
                            warn!(
                                user_id = %existing.id,
                                "skipping email sync because another account owns the new address"
                            );
                            sync_email = false;
                        }
                        let changes = UserChanges {
                            fname: (existing.fname != profile.fname).then(|| profile.fname.clone()),
                            lname: (existing.lname != profile.lname).then(|| profile.lname.clone()),
                            email: sync_email.then(|| profile.email.clone()),
                            picture: (existing.picture != profile.picture)
                                .then(|| profile.picture.clone()),
                        };
                        return Ok(existing.update(conn, &changes).await?.unwrap_or(existing));
                    }

                    if let Some(existing) = User::find_by_email(conn, &profile.email).await? {
                        let changes = UserChanges {
                            fname: (existing.fname != profile.fname).then(|| profile.fname.clone()),
                            lname: (existing.lname != profile.lname).then(|| profile.lname.clone()),
                            email: None,
                            picture: (existing.picture != profile.picture)
                                .then(|| profile.picture.clone()),
                        };
                        let updated = existing.update(conn, &changes).await?.unwrap_or(existing);
                        UserIdentity::create(
                            conn,
                            &NewUserIdentity {
                                user_id: updated.id,
                                provider: "linkedin".into(),
                                provider_subject: profile.subject.clone(),
                            },
                        )
                        .await?;
                        return Ok(updated);
                    }

                    let created = User::create(
                        conn,
                        &NewUser {
                            fname: profile.fname.clone(),
                            lname: profile.lname.clone(),
                            email: profile.email.clone(),
                            picture: profile.picture.clone(),
                        },
                    )
                    .await?;
                    UserIdentity::create(
                        conn,
                        &NewUserIdentity {
                            user_id: created.id,
                            provider: "linkedin".into(),
                            provider_subject: profile.subject.clone(),
                        },
                    )
                    .await?;
                    Ok(created)
                })
            })
            .await
    }
}
