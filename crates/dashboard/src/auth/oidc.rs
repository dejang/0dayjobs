use std::{sync::Arc, time::Duration};

use reqwest::{StatusCode, header::CONTENT_TYPE, redirect::Policy};
use serde::Deserialize;
use thiserror::Error;
use url::{Url, form_urlencoded};

use crate::error::ConfigError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OAuthProvider {
    LinkedIn,
    Google,
}

impl OAuthProvider {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::LinkedIn => "linkedin",
            Self::Google => "google",
        }
    }
}

#[derive(Debug, Clone)]
pub struct OidcConfig {
    provider: OAuthProvider,
    client_id: String,
    client_secret: String,
    public_origin: Url,
    authorize_url: Url,
    token_url: Url,
    userinfo_url: Url,
    prompt: Option<String>,
}

impl OidcConfig {
    pub fn linkedin(
        client_id: impl Into<String>,
        client_secret: impl Into<String>,
        public_origin: Url,
    ) -> Result<Self, ConfigError> {
        Ok(Self {
            provider: OAuthProvider::LinkedIn,
            client_id: client_id.into(),
            client_secret: client_secret.into(),
            public_origin,
            authorize_url: Url::parse("https://www.linkedin.com/oauth/v2/authorization")?,
            token_url: Url::parse("https://www.linkedin.com/oauth/v2/accessToken")?,
            userinfo_url: Url::parse("https://api.linkedin.com/v2/userinfo")?,
            prompt: None,
        })
    }

    pub fn google(
        client_id: impl Into<String>,
        client_secret: impl Into<String>,
        public_origin: Url,
    ) -> Result<Self, ConfigError> {
        Ok(Self {
            provider: OAuthProvider::Google,
            client_id: client_id.into(),
            client_secret: client_secret.into(),
            public_origin,
            authorize_url: Url::parse("https://accounts.google.com/o/oauth2/v2/auth")?,
            token_url: Url::parse("https://oauth2.googleapis.com/token")?,
            userinfo_url: Url::parse("https://openidconnect.googleapis.com/v1/userinfo")?,
            prompt: Some("select_account".into()),
        })
    }

    pub fn with_endpoints(mut self, authorize_url: Url, token_url: Url, userinfo_url: Url) -> Self {
        self.authorize_url = authorize_url;
        self.token_url = token_url;
        self.userinfo_url = userinfo_url;
        self
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OidcProfile {
    pub subject: String,
    pub fname: String,
    pub lname: Option<String>,
    pub email: String,
    pub email_verified: bool,
    pub picture: Option<String>,
}

#[derive(Error, Debug)]
pub enum OidcError {
    #[error("oauth request failed")]
    Http(#[from] reqwest::Error),
    #[error("{provider} token endpoint returned status {status}")]
    TokenRejected {
        provider: &'static str,
        status: StatusCode,
    },
    #[error("{provider} userinfo endpoint returned status {status}")]
    UserInfoRejected {
        provider: &'static str,
        status: StatusCode,
    },
    #[error("{provider} profile is missing required field: {field}")]
    InvalidProfile {
        provider: &'static str,
        field: &'static str,
    },
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
}

#[derive(Deserialize)]
struct UserInfoResponse {
    sub: Option<String>,
    given_name: Option<String>,
    family_name: Option<String>,
    name: Option<String>,
    email: Option<String>,
    #[serde(default)]
    email_verified: bool,
    picture: Option<String>,
}

#[derive(Clone)]
pub struct OidcClient {
    http: reqwest::Client,
    config: Arc<OidcConfig>,
}

impl OidcClient {
    pub fn new(config: OidcConfig) -> Result<Self, OidcError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(Policy::none())
            .build()?;
        Ok(Self {
            http,
            config: Arc::new(config),
        })
    }

    pub fn provider(&self) -> OAuthProvider {
        self.config.provider
    }

    pub fn redirect_uri(&self) -> String {
        let origin = self.config.public_origin.as_str().trim_end_matches('/');
        format!(
            "{origin}/api/auth/{}/callback",
            self.config.provider.as_str()
        )
    }

    pub fn authorization_url(&self, state: &str) -> Url {
        let mut url = self.config.authorize_url.clone();
        let redirect_uri = self.redirect_uri();
        {
            let mut query = url.query_pairs_mut();
            query
                .append_pair("response_type", "code")
                .append_pair("client_id", &self.config.client_id)
                .append_pair("redirect_uri", &redirect_uri)
                .append_pair("state", state)
                .append_pair("scope", "openid profile email");
            if let Some(prompt) = self.config.prompt.as_deref() {
                query.append_pair("prompt", prompt);
            }
        }
        url
    }

    pub async fn exchange_code(&self, code: &str) -> Result<String, OidcError> {
        let provider = self.config.provider.as_str();
        let redirect_uri = self.redirect_uri();
        let body = form_urlencoded::Serializer::new(String::new())
            .append_pair("grant_type", "authorization_code")
            .append_pair("code", code)
            .append_pair("redirect_uri", &redirect_uri)
            .append_pair("client_id", &self.config.client_id)
            .append_pair("client_secret", &self.config.client_secret)
            .finish();

        let response = self
            .http
            .post(self.config.token_url.clone())
            .header(CONTENT_TYPE, "application/x-www-form-urlencoded")
            .body(body)
            .send()
            .await?;

        if !response.status().is_success() {
            return Err(OidcError::TokenRejected {
                provider,
                status: response.status(),
            });
        }

        let payload: TokenResponse = response.json().await?;
        let token = payload.access_token.trim();
        if token.is_empty() {
            return Err(OidcError::InvalidProfile {
                provider,
                field: "access_token",
            });
        }
        Ok(token.to_string())
    }

    pub async fn fetch_profile(&self, access_token: &str) -> Result<OidcProfile, OidcError> {
        let provider = self.config.provider.as_str();
        let response = self
            .http
            .get(self.config.userinfo_url.clone())
            .bearer_auth(access_token)
            .send()
            .await?;

        if !response.status().is_success() {
            return Err(OidcError::UserInfoRejected {
                provider,
                status: response.status(),
            });
        }

        let info: UserInfoResponse = response.json().await?;
        let subject = non_empty(info.sub.as_deref())
            .ok_or(OidcError::InvalidProfile {
                provider,
                field: "sub",
            })?
            .to_string();
        let email = non_empty(info.email.as_deref())
            .ok_or(OidcError::InvalidProfile {
                provider,
                field: "email",
            })?
            .to_string();
        let fname = non_empty(info.given_name.as_deref())
            .or_else(|| non_empty(info.name.as_deref()))
            .or_else(|| email.split('@').next().filter(|value| !value.is_empty()))
            .unwrap_or("User")
            .to_string();
        let lname = non_empty(info.family_name.as_deref()).map(ToString::to_string);
        let picture = non_empty(info.picture.as_deref())
            .and_then(|raw| Url::parse(raw).ok())
            .filter(|url| url.scheme() == "https" && url.host_str().is_some())
            .map(|url| url.to_string());

        Ok(OidcProfile {
            subject,
            fname,
            lname,
            email,
            email_verified: info.email_verified,
            picture,
        })
    }
}

fn non_empty(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|s| !s.is_empty())
}
