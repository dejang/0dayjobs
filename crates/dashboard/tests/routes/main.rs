#[cfg(test)]
mod jobs;
#[cfg(test)]
mod support;

use axum::{
    body::Body,
    http::{
        Method, Request, StatusCode,
        header::{CACHE_CONTROL, PRAGMA, SET_COOKIE},
    },
};
use dashboard::{Claims, JwtAuth};
use jsonwebtoken::Algorithm;
use serde_json::json;
use storage_testing::{TestDatabase, TestResult, seed_user};
use tower::ServiceExt;

use support::{now_secs, request_api, router_with_storage, send, sign, test_router};

#[tokio::test]
async fn public_health_route_allows_unauthenticated_and_invalid_cookie_requests() -> TestResult {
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
