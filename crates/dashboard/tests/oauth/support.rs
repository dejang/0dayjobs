#[cfg(test)]
pub mod harness {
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
    use dashboard::{JwtAuth, OAuthClients, OAuthProvider, OidcClient, OidcConfig, router};
    use serde_json::{Value, json};
    use storage::{NewUser, Storage, User};
    use storage_testing::{TestDatabase, TestError};
    use tokio::net::TcpListener;
    use tower::ServiceExt;
    use url::Url;
    use uuid::Uuid;

    pub fn test_database() -> Result<TestDatabase, TestError> {
        TestDatabase::from_env()
    }

    #[derive(Clone)]
    struct MockProviderState {
        client_id: &'static str,
        client_secret: &'static str,
        redirect_uri: &'static str,
        access_token: &'static str,
        userinfo: Arc<Mutex<Value>>,
        fail_token: Arc<Mutex<bool>>,
    }

    impl MockProviderState {
        fn new(
            client_id: &'static str,
            client_secret: &'static str,
            redirect_uri: &'static str,
            access_token: &'static str,
            userinfo: Value,
        ) -> Self {
            Self {
                client_id,
                client_secret,
                redirect_uri,
                access_token,
                userinfo: Arc::new(Mutex::new(userinfo)),
                fail_token: Arc::new(Mutex::new(false)),
            }
        }

        fn handle_token(&self, body: String) -> Response {
            let should_fail = self.fail_token.lock().map_or(true, |guard| *guard);
            if should_fail {
                return StatusCode::BAD_REQUEST.into_response();
            }
            let params: Vec<(String, String)> = url::form_urlencoded::parse(body.as_bytes())
                .into_owned()
                .collect();
            let has = |k: &str, v: &str| params.iter().any(|(pk, pv)| pk == k && pv == v);
            if !has("grant_type", "authorization_code")
                || !has("client_id", self.client_id)
                || !has("client_secret", self.client_secret)
                || !has("redirect_uri", self.redirect_uri)
                || !has("code", "valid-code")
            {
                return StatusCode::BAD_REQUEST.into_response();
            }
            Json(json!({ "access_token": self.access_token })).into_response()
        }

        fn handle_userinfo(&self, headers: &HeaderMap) -> Response {
            let expected = format!("Bearer {}", self.access_token);
            let authorized = headers
                .get(AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                == Some(expected.as_str());
            if !authorized {
                return StatusCode::UNAUTHORIZED.into_response();
            }
            match self.userinfo.lock() {
                Ok(guard) => Json(guard.clone()).into_response(),
                Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
            }
        }
    }

    pub struct MockOidcServer {
        base_url: Url,
        auth: JwtAuth,
        linkedin: MockProviderState,
        google: MockProviderState,
        handle: tokio::task::JoinHandle<()>,
    }

    impl MockOidcServer {
        pub async fn start(
            linkedin_userinfo: Value,
            google_userinfo: Value,
        ) -> Result<Self, TestError> {
            let linkedin = MockProviderState::new(
                "ln-client-id",
                "ln-client-secret",
                "http://localhost:5174/api/auth/linkedin/callback",
                "mock-linkedin-token",
                linkedin_userinfo,
            );
            let google = MockProviderState::new(
                "google-client-id",
                "google-client-secret",
                "http://localhost:5174/api/auth/google/callback",
                "mock-google-token",
                google_userinfo,
            );

            let linkedin_routes = Router::new()
                .route(
                    "/linkedin/token",
                    post(
                        |State(state): State<MockProviderState>, body: String| async move {
                            state.handle_token(body)
                        },
                    ),
                )
                .route(
                    "/linkedin/userinfo",
                    get(
                        |State(state): State<MockProviderState>, headers: HeaderMap| async move {
                            state.handle_userinfo(&headers)
                        },
                    ),
                )
                .with_state(linkedin.clone());
            let google_routes = Router::new()
                .route(
                    "/google/token",
                    post(
                        |State(state): State<MockProviderState>, body: String| async move {
                            state.handle_token(body)
                        },
                    ),
                )
                .route(
                    "/google/userinfo",
                    get(
                        |State(state): State<MockProviderState>, headers: HeaderMap| async move {
                            state.handle_userinfo(&headers)
                        },
                    ),
                )
                .with_state(google.clone());
            let app = Router::new().merge(linkedin_routes).merge(google_routes);

            let listener = TcpListener::bind("127.0.0.1:0").await?;
            let addr = listener.local_addr()?;
            let handle = tokio::spawn(async move {
                let _ = axum::serve(listener, app).await;
            });
            let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
            Ok(Self {
                base_url: Url::parse(&format!("http://{addr}"))?,
                auth,
                linkedin,
                google,
                handle,
            })
        }

        fn state_for(&self, provider: OAuthProvider) -> &MockProviderState {
            match provider {
                OAuthProvider::LinkedIn => &self.linkedin,
                OAuthProvider::Google => &self.google,
            }
        }

        pub fn set_userinfo(&self, provider: OAuthProvider, value: Value) -> Result<(), TestError> {
            let mut guard = self
                .state_for(provider)
                .userinfo
                .lock()
                .map_err(|error| error.to_string())?;
            *guard = value;
            Ok(())
        }

        pub fn set_fail_token(&self, provider: OAuthProvider, fail: bool) -> Result<(), TestError> {
            let mut guard = self
                .state_for(provider)
                .fail_token
                .lock()
                .map_err(|error| error.to_string())?;
            *guard = fail;
            Ok(())
        }

        pub fn session_cookie_header(&self, subject: &str) -> Result<String, TestError> {
            let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
            let cookie = self.auth.session_cookie(subject, now)?;
            Ok(format!("{}={}", cookie.name(), cookie.value()))
        }

        pub fn router(&self, storage: Storage) -> Result<Router, TestError> {
            let origin = Url::parse("http://localhost:5174")?;
            let linkedin =
                OidcConfig::linkedin("ln-client-id", "ln-client-secret", origin.clone())?
                    .with_endpoints(
                        self.base_url.join("/linkedin/authorize")?,
                        self.base_url.join("/linkedin/token")?,
                        self.base_url.join("/linkedin/userinfo")?,
                    );
            let google = OidcConfig::google("google-client-id", "google-client-secret", origin)?
                .with_endpoints(
                    self.base_url.join("/google/authorize")?,
                    self.base_url.join("/google/token")?,
                    self.base_url.join("/google/userinfo")?,
                );
            let clients = OAuthClients {
                linkedin: OidcClient::new(linkedin)?,
                google: OidcClient::new(google)?,
            };
            Ok(router(self.auth.clone(), clients, storage, None))
        }
    }

    impl Drop for MockOidcServer {
        fn drop(&mut self) {
            self.handle.abort();
        }
    }

    pub fn cookie_pair(headers: &HeaderMap, name: &str) -> Option<String> {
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

    pub fn location_header(headers: &HeaderMap) -> Result<String, TestError> {
        Ok(headers
            .get(LOCATION)
            .ok_or("missing Location header")?
            .to_str()?
            .to_string())
    }

    pub async fn seed_user(storage: &Storage, fname: &str, email: &str) -> Result<Uuid, TestError> {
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

    pub async fn fetch_session(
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

    pub async fn start_oauth(
        app: &Router,
        start_uri: &str,
    ) -> Result<(Url, String, String), TestError> {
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
        Ok((auth_location, state_param, oauth_cookie))
    }

    pub async fn complete_login(
        app: &Router,
        provider: OAuthProvider,
        start_uri: &str,
    ) -> Result<(Url, String, String), TestError> {
        let (auth_location, state_param, oauth_cookie) = start_oauth(app, start_uri).await?;
        let callback_uri = format!(
            "/auth/{}/callback?code=valid-code&state={state_param}",
            provider.as_str()
        );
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
        Ok((auth_location, destination, session_cookie))
    }
}
