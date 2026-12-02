#[cfg(test)]
mod tests {
    use axum::{
        body::Body,
        http::{Method, Request, StatusCode, header::COOKIE},
    };
    use dashboard::OAuthProvider;
    use serde_json::{Value, json};
    use storage_testing::TestResult;
    use tower::ServiceExt;
    use uuid::Uuid;

    use crate::support::harness::{
        MockOidcServer, complete_login, cookie_pair, fetch_session, location_header, seed_user,
        start_oauth, test_database,
    };

    #[tokio::test]
    async fn linkedin_login_creates_user_syncs_email_change_and_serves_session() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mock = MockOidcServer::start(
                    json!({
                        "sub": "ln-ada-1",
                        "given_name": "Ada",
                        "family_name": "Lovelace",
                        "email": "ada@example.com",
                        "email_verified": true,
                        "picture": "https://media.licdn.com/ada.jpg"
                    }),
                    json!({}),
                )
                .await?;
                let app = mock.router(storage)?;

                let (_, dest, session_cookie) = complete_login(
                    &app,
                    OAuthProvider::LinkedIn,
                    "/auth/linkedin?to=/dashboard?q=rust",
                )
                .await?;
                assert_eq!(dest, "/dashboard?q=rust");

                let (status, first_session, _) = fetch_session(&app, &session_cookie).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(first_session["name"], "Ada Lovelace");
                assert_eq!(first_session["email"], "ada@example.com");
                assert_eq!(first_session["picture"], "https://media.licdn.com/ada.jpg");
                let user_id = first_session["id"]
                    .as_str()
                    .ok_or("missing user id")?
                    .to_string();

                // User changes email, name, and photo in LinkedIn; returning login recognizes
                // their identity and syncs the profile onto the same account.
                mock.set_userinfo(
                    OAuthProvider::LinkedIn,
                    json!({
                        "sub": "ln-ada-1",
                        "given_name": "Augusta",
                        "family_name": "King",
                        "email": "augusta@example.com",
                        "email_verified": true,
                        "picture": "https://media.licdn.com/augusta.jpg"
                    }),
                )?;

                let (_, dest2, session_cookie2) =
                    complete_login(&app, OAuthProvider::LinkedIn, "/auth/linkedin").await?;
                assert_eq!(dest2, "/dashboard");

                let (status2, second_session, _) = fetch_session(&app, &session_cookie2).await?;
                assert_eq!(status2, StatusCode::OK);
                assert_eq!(second_session["id"], user_id);
                assert_eq!(second_session["name"], "Augusta King");
                assert_eq!(second_session["email"], "augusta@example.com");
                assert_eq!(
                    second_session["picture"],
                    "https://media.licdn.com/augusta.jpg"
                );

                // A valid JWT for a nonexistent/deleted user returns 401 and clears the cookie.
                let ghost = mock.session_cookie_header(&Uuid::new_v4().to_string())?;
                let (stale_status, _, stale_headers) = fetch_session(&app, &ghost).await?;
                assert_eq!(stale_status, StatusCode::UNAUTHORIZED);
                assert_eq!(
                    cookie_pair(&stale_headers, "session").as_deref(),
                    Some("session=")
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn linkedin_login_auto_links_by_verified_email_and_survives_email_collision() -> TestResult
    {
        test_database()?
            .run(|storage| async move {
                let existing_id = seed_user(&storage, "Ada", "ada@example.com").await?;
                let _ = seed_user(&storage, "Grace", "grace@example.com").await?;

                let mock = MockOidcServer::start(
                    json!({
                        "sub": "ln-ada-linked",
                        "given_name": "Ada",
                        "family_name": "Lovelace",
                        "email": "ADA@Example.com",
                        "email_verified": true,
                        "picture": "http://insecure.example.com/ignored.jpg"
                    }),
                    json!({}),
                )
                .await?;
                let app = mock.router(storage)?;

                let (_, _, session_cookie) =
                    complete_login(&app, OAuthProvider::LinkedIn, "/auth/linkedin").await?;
                let (status, body, _) = fetch_session(&app, &session_cookie).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(body["id"], existing_id.to_string());
                assert_eq!(body["name"], "Ada Lovelace");
                assert_eq!(body["picture"], Value::Null);

                // If LinkedIn returns an email already owned by another account, Ada still
                // accesses her own account and her name syncs without stealing Grace's email.
                mock.set_userinfo(
                    OAuthProvider::LinkedIn,
                    json!({
                        "sub": "ln-ada-linked",
                        "given_name": "Augusta",
                        "family_name": "King",
                        "email": "grace@example.com",
                        "email_verified": true
                    }),
                )?;

                let (_, _, session_cookie2) =
                    complete_login(&app, OAuthProvider::LinkedIn, "/auth/linkedin").await?;
                let (status2, body2, _) = fetch_session(&app, &session_cookie2).await?;
                assert_eq!(status2, StatusCode::OK);
                assert_eq!(body2["id"], existing_id.to_string());
                assert_eq!(body2["name"], "Augusta King");
                assert_eq!(body2["email"], "ada@example.com");
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn linkedin_callback_handles_cancel_unverified_bad_state_and_unsafe_to() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mock = MockOidcServer::start(
                    json!({
                        "sub": "ln-unverified",
                        "given_name": "No",
                        "family_name": "Verify",
                        "email": "unverified@example.com",
                        "email_verified": false
                    }),
                    json!({}),
                )
                .await?;
                let app = mock.router(storage)?;

                let (_, state_param, oauth_cookie) =
                    start_oauth(&app, "/auth/linkedin?to=//evil.example/steal").await?;

                let unverified_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/linkedin/callback?code=valid-code&state={state_param}"
                            ))
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(unverified_res.status(), StatusCode::SEE_OTHER);
                assert_eq!(
                    location_header(unverified_res.headers())?,
                    "/dashboard?state=unverified&provider=linkedin"
                );
                assert_eq!(cookie_pair(unverified_res.headers(), "session"), None);

                let cancel_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri("/auth/linkedin/callback?error=user_cancelled_login")
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(cancel_res.headers())?,
                    "/dashboard?state=cancelled&provider=linkedin"
                );

                let bad_state_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri("/auth/linkedin/callback?code=valid-code&state=wrong")
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(bad_state_res.headers())?,
                    "/dashboard?state=failed&provider=linkedin"
                );

                mock.set_fail_token(OAuthProvider::LinkedIn, true)?;
                let token_fail_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/linkedin/callback?code=valid-code&state={state_param}"
                            ))
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(token_fail_res.headers())?,
                    "/dashboard?state=failed&provider=linkedin"
                );

                // With a valid verified profile, the unsafe `to` fell back to /dashboard.
                mock.set_fail_token(OAuthProvider::LinkedIn, false)?;
                mock.set_userinfo(
                    OAuthProvider::LinkedIn,
                    json!({
                        "sub": "ln-safe-redirect",
                        "given_name": "Safe",
                        "email": "safe@example.com",
                        "email_verified": true
                    }),
                )?;
                let safe_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/linkedin/callback?code=valid-code&state={state_param}"
                            ))
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(location_header(safe_res.headers())?, "/dashboard");
                Ok(())
            })
            .await
    }
}
