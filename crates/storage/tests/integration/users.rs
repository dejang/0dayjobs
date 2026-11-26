#[cfg(test)]
mod tests {
    use chrono::{TimeDelta, Utc};
    use storage::{NewUser, NewUserIdentity, StorageError, User, UserChanges, UserIdentity};
    use storage_testing::TestResult;
    use uuid::Uuid;

    use crate::support::{database::test_database, logs::Logs};

    fn ada() -> NewUser {
        NewUser {
            fname: "Ada".into(),
            lname: Some("Lovelace".into()),
            email: "ada@example.com".into(),
            picture: Some("https://cdn.example.com/ada.jpg".into()),
        }
    }

    fn grace() -> NewUser {
        NewUser {
            fname: "Grace".into(),
            lname: Some("Hopper".into()),
            email: "grace@example.com".into(),
            picture: None,
        }
    }

    fn identity(user_id: Uuid, provider: &str, subject: &str) -> NewUserIdentity {
        NewUserIdentity {
            user_id,
            provider: provider.into(),
            provider_subject: subject.into(),
        }
    }

    #[tokio::test]
    async fn create_stores_the_details_given() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;

                let id = User::create(&mut connection, &ada()).await?.id;

                let stored = User::find(&mut connection, id).await?;
                let stored = stored.ok_or("user was not stored")?;
                assert_eq!(stored.fname, "Ada");
                assert_eq!(stored.lname.as_deref(), Some("Lovelace"));
                assert_eq!(stored.email, "ada@example.com");
                assert_eq!(
                    stored.picture.as_deref(),
                    Some("https://cdn.example.com/ada.jpg")
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn create_sets_the_date_joined_to_now() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;

                let user = User::create(&mut connection, &ada()).await?;

                let age = (Utc::now() - user.date_joined).abs();
                assert!(age < TimeDelta::minutes(1), "joined {age} away from now");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn find_returns_none_for_an_unknown_id() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                User::create(&mut connection, &ada()).await?;

                let found = User::find(&mut connection, Uuid::new_v4()).await?;

                assert_eq!(found, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn create_rejects_an_email_that_differs_only_in_case() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                User::create(&mut connection, &ada()).await?;
                let mut duplicate = grace();
                duplicate.email = "ADA@Example.com".into();

                let outcome = User::create(&mut connection, &duplicate).await;

                assert!(
                    matches!(outcome, Err(StorageError::AlreadyExists { .. })),
                    "{outcome:?}"
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn find_by_email_ignores_case_and_returns_it_as_given() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                User::create(&mut connection, &grace()).await?;
                let mut user = ada();
                user.email = "Ada@Example.com".into();
                let created = User::create(&mut connection, &user).await?;

                let found = User::find_by_email(&mut connection, "ada@example.COM").await?;

                let found = found.ok_or("user was not found")?;
                assert_eq!(found.id, created.id);
                assert_eq!(found.email, "Ada@Example.com");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn find_by_email_returns_none_for_an_unknown_email() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                User::create(&mut connection, &ada()).await?;

                let found = User::find_by_email(&mut connection, "grace@example.com").await?;

                assert_eq!(found, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_changes_every_field_given() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                let changes = UserChanges {
                    fname: Some("Augusta".into()),
                    lname: Some(Some("King".into())),
                    email: Some("augusta@example.com".into()),
                    picture: Some(Some("https://cdn.example.com/augusta.jpg".into())),
                };

                let updated = created.update(&mut connection, &changes).await?;

                let stored = User::find(&mut connection, created.id).await?;
                assert_eq!(updated, stored);
                let stored = stored.ok_or("user is gone")?;
                assert_eq!(stored.fname, "Augusta");
                assert_eq!(stored.lname.as_deref(), Some("King"));
                assert_eq!(stored.email, "augusta@example.com");
                assert_eq!(
                    stored.picture.as_deref(),
                    Some("https://cdn.example.com/augusta.jpg")
                );
                assert_eq!(stored.date_joined, created.date_joined);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_leaves_other_fields_and_users_alone() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                let other = User::create(&mut connection, &grace()).await?;
                let changes = UserChanges {
                    lname: Some(Some("King".into())),
                    ..UserChanges::default()
                };

                created.update(&mut connection, &changes).await?;

                let stored = User::find(&mut connection, created.id).await?;
                let stored = stored.ok_or("user is gone")?;
                assert_eq!(stored.fname, "Ada");
                assert_eq!(stored.lname.as_deref(), Some("King"));
                assert_eq!(stored.email, "ada@example.com");
                let untouched = User::find(&mut connection, other.id).await?;
                assert_eq!(untouched, Some(other));
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_without_changes_returns_the_user_as_it_is() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;

                let updated = created
                    .update(&mut connection, &UserChanges::default())
                    .await?;

                assert_eq!(updated, Some(created));
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_returns_none_when_the_user_is_gone() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                created.delete(&mut connection).await?;
                let changes = UserChanges {
                    fname: Some("Augusta".into()),
                    ..UserChanges::default()
                };

                let updated = created.update(&mut connection, &changes).await?;

                assert_eq!(updated, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_rejects_an_email_that_belongs_to_someone_else() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                User::create(&mut connection, &grace()).await?;
                let changes = UserChanges {
                    email: Some("grace@example.com".into()),
                    ..UserChanges::default()
                };

                let outcome = created.update(&mut connection, &changes).await;

                assert!(
                    matches!(outcome, Err(StorageError::AlreadyExists { .. })),
                    "{outcome:?}"
                );
                let stored = User::find(&mut connection, created.id).await?;
                assert_eq!(stored, Some(created));
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn delete_removes_only_the_given_user() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                let other = User::create(&mut connection, &grace()).await?;

                let deleted = created.delete(&mut connection).await?;

                assert!(deleted);
                let gone = User::find(&mut connection, created.id).await?;
                assert_eq!(gone, None);
                let kept = User::find(&mut connection, other.id).await?;
                assert_eq!(kept, Some(other));
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn delete_reports_when_the_user_is_already_gone() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;

                let created = User::create(&mut connection, &ada()).await?;
                created.delete(&mut connection).await?;

                let deleted = created.delete(&mut connection).await?;

                assert!(!deleted);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn create_stores_a_user_without_a_last_name() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let mut mononym = ada();
                mononym.lname = None;

                let id = User::create(&mut connection, &mononym).await?.id;

                let stored = User::find(&mut connection, id).await?;
                assert_eq!(stored.ok_or("user was not stored")?.lname, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn update_can_remove_the_last_name() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let created = User::create(&mut connection, &ada()).await?;
                let changes = UserChanges {
                    lname: Some(None),
                    picture: Some(None),
                    ..UserChanges::default()
                };

                created.update(&mut connection, &changes).await?;

                let stored = User::find(&mut connection, created.id).await?;
                let stored = stored.ok_or("user is gone")?;
                assert_eq!(stored.lname, None);
                assert_eq!(stored.picture, None);
                assert_eq!(stored.fname, "Ada");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn calls_are_traced_by_id_without_personal_details() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let logs = Logs::default();

                let id = logs
                    .record(async {
                        let user = User::create(&mut connection, &ada()).await?;
                        User::find(&mut connection, user.id).await?;
                        User::find_by_email(&mut connection, "ada@example.com").await?;
                        let changes = UserChanges {
                            fname: Some("Augusta".into()),
                            ..UserChanges::default()
                        };
                        user.update(&mut connection, &changes).await?;
                        user.delete(&mut connection).await?;
                        Ok::<_, StorageError>(user.id)
                    })
                    .await?;

                let text = logs.text()?;
                for call in ["create", "find", "update", "delete"] {
                    let traced = format!("user.{call}{{user_id={id}}}");
                    assert!(text.contains(&traced), "no {traced} in {text}");
                }
                assert!(text.contains("user.find_by_email"), "{text}");
                for detail in [
                    "ada@example.com",
                    "Ada",
                    "Lovelace",
                    "Augusta",
                    "cdn.example.com",
                ] {
                    assert!(!text.contains(detail), "{detail} in {text}");
                }
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn a_failed_query_is_logged_as_an_error_without_personal_details() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let mut unstorable = ada();
                unstorable.fname = "Ada\0".into();
                let logs = Logs::default();

                let outcome = logs
                    .record(User::create(&mut connection, &unstorable))
                    .await;

                assert!(outcome.is_err());
                let text = logs.text()?;
                assert!(text.contains("ERROR"), "{text}");
                assert!(text.contains("invalid byte sequence"), "{text}");
                for detail in ["ada@example.com", "Ada", "Lovelace", "cdn.example.com"] {
                    assert!(!text.contains(detail), "{detail} in {text}");
                }
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn an_email_that_is_taken_is_not_logged_as_an_error() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                User::create(&mut connection, &ada()).await?;
                let logs = Logs::default();

                let outcome = logs.record(User::create(&mut connection, &ada())).await;

                assert!(outcome.is_err());
                let text = logs.text()?;
                assert!(text.contains("users_email_key"), "{text}");
                assert!(!text.contains("ERROR"), "{text}");
                assert!(!text.contains("ada@example.com"), "{text}");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn identity_crud_and_user_lookup_round_trip() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let user = User::create(&mut connection, &ada()).await?;

                let created =
                    UserIdentity::create(&mut connection, &identity(user.id, "linkedin", "ln-123"))
                        .await?;
                assert_eq!(created.user_id, user.id);
                assert_eq!(created.provider, "linkedin");
                assert_eq!(created.provider_subject, "ln-123");

                let found =
                    UserIdentity::find_by_provider_subject(&mut connection, "linkedin", "ln-123")
                        .await?;
                assert_eq!(found, Some(created.clone()));

                let found_user =
                    User::find_by_identity(&mut connection, "linkedin", "ln-123").await?;
                assert_eq!(found_user, Some(user.clone()));

                let missing = User::find_by_identity(&mut connection, "google", "ln-123").await?;
                assert_eq!(missing, None);

                let google =
                    UserIdentity::create(&mut connection, &identity(user.id, "google", "g-456"))
                        .await?;
                let list = UserIdentity::list_for_user(&mut connection, user.id).await?;
                assert_eq!(list, vec![created.clone(), google]);

                assert!(created.delete(&mut connection).await?);
                assert!(!created.delete(&mut connection).await?);
                let after =
                    UserIdentity::find_by_provider_subject(&mut connection, "linkedin", "ln-123")
                        .await?;
                assert_eq!(after, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn identity_enforces_uniqueness_and_cascades_on_user_delete() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let ada_user = User::create(&mut connection, &ada()).await?;
                let grace_user = User::create(&mut connection, &grace()).await?;

                UserIdentity::create(
                    &mut connection,
                    &identity(ada_user.id, "linkedin", "shared-sub"),
                )
                .await?;

                let dup_subject = UserIdentity::create(
                    &mut connection,
                    &identity(grace_user.id, "linkedin", "shared-sub"),
                )
                .await;
                assert!(
                    matches!(dup_subject, Err(StorageError::AlreadyExists { .. })),
                    "{dup_subject:?}"
                );

                let dup_provider = UserIdentity::create(
                    &mut connection,
                    &identity(ada_user.id, "linkedin", "other-sub"),
                )
                .await;
                assert!(
                    matches!(dup_provider, Err(StorageError::AlreadyExists { .. })),
                    "{dup_provider:?}"
                );

                assert!(ada_user.delete(&mut connection).await?);
                let remaining = UserIdentity::list_for_user(&mut connection, ada_user.id).await?;
                assert!(remaining.is_empty());
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn transaction_rolls_back_on_error() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let outcome = storage
                    .transaction(|conn| {
                        Box::pin(async move {
                            let user = User::create(conn, &ada()).await?;
                            UserIdentity::create(conn, &identity(user.id, "linkedin", "sub-1"))
                                .await?;
                            UserIdentity::create(conn, &identity(user.id, "linkedin", "sub-2"))
                                .await
                        })
                    })
                    .await;
                assert!(
                    matches!(outcome, Err(StorageError::AlreadyExists { .. })),
                    "{outcome:?}"
                );

                let mut connection = storage.connection().await?;
                let stored = User::find_by_email(&mut connection, "ada@example.com").await?;
                assert_eq!(stored, None);
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn identity_calls_trace_without_logging_provider_subject() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mut connection = storage.connection().await?;
                let user = User::create(&mut connection, &ada()).await?;
                let logs = Logs::default();

                logs.record(async {
                    let row = UserIdentity::create(
                        &mut connection,
                        &identity(user.id, "linkedin", "secret-provider-subject"),
                    )
                    .await?;
                    UserIdentity::find_by_provider_subject(
                        &mut connection,
                        "linkedin",
                        "secret-provider-subject",
                    )
                    .await?;
                    User::find_by_identity(&mut connection, "linkedin", "secret-provider-subject")
                        .await?;
                    UserIdentity::list_for_user(&mut connection, user.id).await?;
                    row.delete(&mut connection).await?;
                    Ok::<_, StorageError>(())
                })
                .await?;

                let text = logs.text()?;
                assert!(text.contains("user_identity.create"), "{text}");
                assert!(text.contains("user.find_by_identity"), "{text}");
                assert!(!text.contains("secret-provider-subject"), "{text}");
                Ok(())
            })
            .await
    }
}
