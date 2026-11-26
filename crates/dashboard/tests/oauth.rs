#[cfg(test)]
mod tests {
    use std::{
        sync::{Arc, Mutex},
        time::{SystemTime, UNIX_EPOCH},
    };

    use axum::{
        Json, Router,
        body::{Body, to_bytes},
        extract::State,
        http::{
            HeaderMap, Method, Request, StatusCode,
            header::{AUTHORIZATION, COOKIE, LOCATION, SET_COOKIE},
        },
        response::{IntoResponse, Response},
        routing::{get, post},
    };
    use dashboard::{JwtAuth, LinkedInClient, LinkedInConfig, router};
    use serde_json::{Value, json};
    use storage::{NewUser, Storage, User};
    use storage_testing::{TestDatabase, TestError, TestResult};
    use tokio::net::TcpListener;
    use tower::ServiceExt;
    use url::Url;
    use uuid::Uuid;

    #[derive(Clone)]
    struct MockLinkedInState {
        userinfo: Arc<Mutex<Value>>,
        fail_token: Arc<Mutex<bool>>,
    }

    struct MockLinkedInServer {
        base_url: Url,
        auth: JwtAuth,
        state: MockLinkedInState,
        handle: tokio::task::JoinHandle<()>,
    }

    impl MockLinkedInServer {
        async fn start(initial_userinfo: Value) -> Result<Self, TestError> {
            let state = MockLinkedInState {
                userinfo: Arc::new(Mutex::new(initial_userinfo)),
                fail_token: Arc::new(Mutex::new(false)),
            };
            let app = Router::new()
                .route("/oauth/v2/accessToken", post(mock_token))
                .route("/v2/userinfo", get(mock_userinfo))
                .with_state(state.clone());

            let listener = TcpListener::bind("127.0.0.1:0").await?;
            let addr = listener.local_addr()?;
            let handle = tokio::spawn(async move {
                let _ = axum::serve(listener, app).await;
            });
            let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
            Ok(Self {
                base_url: Url::parse(&format!("http://{addr}"))?,
                auth,
                state,
                handle,
            })
        }

        fn set_userinfo(&self, value: Value) -> Result<(), TestError> {
            let mut guard = self
                .state
                .userinfo
                .lock()
                .map_err(|error| error.to_string())?;
            *guard = value;
            Ok(())
        }

        fn set_fail_token(&self, fail: bool) -> Result<(), TestError> {
            let mut guard = self
                .state
                .fail_token
                .lock()
                .map_err(|error| error.to_string())?;
            *guard = fail;
            Ok(())
        }

        fn session_cookie_header(&self, subject: &str) -> Result<String, TestError> {
            let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
            let cookie = self.auth.session_cookie(subject, now)?;
            Ok(format!("{}={}", cookie.name(), cookie.value()))
        }

        fn router(&self, storage: Storage) -> Result<Router, TestError> {
            let origin = Url::parse("http://localhost:5174")?;
            let config = LinkedInConfig::new("test-client-id", "test-client-secret", origin)?
                .with_endpoints(
                    self.base_url.join("/oauth/v2/authorization")?,
                    self.base_url.join("/oauth/v2/accessToken")?,
                    self.base_url.join("/v2/userinfo")?,
                );
            Ok(router(
                self.auth.clone(),
                LinkedInClient::new(config)?,
                storage,
            ))
        }
    }

    impl Drop for MockLinkedInServer {
        fn drop(&mut self) {
            self.handle.abort();
        }
    }

    async fn mock_token(State(state): State<MockLinkedInState>, body: String) -> Response {
        let should_fail = state.fail_token.lock().map_or(true, |guard| *guard);
        if should_fail {
            return StatusCode::BAD_REQUEST.into_response();
        }
        let params: Vec<(String, String)> = url::form_urlencoded::parse(body.as_bytes())
            .into_owned()
            .collect();
        let has = |k: &str, v: &str| params.iter().any(|(pk, pv)| pk == k && pv == v);
        if !has("grant_type", "authorization_code")
            || !has("client_id", "test-client-id")
            || !has("client_secret", "test-client-secret")
            || !has(
                "redirect_uri",
                "http://localhost:5174/auth/linkedin/callback",
            )
            || !has("code", "valid-code")
        {
            return StatusCode::BAD_REQUEST.into_response();
        }
        Json(json!({ "access_token": "mock-access-token" })).into_response()
    }

    async fn mock_userinfo(State(state): State<MockLinkedInState>, headers: HeaderMap) -> Response {
        let authorized = headers
            .get(AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            == Some("Bearer mock-access-token");
        if !authorized {
            return StatusCode::UNAUTHORIZED.into_response();
        }
        match state.userinfo.lock() {
            Ok(guard) => Json(guard.clone()).into_response(),
            Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
        }
    }

    fn cookie_pair(headers: &HeaderMap, name: &str) -> Option<String> {
        let prefix = format!("{name}=");
        headers
            .get_all(SET_COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .find_map(|raw| {
                let first = raw.split(';').next()?;
                first.starts_with(&prefix).then(|| first.to_string())
            })
    }

    fn location_header(headers: &HeaderMap) -> Result<String, TestError> {
        Ok(headers
            .get(LOCATION)
            .ok_or("missing Location header")?
            .to_str()?
            .to_string())
    }

    async fn seed_user(storage: &Storage, fname: &str, email: &str) -> Result<Uuid, TestError> {
        let mut conn = storage.connection().await?;
        let user = User::create(
            &mut conn,
            &NewUser {
                fname: fname.into(),
                lname: None,
                email: email.into(),
                picture: None,
            },
        )
        .await?;
        Ok(user.id)
    }

    async fn fetch_session(
        app: &Router,
        session_cookie: &str,
    ) -> Result<(StatusCode, Value, HeaderMap), TestError> {
        let response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::GET)
                    .uri("/auth/session")
                    .header(COOKIE, session_cookie)
                    .body(Body::empty())?,
            )
            .await?;
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = to_bytes(response.into_body(), usize::MAX).await?;
        let body = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes)?
        };
        Ok((status, body, headers))
    }

    async fn complete_linkedin_login(
        app: &Router,
        start_uri: &str,
    ) -> Result<(String, String), TestError> {
        let start_response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::GET)
                    .uri(start_uri)
                    .body(Body::empty())?,
            )
            .await?;
        assert_eq!(start_response.status(), StatusCode::SEE_OTHER);
        let auth_location = Url::parse(&location_header(start_response.headers())?)?;
        let state_param = auth_location
            .query_pairs()
            .find_map(|(k, v)| (k == "state").then(|| v.into_owned()))
            .ok_or("missing state query param")?;
        let oauth_cookie = cookie_pair(start_response.headers(), "session_oauth")
            .ok_or("missing session_oauth cookie")?;

        let callback_uri = format!("/auth/linkedin/callback?code=valid-code&state={state_param}");
        let callback_response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::GET)
                    .uri(&callback_uri)
                    .header(COOKIE, &oauth_cookie)
                    .body(Body::empty())?,
            )
            .await?;
        assert_eq!(callback_response.status(), StatusCode::SEE_OTHER);
        let destination = location_header(callback_response.headers())?;
        let session_cookie =
            cookie_pair(callback_response.headers(), "session").ok_or("missing session cookie")?;
        Ok((destination, session_cookie))
    }

    #[tokio::test]
    async fn linkedin_login_creates_user_syncs_email_change_and_serves_session() -> TestResult {
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mock = MockLinkedInServer::start(json!({
                    "sub": "ln-ada-1",
                    "given_name": "Ada",
                    "family_name": "Lovelace",
                    "email": "ada@example.com",
                    "email_verified": true,
                    "picture": "https://media.licdn.com/ada.jpg"
                }))
                .await?;
                let app = mock.router(storage)?;

                let (dest, session_cookie) =
                    complete_linkedin_login(&app, "/auth/linkedin?to=/dashboard?q=rust").await?;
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
                mock.set_userinfo(json!({
                    "sub": "ln-ada-1",
                    "given_name": "Augusta",
                    "family_name": "King",
                    "email": "augusta@example.com",
                    "email_verified": true,
                    "picture": "https://media.licdn.com/augusta.jpg"
                }))?;

                let (dest2, session_cookie2) =
                    complete_linkedin_login(&app, "/auth/linkedin").await?;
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
        TestDatabase::from_env()?
            .run(|storage| async move {
                let existing_id = seed_user(&storage, "Ada", "ada@example.com").await?;
                let _ = seed_user(&storage, "Grace", "grace@example.com").await?;

                let mock = MockLinkedInServer::start(json!({
                    "sub": "ln-ada-linked",
                    "given_name": "Ada",
                    "family_name": "Lovelace",
                    "email": "ADA@Example.com",
                    "email_verified": true,
                    "picture": "http://insecure.example.com/ignored.jpg"
                }))
                .await?;
                let app = mock.router(storage)?;

                let (_, session_cookie) = complete_linkedin_login(&app, "/auth/linkedin").await?;
                let (status, body, _) = fetch_session(&app, &session_cookie).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(body["id"], existing_id.to_string());
                assert_eq!(body["name"], "Ada Lovelace");
                assert_eq!(body["picture"], Value::Null);

                // If LinkedIn returns an email already owned by another account, Ada still
                // accesses her own account and her name syncs without stealing Grace's email.
                mock.set_userinfo(json!({
                    "sub": "ln-ada-linked",
                    "given_name": "Augusta",
                    "family_name": "King",
                    "email": "grace@example.com",
                    "email_verified": true
                }))?;

                let (_, session_cookie2) = complete_linkedin_login(&app, "/auth/linkedin").await?;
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
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mock = MockLinkedInServer::start(json!({
                    "sub": "ln-unverified",
                    "given_name": "No",
                    "family_name": "Verify",
                    "email": "unverified@example.com",
                    "email_verified": false
                }))
                .await?;
                let app = mock.router(storage)?;

                let start_res = app
                    .clone()
                    .oneshot(
                        Request::builder()
                            .method(Method::GET)
                            .uri("/auth/linkedin?to=//evil.example/steal")
                            .body(Body::empty())?,
                    )
                    .await?;
                let auth_location = Url::parse(&location_header(start_res.headers())?)?;
                let state_param = auth_location
                    .query_pairs()
                    .find_map(|(k, v)| (k == "state").then(|| v.into_owned()))
                    .ok_or("missing state")?;
                let oauth_cookie = cookie_pair(start_res.headers(), "session_oauth")
                    .ok_or("missing session_oauth")?;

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
                    "/log-in?state=unverified&provider=linkedin"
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
                    "/log-in?state=cancelled&provider=linkedin"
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
                    "/log-in?state=failed&provider=linkedin"
                );

                mock.set_fail_token(true)?;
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
                    "/log-in?state=failed&provider=linkedin"
                );

                // With a valid verified profile, the unsafe `to` fell back to /dashboard.
                mock.set_fail_token(false)?;
                mock.set_userinfo(json!({
                    "sub": "ln-safe-redirect",
                    "given_name": "Safe",
                    "email": "safe@example.com",
                    "email_verified": true
                }))?;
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
