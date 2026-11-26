use std::time::{SystemTime, UNIX_EPOCH};

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Redirect, Response},
};
use axum_extra::extract::CookieJar;
use serde::{Deserialize, Serialize};
use tracing::{debug, error, warn};
use uuid::Uuid;

use super::{
    accounts::AccountService,
    jwt::{Claims, JwtAuth},
    linkedin::LinkedInClient,
};

#[derive(Deserialize)]
pub struct StartQuery {
    pub to: Option<String>,
}

#[derive(Deserialize)]
pub struct CallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}

#[derive(Serialize)]
struct SessionResponse {
    id: Uuid,
    name: String,
    email: String,
    picture: Option<String>,
}

#[derive(Clone)]
pub struct OAuthHandlers {
    auth: JwtAuth,
    linkedin: LinkedInClient,
    accounts: AccountService,
}

impl OAuthHandlers {
    pub fn new(auth: JwtAuth, linkedin: LinkedInClient, accounts: AccountService) -> Self {
        Self {
            auth,
            linkedin,
            accounts,
        }
    }

    pub fn start_linkedin(&self, query: StartQuery, jar: CookieJar) -> Response {
        let destination = query
            .to
            .as_deref()
            .filter(|raw| {
                raw.starts_with('/')
                    && !raw.starts_with("//")
                    && !raw.contains('\\')
                    && !raw.chars().any(char::is_control)
            })
            .and_then(|raw| {
                let path = raw.split(['?', '#']).next().unwrap_or("");
                let normalized = path.trim_end_matches('/');
                if normalized.is_empty() || normalized == "/log-in" || normalized == "/log-in.html"
                {
                    None
                } else {
                    Some(raw.to_string())
                }
            })
            .unwrap_or_else(|| "/dashboard".to_string());

        let nonce = Uuid::new_v4().simple().to_string();
        let now = now_secs();
        let cookie = match self.auth.oauth_state_cookie(&nonce, &destination, now) {
            Ok(cookie) => cookie,
            Err(error) => {
                error!(%error, "could not sign oauth state cookie");
                return notice_redirect("failed");
            }
        };
        let authorize_url = self.linkedin.authorization_url(&nonce);
        (jar.add(cookie), Redirect::to(authorize_url.as_str())).into_response()
    }

    pub async fn linkedin_callback(&self, query: CallbackQuery, jar: CookieJar) -> Response {
        let cookie_name = self.auth.oauth_cookie_name();
        let state_cookie = jar
            .get(&cookie_name)
            .map(|cookie| cookie.value().to_string());
        let cleared_jar = jar.add(self.auth.clear_oauth_state_cookie());

        if let Some(error_code) = query.error.as_deref() {
            let notice = match error_code {
                "user_cancelled_login" | "user_cancelled_authorize" | "access_denied" => {
                    "cancelled"
                }
                other => {
                    warn!(error = %other, "linkedin authorization returned an error");
                    "failed"
                }
            };
            return (cleared_jar, notice_redirect(notice)).into_response();
        }

        let (Some(code), Some(state), Some(token)) = (query.code, query.state, state_cookie) else {
            debug!("linkedin callback missing code, state, or oauth cookie");
            return (cleared_jar, notice_redirect("failed")).into_response();
        };

        let flow = match self.auth.verify_oauth_state_cookie(&token) {
            Ok(claims) if claims.nonce == state => claims,
            Ok(_) => {
                debug!("linkedin callback state mismatch");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
            Err(error) => {
                debug!(%error, "invalid oauth state cookie");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
        };

        let access_token = match self.linkedin.exchange_code(&code).await {
            Ok(token) => token,
            Err(error) => {
                warn!(%error, "linkedin token exchange failed");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
        };

        let profile = match self.linkedin.fetch_profile(&access_token).await {
            Ok(profile) => profile,
            Err(error) => {
                warn!(%error, "linkedin userinfo fetch failed");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
        };

        if !profile.email_verified {
            debug!("rejected linkedin sign-in with unverified email");
            return (cleared_jar, notice_redirect("unverified")).into_response();
        }

        let user = match self.accounts.sign_in_with_linkedin(&profile).await {
            Ok(user) => user,
            Err(error) => {
                error!(%error, "failed to persist linkedin sign-in");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
        };

        let session_cookie = match self.auth.session_cookie(&user.id.to_string(), now_secs()) {
            Ok(cookie) => cookie,
            Err(error) => {
                error!(%error, "failed to mint session cookie");
                return (cleared_jar, notice_redirect("failed")).into_response();
            }
        };

        (cleared_jar.add(session_cookie), Redirect::to(&flow.to)).into_response()
    }

    pub async fn session(&self, claims: Claims, jar: CookieJar) -> Response {
        let Ok(user_id) = Uuid::parse_str(&claims.sub) else {
            return (
                jar.add(self.auth.clear_session_cookie()),
                StatusCode::UNAUTHORIZED,
            )
                .into_response();
        };

        match self.accounts.find_user(user_id).await {
            Ok(Some(user)) => {
                let name = match user.lname.as_deref().map(str::trim) {
                    Some(lname) if !lname.is_empty() => format!("{} {lname}", user.fname),
                    _ => user.fname,
                };
                Json(SessionResponse {
                    id: user.id,
                    name,
                    email: user.email,
                    picture: user.picture,
                })
                .into_response()
            }
            Ok(None) => (
                jar.add(self.auth.clear_session_cookie()),
                StatusCode::UNAUTHORIZED,
            )
                .into_response(),
            Err(error) => {
                error!(%error, user_id = %user_id, "failed to look up session user");
                StatusCode::INTERNAL_SERVER_ERROR.into_response()
            }
        }
    }

    pub fn logout(&self, jar: CookieJar) -> (CookieJar, StatusCode) {
        (
            jar.add(self.auth.clear_session_cookie()),
            StatusCode::NO_CONTENT,
        )
    }
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| duration.as_secs())
}

fn notice_redirect(state: &str) -> Response {
    Redirect::to(&format!("/log-in?state={state}&provider=linkedin")).into_response()
}
