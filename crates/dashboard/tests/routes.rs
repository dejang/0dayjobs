#[cfg(test)]
mod tests {
    use std::{
        collections::HashMap,
        error::Error,
        time::{SystemTime, UNIX_EPOCH},
    };

    use axum::{
        body::{Body, to_bytes},
        http::{
            Method, Request, StatusCode,
            header::{COOKIE, SET_COOKIE},
        },
    };
    use dashboard::{
        Claims, ConfigError, JwtAuth, OAuthClients, OidcClient, OidcConfig, ServerConfig, router,
    };
    use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
    use serde_json::{Value, json};
    use storage::StorageBuilder;
    use tower::ServiceExt;
    use url::Url;

    fn now_secs() -> Result<u64, Box<dyn Error>> {
        Ok(SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs())
    }

    fn sign(claims: &Claims, secret: &str, algorithm: Algorithm) -> Result<String, Box<dyn Error>> {
        let key = EncodingKey::from_secret(secret.as_bytes())?;
        Ok(encode(&Header::new(algorithm), claims, &key)?)
    }

    fn test_router(auth: JwtAuth) -> Result<axum::Router, Box<dyn Error>> {
        let origin = Url::parse("http://localhost:5174")?;
        let clients = OAuthClients {
            linkedin: OidcClient::new(OidcConfig::linkedin("cid", "csec", origin.clone())?)?,
            google: OidcClient::new(OidcConfig::google("gcid", "gcsec", origin)?)?,
        };
        let storage =
            StorageBuilder::new("postgres://user:pass@127.0.0.1:5433/unused?sslmode=disable")
                .build()?;
        Ok(router(auth, clients, storage))
    }

    async fn send(
        path: &str,
        cookie_header: Option<&str>,
        auth: JwtAuth,
    ) -> Result<(StatusCode, Value), Box<dyn Error>> {
        let mut builder = Request::builder().method(Method::GET).uri(path);
        if let Some(cookie) = cookie_header {
            builder = builder.header(COOKIE, cookie);
        }
        let response = test_router(auth)?
            .oneshot(builder.body(Body::empty())?)
            .await?;
        let status = response.status();
        let bytes = to_bytes(response.into_body(), usize::MAX).await?;
        let body = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes)?
        };
        Ok((status, body))
    }

    #[tokio::test]
    async fn public_health_route_allows_unauthenticated_and_invalid_cookie_requests()
    -> Result<(), Box<dyn Error>> {
        let auth = JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?;

        for cookie in [None, Some("session=not-a-jwt")] {
            let (status, body) = send("/health", cookie, auth.clone()).await?;
            assert_eq!(status, StatusCode::OK, "cookie={cookie:?}");
            assert_eq!(body, json!({ "status": "ok" }), "cookie={cookie:?}");
        }

        Ok(())
    }

    #[tokio::test]
    async fn protected_route_rejects_missing_invalid_and_expired_cookies()
    -> Result<(), Box<dyn Error>> {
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
    async fn protected_route_accepts_valid_jwt_cookie() -> Result<(), Box<dyn Error>> {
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
    async fn logout_clears_session_cookie() -> Result<(), Box<dyn Error>> {
        let auth =
            JwtAuth::new("0123456789abcdef0123456789abcdef", "session")?.with_secure_cookies(true);
        let request = Request::builder()
            .method(Method::POST)
            .uri("/auth/logout")
            .body(Body::empty())?;
        let response = test_router(auth)?.oneshot(request).await?;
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

    #[test]
    fn config_from_variables_validates_required_and_optional_settings() -> Result<(), Box<dyn Error>>
    {
        let secret = "0123456789abcdef0123456789abcdef";

        let empty: HashMap<&str, &str> = HashMap::new();
        let outcome = ServerConfig::from_variables(|k| empty.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "JWT_SECRET"),
            "{outcome:?}"
        );

        let missing_linkedin = HashMap::from([("JWT_SECRET", secret)]);
        let outcome =
            ServerConfig::from_variables(|k| missing_linkedin.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "LINKED_IN_APP_CLIENT_ID"),
            "{outcome:?}"
        );

        let missing_google = HashMap::from([
            ("JWT_SECRET", secret),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
        ]);
        let outcome =
            ServerConfig::from_variables(|k| missing_google.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "GOOGLE_CLIENT_ID"),
            "{outcome:?}"
        );

        let missing_google_secret = HashMap::from([
            ("JWT_SECRET", secret),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
        ]);
        let outcome = ServerConfig::from_variables(|k| {
            missing_google_secret.get(k).map(|v| (*v).to_string())
        });
        assert!(
            matches!(outcome, Err(ConfigError::NotSet(ref name)) if name == "GOOGLE_CLIENT_SECRET"),
            "{outcome:?}"
        );

        let short = HashMap::from([
            ("JWT_SECRET", "too-short"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| short.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::SecretTooShort { min_bytes: 32 })),
            "{outcome:?}"
        );

        let bad_ttl = HashMap::from([
            ("JWT_SECRET", secret),
            ("JWT_TTL_SECS", "0"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| bad_ttl.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::InvalidJwtTtl)),
            "{outcome:?}"
        );

        let bad_origin = HashMap::from([
            ("JWT_SECRET", secret),
            ("PUBLIC_ORIGIN", "https://example.com/with-path"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let outcome = ServerConfig::from_variables(|k| bad_origin.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::InvalidPublicOrigin(_))),
            "{outcome:?}"
        );

        let valid = HashMap::from([
            ("JWT_SECRET", secret),
            ("DASHBOARD_BIND", "0.0.0.0:8080"),
            ("JWT_COOKIE_NAME", "auth_token"),
            ("JWT_TTL_SECS", "3600"),
            ("PUBLIC_ORIGIN", "https://app.zerodayjobs.dev"),
            ("LINKED_IN_APP_CLIENT_ID", "cid"),
            ("LINKED_IN_APP_SECRET", "csec"),
            ("GOOGLE_CLIENT_ID", "gcid"),
            ("GOOGLE_CLIENT_SECRET", "gcsec"),
        ]);
        let config = ServerConfig::from_variables(|k| valid.get(k).map(|v| (*v).to_string()))?;
        assert_eq!(config.bind().to_string(), "0.0.0.0:8080");
        assert_eq!(
            config.public_origin().as_str(),
            "https://app.zerodayjobs.dev/"
        );
        let auth = config.auth()?;
        let cookie = auth.session_cookie("user-1", 1000)?;
        assert_eq!(cookie.secure(), Some(true));

        let linkedin = OidcClient::new(config.linkedin()?)?;
        let linkedin_url = linkedin.authorization_url("state-ln");
        assert_eq!(
            linkedin.redirect_uri(),
            "https://app.zerodayjobs.dev/auth/linkedin/callback"
        );
        assert!(
            !linkedin_url.query_pairs().any(|(k, _)| k == "prompt"),
            "{linkedin_url}"
        );

        let google = OidcClient::new(config.google()?)?;
        let google_url = google.authorization_url("state-g");
        assert_eq!(
            google.redirect_uri(),
            "https://app.zerodayjobs.dev/auth/google/callback"
        );
        assert!(
            google_url
                .query_pairs()
                .any(|(k, v)| k == "prompt" && v == "select_account"),
            "{google_url}"
        );

        Ok(())
    }
}
