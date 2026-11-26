use std::{sync::Arc, time::Duration};

use reqwest::{StatusCode, header::CONTENT_TYPE, redirect::Policy};
use serde::Deserialize;
use thiserror::Error;
use url::{Url, form_urlencoded};

use crate::error::ConfigError;

#[derive(Debug, Clone)]
pub struct LinkedInConfig {
    client_id: String,
    client_secret: String,
    public_origin: Url,
    authorize_url: Url,
    token_url: Url,
    userinfo_url: Url,
}

impl LinkedInConfig {
    pub fn new(
        client_id: impl Into<String>,
        client_secret: impl Into<String>,
        public_origin: Url,
    ) -> Result<Self, ConfigError> {
        Ok(Self {
            client_id: client_id.into(),
            client_secret: client_secret.into(),
            public_origin,
            authorize_url: Url::parse("https://www.linkedin.com/oauth/v2/authorization")?,
            token_url: Url::parse("https://www.linkedin.com/oauth/v2/accessToken")?,
            userinfo_url: Url::parse("https://api.linkedin.com/v2/userinfo")?,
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
pub struct LinkedInProfile {
    pub subject: String,
    pub fname: String,
    pub lname: Option<String>,
    pub email: String,
    pub email_verified: bool,
    pub picture: Option<String>,
}

#[derive(Error, Debug)]
pub enum LinkedInError {
    #[error("linkedin request failed")]
    Http(#[from] reqwest::Error),
    #[error("linkedin token endpoint returned status {0}")]
    TokenRejected(StatusCode),
    #[error("linkedin userinfo endpoint returned status {0}")]
    UserInfoRejected(StatusCode),
    #[error("linkedin profile is missing required field: {0}")]
    InvalidProfile(&'static str),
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
pub struct LinkedInClient {
    http: reqwest::Client,
    config: Arc<LinkedInConfig>,
}

impl LinkedInClient {
    pub fn new(config: LinkedInConfig) -> Result<Self, LinkedInError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(Policy::none())
            .build()?;
        Ok(Self {
            http,
            config: Arc::new(config),
        })
    }

    pub fn redirect_uri(&self) -> String {
        let origin = self.config.public_origin.as_str().trim_end_matches('/');
        format!("{origin}/auth/linkedin/callback")
    }

    pub fn authorization_url(&self, state: &str) -> Url {
        let mut url = self.config.authorize_url.clone();
        let redirect_uri = self.redirect_uri();
        url.query_pairs_mut()
            .append_pair("response_type", "code")
            .append_pair("client_id", &self.config.client_id)
            .append_pair("redirect_uri", &redirect_uri)
            .append_pair("state", state)
            .append_pair("scope", "openid profile email");
        url
    }

    pub async fn exchange_code(&self, code: &str) -> Result<String, LinkedInError> {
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
            return Err(LinkedInError::TokenRejected(response.status()));
        }

        let payload: TokenResponse = response.json().await?;
        let token = payload.access_token.trim();
        if token.is_empty() {
            return Err(LinkedInError::InvalidProfile("access_token"));
        }
        Ok(token.to_string())
    }

    pub async fn fetch_profile(
        &self,
        access_token: &str,
    ) -> Result<LinkedInProfile, LinkedInError> {
        let response = self
            .http
            .get(self.config.userinfo_url.clone())
            .bearer_auth(access_token)
            .send()
            .await?;

        if !response.status().is_success() {
            return Err(LinkedInError::UserInfoRejected(response.status()));
        }

        let info: UserInfoResponse = response.json().await?;
        let subject = info
            .sub
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or(LinkedInError::InvalidProfile("sub"))?
            .to_string();
        let email = info
            .email
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or(LinkedInError::InvalidProfile("email"))?
            .to_string();
        let fname = info
            .given_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .or_else(|| {
                info.name
                    .as_deref()
                    .map(str::trim)
                    .filter(|value| !value.is_empty())
            })
            .or_else(|| email.split('@').next().filter(|value| !value.is_empty()))
            .unwrap_or("User")
            .to_string();
        let lname = info
            .family_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToString::to_string);
        let picture = info
            .picture
            .as_deref()
            .map(str::trim)
            .and_then(|raw| Url::parse(raw).ok())
            .filter(|url| url.scheme() == "https" && url.host_str().is_some())
            .map(|url| url.to_string());

        Ok(LinkedInProfile {
            subject,
            fname,
            lname,
            email,
            email_verified: info.email_verified,
            picture,
        })
    }
}
