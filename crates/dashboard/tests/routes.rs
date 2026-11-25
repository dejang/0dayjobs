#[cfg(test)]
mod tests {
    use std::{
        collections::HashMap,
        error::Error,
        time::{SystemTime, UNIX_EPOCH},
    };

    use axum::{
        body::{Body, to_bytes},
        http::{Request, StatusCode, header::COOKIE},
    };
    use dashboard::{Claims, ConfigError, JwtAuth, ServerConfig, router};
    use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
    use serde_json::{Value, json};
    use tower::ServiceExt;

    fn now_secs() -> Result<u64, Box<dyn Error>> {
        Ok(SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs())
    }

    fn sign(claims: &Claims, secret: &str, algorithm: Algorithm) -> Result<String, Box<dyn Error>> {
        let key = EncodingKey::from_secret(secret.as_bytes())?;
        Ok(encode(&Header::new(algorithm), claims, &key)?)
    }

    async fn send(
        path: &str,
        cookie_header: Option<&str>,
        auth: JwtAuth,
    ) -> Result<(StatusCode, Value), Box<dyn Error>> {
        let mut builder = Request::builder().method("GET").uri(path);
        if let Some(cookie) = cookie_header {
            builder = builder.header(COOKIE, cookie);
        }
        let response = router(auth).oneshot(builder.body(Body::empty())?).await?;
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

        let cases: [(&str, Option<String>); 7] = [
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

        let short = HashMap::from([("JWT_SECRET", "too-short")]);
        let outcome = ServerConfig::from_variables(|k| short.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::SecretTooShort { min_bytes: 32 })),
            "{outcome:?}"
        );

        let bad_bind =
            HashMap::from([("JWT_SECRET", secret), ("DASHBOARD_BIND", "not-an-address")]);
        let outcome = ServerConfig::from_variables(|k| bad_bind.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::InvalidBindAddress(_))),
            "{outcome:?}"
        );

        let blank_cookie = HashMap::from([("JWT_SECRET", secret), ("JWT_COOKIE_NAME", "   ")]);
        let outcome =
            ServerConfig::from_variables(|k| blank_cookie.get(k).map(|v| (*v).to_string()));
        assert!(
            matches!(outcome, Err(ConfigError::EmptyCookieName)),
            "{outcome:?}"
        );

        let valid = HashMap::from([
            ("JWT_SECRET", secret),
            ("DASHBOARD_BIND", "0.0.0.0:8080"),
            ("JWT_COOKIE_NAME", "auth_token"),
        ]);
        let config = ServerConfig::from_variables(|k| valid.get(k).map(|v| (*v).to_string()))?;
        assert_eq!(config.bind().to_string(), "0.0.0.0:8080");
        assert!(config.auth().is_ok());

        Ok(())
    }
}
