#[cfg(test)]
mod tests {
    use axum::{
        body::Body,
        http::{Method, Request, StatusCode, header::COOKIE},
    };
    use dashboard::OAuthProvider;
    use serde_json::json;
    use storage_testing::TestResult;
    use tower::ServiceExt;

    use crate::support::harness::{
        MockOidcServer, complete_login, cookie_pair, fetch_session, location_header, start_oauth,
        test_database,
    };

    #[tokio::test]
    async fn google_login_forces_account_picker_creates_user_and_syncs_profile() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mock = MockOidcServer::start(
                    json!({}),
                    json!({
                        "sub": "google-grace-1",
                        "given_name": "Grace",
                        "family_name": "Hopper",
                        "email": "grace@example.com",
                        "email_verified": true,
                        "picture": "https://lh3.googleusercontent.com/grace.jpg"
                    }),
                )
                .await?;
                let app = mock.router(storage)?;

                let (auth_url, dest, session_cookie) = complete_login(
                    &app,
                    OAuthProvider::Google,
                    "/auth/google?to=/dashboard?q=compiler",
                )
                .await?;
                assert_eq!(dest, "/dashboard?q=compiler");
                assert!(
                    auth_url
                        .query_pairs()
                        .any(|(k, v)| k == "prompt" && v == "select_account"),
                    "{auth_url}"
                );
                assert!(
                    auth_url
                        .query_pairs()
                        .any(|(k, v)| k == "scope" && v == "openid profile email"),
                    "{auth_url}"
                );
                assert!(
                    auth_url.query_pairs().any(|(k, v)| {
                        k == "redirect_uri" && v == "http://localhost:5174/api/auth/google/callback"
                    }),
                    "{auth_url}"
                );

                let (status, first_session, _) = fetch_session(&app, &session_cookie).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(first_session["name"], "Grace Hopper");
                assert_eq!(first_session["email"], "grace@example.com");
                assert_eq!(
                    first_session["picture"],
                    "https://lh3.googleusercontent.com/grace.jpg"
                );
                let user_id = first_session["id"]
                    .as_str()
                    .ok_or("missing user id")?
                    .to_string();

                mock.set_userinfo(
                    OAuthProvider::Google,
                    json!({
                        "sub": "google-grace-1",
                        "given_name": "Rear Admiral",
                        "family_name": "Hopper",
                        "email": "admiral@example.com",
                        "email_verified": true,
                        "picture": "https://lh3.googleusercontent.com/admiral.jpg"
                    }),
                )?;

                let (_, dest2, session_cookie2) =
                    complete_login(&app, OAuthProvider::Google, "/auth/google").await?;
                assert_eq!(dest2, "/dashboard");

                let (status2, second_session, _) = fetch_session(&app, &session_cookie2).await?;
                assert_eq!(status2, StatusCode::OK);
                assert_eq!(second_session["id"], user_id);
                assert_eq!(second_session["name"], "Rear Admiral Hopper");
                assert_eq!(second_session["email"], "admiral@example.com");
                assert_eq!(
                    second_session["picture"],
                    "https://lh3.googleusercontent.com/admiral.jpg"
                );
                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn google_and_linkedin_link_same_verified_email_and_reject_cross_provider_state()
    -> TestResult {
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
                    json!({
                        "sub": "google-ada-1",
                        "given_name": "Augusta",
                        "family_name": "King",
                        "email": "ADA@Example.com",
                        "email_verified": true,
                        "picture": "https://lh3.googleusercontent.com/ada.jpg"
                    }),
                )
                .await?;
                let app = mock.router(storage)?;

                let (_, _, ln_cookie) =
                    complete_login(&app, OAuthProvider::LinkedIn, "/auth/linkedin").await?;
                let (_, ln_session, _) = fetch_session(&app, &ln_cookie).await?;
                let user_id = ln_session["id"]
                    .as_str()
                    .ok_or("missing user id")?
                    .to_string();

                // Signing in with Google using the same verified email links onto the same user
                // and syncs name and picture from Google.
                let (_, _, google_cookie) =
                    complete_login(&app, OAuthProvider::Google, "/auth/google").await?;
                let (status, google_session, _) = fetch_session(&app, &google_cookie).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(google_session["id"], user_id);
                assert_eq!(google_session["name"], "Augusta King");
                assert_eq!(
                    google_session["picture"],
                    "https://lh3.googleusercontent.com/ada.jpg"
                );

                // Signing back in with LinkedIn still hits the linked account.
                let (_, _, ln_cookie2) =
                    complete_login(&app, OAuthProvider::LinkedIn, "/auth/linkedin").await?;
                let (_, ln_session2, _) = fetch_session(&app, &ln_cookie2).await?;
                assert_eq!(ln_session2["id"], user_id);
                assert_eq!(ln_session2["name"], "Ada Lovelace");
                assert_eq!(ln_session2["picture"], "https://media.licdn.com/ada.jpg");

                // A LinkedIn state cookie cannot be replayed against Google's callback.
                let (_, ln_state, ln_oauth_cookie) = start_oauth(&app, "/auth/linkedin").await?;
                let cross_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/google/callback?code=valid-code&state={ln_state}"
                            ))
                            .header(COOKIE, &ln_oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(cross_res.status(), StatusCode::SEE_OTHER);
                assert_eq!(
                    location_header(cross_res.headers())?,
                    "/dashboard?state=failed&provider=google"
                );
                assert_eq!(cookie_pair(cross_res.headers(), "session"), None);

                // And a Google state cookie cannot be replayed against LinkedIn's callback.
                let (_, google_state, google_oauth_cookie) =
                    start_oauth(&app, "/auth/google").await?;
                let reverse_cross_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/linkedin/callback?code=valid-code&state={google_state}"
                            ))
                            .header(COOKIE, &google_oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(reverse_cross_res.status(), StatusCode::SEE_OTHER);
                assert_eq!(
                    location_header(reverse_cross_res.headers())?,
                    "/dashboard?state=failed&provider=linkedin"
                );
                assert_eq!(cookie_pair(reverse_cross_res.headers(), "session"), None);

                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn google_callback_handles_cancel_unverified_bad_state_and_token_failure() -> TestResult {
        test_database()?
            .run(|storage| async move {
                let mock = MockOidcServer::start(
                    json!({}),
                    json!({
                        "sub": "google-unverified",
                        "given_name": "No",
                        "family_name": "Verify",
                        "email": "unverified@example.com",
                        "email_verified": false
                    }),
                )
                .await?;
                let app = mock.router(storage)?;

                let (_, state_param, oauth_cookie) = start_oauth(&app, "/auth/google").await?;

                let unverified_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/google/callback?code=valid-code&state={state_param}"
                            ))
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(unverified_res.headers())?,
                    "/dashboard?state=unverified&provider=google"
                );
                assert_eq!(cookie_pair(unverified_res.headers(), "session"), None);

                let cancel_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri("/auth/google/callback?error=access_denied")
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(cancel_res.headers())?,
                    "/dashboard?state=cancelled&provider=google"
                );

                let bad_state_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri("/auth/google/callback?code=valid-code&state=wrong")
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(bad_state_res.headers())?,
                    "/dashboard?state=failed&provider=google"
                );

                mock.set_fail_token(OAuthProvider::Google, true)?;
                let token_fail_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri(format!(
                                "/auth/google/callback?code=valid-code&state={state_param}"
                            ))
                            .header(COOKIE, &oauth_cookie)
                            .body(Body::empty())?,
                    )
                    .await?;
                assert_eq!(
                    location_header(token_fail_res.headers())?,
                    "/dashboard?state=failed&provider=google"
                );

                Ok(())
            })
            .await
    }
}
