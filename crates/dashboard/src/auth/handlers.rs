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
    jwt::{Claims, JwtAuth, unix_now},
    oidc::{OAuthProvider, OidcClient},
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
pub struct OAuthClients {
    pub linkedin: OidcClient,
    pub google: OidcClient,
}

impl OAuthClients {
    pub fn client(&self, provider: OAuthProvider) -> &OidcClient {
        match provider {
            OAuthProvider::LinkedIn => &self.linkedin,
            OAuthProvider::Google => &self.google,
        }
    }
}

#[derive(Clone)]
pub struct OAuthHandlers {
    auth: JwtAuth,
    clients: OAuthClients,
    accounts: AccountService,
}

impl OAuthHandlers {
    pub fn new(auth: JwtAuth, clients: OAuthClients, accounts: AccountService) -> Self {
        Self {
            auth,
            clients,
            accounts,
        }
    }

    pub fn start(&self, provider: OAuthProvider, query: StartQuery, jar: CookieJar) -> Response {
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
        let now = unix_now();
        let cookie = match self.auth.oauth_state_cookie(
            provider.as_str(),
            &nonce,
            &destination,
            now,
        ) {
            Ok(cookie) => cookie,
            Err(error) => {
                error!(%error, provider = provider.as_str(), "could not sign oauth state cookie");
                return notice_redirect(provider, "failed", "/dashboard");
            }
        };
        let authorize_url = self.clients.client(provider).authorization_url(&nonce);
        (jar.add(cookie), Redirect::to(authorize_url.as_str())).into_response()
    }

    pub async fn callback(
        &self,
        provider: OAuthProvider,
        query: CallbackQuery,
        jar: CookieJar,
    ) -> Response {
        let provider_name = provider.as_str();
        let cookie_name = self.auth.oauth_cookie_name();
        let state_cookie = jar
            .get(&cookie_name)
            .map(|cookie| cookie.value().to_string());
        let back = state_cookie
            .as_deref()
            .and_then(|token| self.auth.verify_oauth_state_cookie(token).ok())
            .map(|claims| claims.to)
            .unwrap_or_else(|| "/dashboard".to_string());
        let cleared_jar = jar.add(self.auth.clear_oauth_state_cookie());

        if let Some(error_code) = query.error.as_deref() {
            let notice = match error_code {
                "user_cancelled_login" | "user_cancelled_authorize" | "access_denied" => {
                    "cancelled"
                }
                other => {
                    warn!(provider = provider_name, error = %other, "oauth authorization returned an error");
                    "failed"
                }
            };
            return (cleared_jar, notice_redirect(provider, notice, &back)).into_response();
        }

        let (Some(code), Some(state), Some(token)) = (query.code, query.state, state_cookie) else {
            debug!(
                provider = provider_name,
                "oauth callback missing code, state, or oauth cookie"
            );
            return (cleared_jar, notice_redirect(provider, "failed", &back)).into_response();
        };

        let flow = match self.auth.verify_oauth_state_cookie(&token) {
            Ok(claims) if claims.nonce == state && claims.provider == provider_name => claims,
            Ok(_) => {
                debug!(
                    provider = provider_name,
                    "oauth callback state or provider mismatch"
                );
                return (cleared_jar, notice_redirect(provider, "failed", &back)).into_response();
            }
            Err(error) => {
                debug!(%error, provider = provider_name, "invalid oauth state cookie");
                return (cleared_jar, notice_redirect(provider, "failed", &back)).into_response();
            }
        };

        let client = self.clients.client(provider);
        let access_token = match client.exchange_code(&code).await {
            Ok(token) => token,
            Err(error) => {
                warn!(%error, provider = provider_name, "oauth token exchange failed");
                return (cleared_jar, notice_redirect(provider, "failed", &flow.to))
                    .into_response();
            }
        };

        let profile = match client.fetch_profile(&access_token).await {
            Ok(profile) => profile,
            Err(error) => {
                warn!(%error, provider = provider_name, "oauth userinfo fetch failed");
                return (cleared_jar, notice_redirect(provider, "failed", &flow.to))
                    .into_response();
            }
        };

        if !profile.email_verified {
            debug!(
                provider = provider_name,
                "rejected oauth sign-in with unverified email"
            );
            return (
                cleared_jar,
                notice_redirect(provider, "unverified", &flow.to),
            )
                .into_response();
        }

        let user = match self.accounts.sign_in_with_oauth(provider, &profile).await {
            Ok(user) => user,
            Err(error) => {
                error!(%error, provider = provider_name, "failed to persist oauth sign-in");
                return (cleared_jar, notice_redirect(provider, "failed", &flow.to))
                    .into_response();
            }
        };

        let session_cookie = match self.auth.session_cookie(&user.id.to_string(), unix_now()) {
            Ok(cookie) => cookie,
            Err(error) => {
                error!(%error, provider = provider_name, "failed to mint session cookie");
                return (cleared_jar, notice_redirect(provider, "failed", &flow.to))
                    .into_response();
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

fn notice_redirect(provider: OAuthProvider, state: &str, to: &str) -> Response {
    let separator = if to.contains('?') { '&' } else { '?' };
    Redirect::to(&format!(
        "{to}{separator}state={state}&provider={}",
        provider.as_str()
    ))
    .into_response()
}
