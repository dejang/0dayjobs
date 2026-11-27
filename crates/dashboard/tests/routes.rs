#[cfg(test)]
mod tests {
    use std::{
        error::Error,
        time::{SystemTime, UNIX_EPOCH},
    };

    use axum::{
        body::{Body, to_bytes},
        http::{
            Method, Request, StatusCode,
            header::{CACHE_CONTROL, CONTENT_TYPE, COOKIE, PRAGMA, SET_COOKIE},
        },
    };
    use chrono::{TimeDelta, Utc};
    use dashboard::{Claims, JwtAuth, OAuthClients, OidcClient, OidcConfig, router};
    use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
    use serde_json::{Value, json};
    use storage::{Job, JobCatalogStats, NewJob, Storage, StorageBuilder};
    use storage_testing::{TestDatabase, TestResult, seed_user};
    use tower::ServiceExt;
    use url::Url;

    fn now_secs() -> Result<u64, Box<dyn Error + Send + Sync>> {
        Ok(SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs())
    }

    fn sign(
        claims: &Claims,
        secret: &str,
        algorithm: Algorithm,
    ) -> Result<String, Box<dyn Error + Send + Sync>> {
        let key = EncodingKey::from_secret(secret.as_bytes())?;
        Ok(encode(&Header::new(algorithm), claims, &key)?)
    }

    fn router_with_storage(
        auth: JwtAuth,
        storage: Storage,
        origin_secret: Option<String>,
    ) -> Result<axum::Router, Box<dyn Error + Send + Sync>> {
        let origin = Url::parse("http://localhost:5174")?;
        let clients = OAuthClients {
            linkedin: OidcClient::new(OidcConfig::linkedin("cid", "csec", origin.clone())?)?,
            google: OidcClient::new(OidcConfig::google("gcid", "gcsec", origin)?)?,
        };
        Ok(router(auth, clients, storage, origin_secret))
    }

    fn test_router(
        auth: JwtAuth,
        origin_secret: Option<String>,
    ) -> Result<axum::Router, Box<dyn Error + Send + Sync>> {
        let storage =
            StorageBuilder::new("postgres://user:pass@127.0.0.1:5433/unused?sslmode=disable")
                .build()?;
        router_with_storage(auth, storage, origin_secret)
    }

    async fn request_api(
        app: &axum::Router,
        method: Method,
        path: &str,
        cookie_header: Option<&str>,
        payload: Option<Value>,
    ) -> Result<(StatusCode, Value), Box<dyn Error + Send + Sync>> {
        let mut builder = Request::builder().method(method).uri(path);
        if let Some(cookie) = cookie_header {
            builder = builder.header(COOKIE, cookie);
        }
        let body = if let Some(json_body) = payload {
            builder = builder.header(CONTENT_TYPE, "application/json");
            Body::from(serde_json::to_vec(&json_body)?)
        } else {
            Body::empty()
        };
        let response = app.clone().oneshot(builder.body(body)?).await?;
        let status = response.status();
        let bytes = to_bytes(response.into_body(), usize::MAX).await?;
        let body = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes)?
        };
        Ok((status, body))
    }

    async fn send(
        path: &str,
        cookie_header: Option<&str>,
        auth: JwtAuth,
    ) -> Result<(StatusCode, Value), Box<dyn Error + Send + Sync>> {
        let app = test_router(auth, None)?;
        request_api(&app, Method::GET, path, cookie_header, None).await
    }

    #[tokio::test]
    async fn public_health_route_allows_unauthenticated_and_invalid_cookie_requests() -> TestResult
    {
        let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;

        for cookie in [None, Some("session=not-a-jwt")] {
            let (status, body) = send("/health", cookie, auth.clone()).await?;
            assert_eq!(status, StatusCode::OK, "cookie={cookie:?}");
            assert_eq!(body, json!({ "status": "ok" }), "cookie={cookie:?}");
        }

        Ok(())
    }

    #[tokio::test]
    async fn protected_route_rejects_missing_invalid_and_expired_cookies() -> TestResult {
        let secret = "0123456789abcdef0123456789abcdef";
        let auth = JwtAuth::new(secret, "session")?;
        let now = now_secs()?;

        let valid_claims = Claims {
            sub: "user-42".into(),
            exp: now + 300,
        };
        let wrong_secret = sign(
            &valid_claims,
            "fedcba9876543210fedcba9876543210",
            Algorithm::HS256,
        )?;
        let wrong_algorithm = sign(&valid_claims, secret, Algorithm::HS512)?;
        let expired = sign(
            &Claims {
                sub: "user-42".into(),
                exp: now - 10,
            },
            secret,
            Algorithm::HS256,
        )?;
        let blank_subject = sign(
            &Claims {
                sub: "   ".into(),
                exp: now + 300,
            },
            secret,
            Algorithm::HS256,
        )?;
        let oauth_state_token = auth
            .oauth_state_cookie("linkedin", "nonce-123", "/dashboard", now)?
            .value()
            .to_string();

        let cases: [(&str, Option<String>); 8] = [
            ("missing cookie", None),
            ("unrelated cookie", Some("other=value".into())),
            ("malformed jwt", Some("session=not.a.jwt".into())),
            ("wrong secret", Some(format!("session={wrong_secret}"))),
            (
                "wrong algorithm",
                Some(format!("session={wrong_algorithm}")),
            ),
            ("expired token", Some(format!("session={expired}"))),
            ("blank subject", Some(format!("session={blank_subject}"))),
            (
                "oauth state jwt used as session",
                Some(format!("session={oauth_state_token}")),
            ),
        ];

        for (label, cookie) in cases {
            let (status, _) = send("/me", cookie.as_deref(), auth.clone()).await?;
            assert_eq!(status, StatusCode::UNAUTHORIZED, "case={label}");
        }

        Ok(())
    }

    #[tokio::test]
    async fn protected_route_accepts_valid_jwt_cookie() -> TestResult {
        let secret = "0123456789abcdef0123456789abcdef";
        let auth = JwtAuth::new(secret, "session")?;
        let claims = Claims {
            sub: "user-42".into(),
            exp: now_secs()? + 300,
        };
        let token = sign(&claims, secret, Algorithm::HS256)?;
        let header = format!("theme=dark; session={token}; other=1");

        let (status, body) = send("/me", Some(&header), auth).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, json!({ "sub": "user-42" }));

        Ok(())
    }

    #[tokio::test]
    async fn jobs_route_requires_auth_paginates_filters_and_serves_stats() -> TestResult {
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let now = Utc::now();
                let entries = vec![
                    NewJob {
                        provider: "ashby".into(),
                        company_slug: "acme".into(),
                        company_name: Some("Acme".into()),
                        external_id: "job-1".into(),
                        title: "Oldest Rust Role".into(),
                        location: Some("Berlin, Germany".into()),
                        is_remote: Some(false),
                        workplace_type: Some("OnSite".into()),
                        department: Some("Platform".into()),
                        published_at: Some(now - TimeDelta::days(10)),
                        updated_at: None,
                        url: "https://jobs.ashbyhq.com/acme/job-1".into(),
                        apply_url: Some("https://jobs.ashbyhq.com/acme/job-1/apply".into()),
                        description: Some("## Oldest\n\nWrite async Rust services.".into()),
                    },
                    NewJob {
                        provider: "ashby".into(),
                        company_slug: "acme".into(),
                        company_name: Some("Acme".into()),
                        external_id: "job-2".into(),
                        title: "Frontend Engineer".into(),
                        location: Some("London, UK".into()),
                        is_remote: Some(true),
                        workplace_type: Some("Remote".into()),
                        department: Some("Product".into()),
                        published_at: Some(now - TimeDelta::hours(4)),
                        updated_at: None,
                        url: "https://jobs.ashbyhq.com/acme/job-2".into(),
                        apply_url: Some("https://jobs.ashbyhq.com/acme/job-2/apply".into()),
                        description: Some("## Middle\n\nTypeScript and React interfaces.".into()),
                    },
                    NewJob {
                        provider: "lever".into(),
                        company_slug: "beta".into(),
                        company_name: Some("Beta Corp".into()),
                        external_id: "job-3".into(),
                        title: "Staff Systems Engineer".into(),
                        location: Some("Berlin, Germany".into()),
                        is_remote: Some(true),
                        workplace_type: Some("Hybrid".into()),
                        department: Some("Core".into()),
                        published_at: Some(now - TimeDelta::hours(2)),
                        updated_at: None,
                        url: "https://jobs.lever.co/beta/job-3".into(),
                        apply_url: Some("https://jobs.lever.co/beta/job-3/apply".into()),
                        description: Some(
                            "## Newest\n\nBuild **fast** Rust distributed systems.".into(),
                        ),
                    },
                ];
                Job::upsert_many(&mut conn, &entries).await?;
                JobCatalogStats::refresh(&mut conn).await?;
                drop(conn);

                let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
                let cookie = format!(
                    "session={}",
                    auth.session_cookie("user-42", now_secs()?)?.value()
                );
                let app = router_with_storage(auth, storage, None)?;

                let (status, _) = request_api(&app, Method::GET, "/jobs", None, None).await?;
                assert_eq!(status, StatusCode::UNAUTHORIZED);
                let (status, _) = request_api(&app, Method::GET, "/jobs/stats", None, None).await?;
                assert_eq!(status, StatusCode::UNAUTHORIZED);

                for bad_path in [
                    "/jobs?limit=0",
                    "/jobs?limit=101",
                    "/jobs?cursor=not-a-valid-cursor",
                    "/jobs?published_within_hours=0",
                    "/jobs?published_after=not-a-date",
                    "/jobs?published_within_hours=24&published_after=2026-01-01",
                    "/jobs/stats?company_limit=0",
                ] {
                    let (status, _) =
                        request_api(&app, Method::GET, bad_path, Some(&cookie), None).await?;
                    assert_eq!(status, StatusCode::BAD_REQUEST, "path={bad_path}");
                }

                // Latest-first pagination
                let (status, page1) =
                    request_api(&app, Method::GET, "/jobs?limit=2", Some(&cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                let items1 = page1["items"].as_array().ok_or("items not array")?;
                assert_eq!(items1.len(), 2);
                assert_eq!(items1[0]["title"], "Staff Systems Engineer");
                assert_eq!(items1[1]["title"], "Frontend Engineer");
                let next_cursor = page1["next_cursor"]
                    .as_str()
                    .ok_or("expected next_cursor on page 1")?;

                let (status, page2) = request_api(
                    &app,
                    Method::GET,
                    &format!("/jobs?limit=2&cursor={next_cursor}"),
                    Some(&cookie),
                    None,
                )
                .await?;
                assert_eq!(status, StatusCode::OK);
                let items2 = page2["items"].as_array().ok_or("items2 not array")?;
                assert_eq!(items2.len(), 1);
                assert_eq!(items2[0]["title"], "Oldest Rust Role");
                assert!(page2["next_cursor"].is_null());

                // Full-text search across title and description (latest-first)
                let (status, rust_jobs) =
                    request_api(&app, Method::GET, "/jobs?q=rust", Some(&cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                let rust_items = rust_jobs["items"]
                    .as_array()
                    .ok_or("rust items not array")?;
                assert_eq!(rust_items.len(), 2);
                assert_eq!(rust_items[0]["title"], "Staff Systems Engineer");
                assert_eq!(rust_items[1]["title"], "Oldest Rust Role");

                // Combined FTS + location + relative freshness
                let (status, recent_berlin) = request_api(
                    &app,
                    Method::GET,
                    "/jobs?q=rust&location=berlin&published_within_hours=24",
                    Some(&cookie),
                    None,
                )
                .await?;
                assert_eq!(status, StatusCode::OK);
                let recent_items = recent_berlin["items"]
                    .as_array()
                    .ok_or("recent items not array")?;
                assert_eq!(recent_items.len(), 1);
                assert_eq!(recent_items[0]["title"], "Staff Systems Engineer");

                // Absolute published_after date + company + remote
                let cutoff_date = (now - TimeDelta::days(2)).format("%Y-%m-%d");
                let (status, filtered) = request_api(
                    &app,
                    Method::GET,
                    &format!("/jobs?company=acme&remote=true&published_after={cutoff_date}"),
                    Some(&cookie),
                    None,
                )
                .await?;
                assert_eq!(status, StatusCode::OK);
                let filtered_items = filtered["items"]
                    .as_array()
                    .ok_or("filtered items not array")?;
                assert_eq!(filtered_items.len(), 1);
                assert_eq!(filtered_items[0]["title"], "Frontend Engineer");

                // Catalog stats & companies from DB
                let (status, stats) =
                    request_api(&app, Method::GET, "/jobs/stats", Some(&cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(stats["total_jobs"], 3);
                assert_eq!(stats["remote_jobs"], 2);
                let companies = stats["companies"].as_array().ok_or("companies not array")?;
                assert_eq!(companies.len(), 2);
                assert_eq!(companies[0]["slug"], "acme");
                assert_eq!(companies[0]["job_count"], 2);
                assert_eq!(companies[1]["slug"], "beta");
                assert_eq!(companies[1]["job_count"], 1);

                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn saved_searches_crud_is_user_scoped_and_validated() -> TestResult {
        TestDatabase::from_env()?
            .run(|storage| async move {
                let mut conn = storage.connection().await?;
                let alice_id = seed_user(&mut conn, "Alice", "alice@example.com").await?;
                let bob_id = seed_user(&mut conn, "Bob", "bob@example.com").await?;
                drop(conn);

                let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
                let alice_cookie = format!(
                    "session={}",
                    auth.session_cookie(&alice_id.to_string(), now_secs()?)?
                        .value()
                );
                let bob_cookie = format!(
                    "session={}",
                    auth.session_cookie(&bob_id.to_string(), now_secs()?)?
                        .value()
                );
                let app = router_with_storage(auth, storage, None)?;

                // Auth required
                let (status, _) = request_api(&app, Method::GET, "/searches", None, None).await?;
                assert_eq!(status, StatusCode::UNAUTHORIZED);

                // Validation errors
                let (status, _) = request_api(
                    &app,
                    Method::POST,
                    "/searches",
                    Some(&alice_cookie),
                    Some(json!({ "name": "   " })),
                )
                .await?;
                assert_eq!(status, StatusCode::BAD_REQUEST);

                let (status, _) = request_api(
                    &app,
                    Method::POST,
                    "/searches",
                    Some(&alice_cookie),
                    Some(json!({
                        "name": "Conflicting dates",
                        "published_within_hours": 24,
                        "published_after": "2026-01-01"
                    })),
                )
                .await?;
                assert_eq!(status, StatusCode::BAD_REQUEST);

                // Create with relative freshness
                let (status, created) = request_api(
                    &app,
                    Method::POST,
                    "/searches",
                    Some(&alice_cookie),
                    Some(json!({
                        "name": "Rust EU",
                        "keywords": "rust systems",
                        "location": "Berlin",
                        "published_within_hours": 168
                    })),
                )
                .await?;
                assert_eq!(status, StatusCode::CREATED);
                let search_id = created["id"].as_str().ok_or("missing created search id")?;
                assert_eq!(created["name"], "Rust EU");
                assert_eq!(created["keywords"], "rust systems");
                assert_eq!(created["location"], "Berlin");
                assert_eq!(created["published_within_hours"], 168);
                assert!(created["published_after"].is_null());

                // List returns Alice's search, not Bob's
                let (status, alice_list) =
                    request_api(&app, Method::GET, "/searches", Some(&alice_cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(alice_list["items"].as_array().map(Vec::len), Some(1));

                let (status, bob_list) =
                    request_api(&app, Method::GET, "/searches", Some(&bob_cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(bob_list["items"].as_array().map(Vec::len), Some(0));

                // Bob cannot update or delete Alice's search
                let (status, _) = request_api(
                    &app,
                    Method::PATCH,
                    &format!("/searches/{search_id}"),
                    Some(&bob_cookie),
                    Some(json!({ "name": "Hijack" })),
                )
                .await?;
                assert_eq!(status, StatusCode::NOT_FOUND);

                let (status, _) = request_api(
                    &app,
                    Method::DELETE,
                    &format!("/searches/{search_id}"),
                    Some(&bob_cookie),
                    None,
                )
                .await?;
                assert_eq!(status, StatusCode::NOT_FOUND);

                // Alice updates to custom start date (clears published_within_hours)
                let (status, updated) = request_api(
                    &app,
                    Method::PATCH,
                    &format!("/searches/{search_id}"),
                    Some(&alice_cookie),
                    Some(json!({
                        "name": "Rust Remote 2026",
                        "keywords": "rust",
                        "location": "Remote",
                        "published_after": "2026-11-01"
                    })),
                )
                .await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(updated["name"], "Rust Remote 2026");
                assert!(updated["published_within_hours"].is_null());
                assert_eq!(updated["published_after"], "2026-11-01T00:00:00.000Z");

                // Alice deletes the search
                let (status, _) = request_api(
                    &app,
                    Method::DELETE,
                    &format!("/searches/{search_id}"),
                    Some(&alice_cookie),
                    None,
                )
                .await?;
                assert_eq!(status, StatusCode::NO_CONTENT);

                let (status, empty_list) =
                    request_api(&app, Method::GET, "/searches", Some(&alice_cookie), None).await?;
                assert_eq!(status, StatusCode::OK);
                assert_eq!(empty_list["items"].as_array().map(Vec::len), Some(0));

                Ok(())
            })
            .await
    }

    #[tokio::test]
    async fn logout_clears_session_cookie() -> TestResult {
        let auth =
            JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?.with_secure_cookies(true);
        let request = Request::builder()
            .method(Method::POST)
            .uri("/auth/logout")
            .body(Body::empty())?;
        let response = test_router(auth, None)?.oneshot(request).await?;
        assert_eq!(response.status(), StatusCode::NO_CONTENT);
        let set_cookie = response
            .headers()
            .get(SET_COOKIE)
            .ok_or("missing Set-Cookie header")?
            .to_str()?;
        assert!(set_cookie.contains("session=;"), "{set_cookie}");
        assert!(set_cookie.contains("Max-Age=0"), "{set_cookie}");
        assert!(set_cookie.contains("HttpOnly"), "{set_cookie}");
        assert!(set_cookie.contains("Secure"), "{set_cookie}");
        Ok(())
    }

    #[tokio::test]
    async fn origin_secret_protects_api_while_allowing_health_probes() -> TestResult {
        let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;
        let app = test_router(auth, Some("edge-secret".into()))?;

        let cases = [
            (Method::GET, "/health", None, StatusCode::OK),
            (Method::POST, "/health", None, StatusCode::FORBIDDEN),
            (Method::GET, "/unknown-path", None, StatusCode::FORBIDDEN),
            (
                Method::GET,
                "/unknown-path",
                Some("wrong"),
                StatusCode::FORBIDDEN,
            ),
            (Method::POST, "/auth/logout", None, StatusCode::FORBIDDEN),
            (
                Method::POST,
                "/auth/logout",
                Some("wrong"),
                StatusCode::FORBIDDEN,
            ),
        ];
        for (method, path, secret, expected) in cases {
            let mut req = Request::builder().method(method.clone()).uri(path);
            if let Some(value) = secret {
                req = req.header("x-origin-secret", value);
            }
            let response = app.clone().oneshot(req.body(Body::empty())?).await?;
            assert_eq!(
                response.status(),
                expected,
                "{method} {path} secret={secret:?}"
            );
        }

        let valid = app
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/auth/logout")
                    .header("x-origin-secret", "edge-secret")
                    .body(Body::empty())?,
            )
            .await?;
        assert_eq!(valid.status(), StatusCode::NO_CONTENT);
        assert_eq!(
            valid.headers().get(CACHE_CONTROL),
            Some(&"no-store".parse()?)
        );
        assert_eq!(valid.headers().get(PRAGMA), Some(&"no-cache".parse()?));
        Ok(())
    }
}
