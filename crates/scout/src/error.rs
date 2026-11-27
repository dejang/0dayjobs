use std::{error::Error as StdError, io};

use thiserror::Error;

#[derive(Error, Debug)]
pub enum ScoutError {
    #[error("Reqwest Error")]
    Reqwest(#[from] reqwest::Error),
    #[error("Scout Error")]
    Runtime(String),
    #[error("IO Error")]
    Io(#[from] io::Error),
}

impl ScoutError {
    /// Returns `true` when the request failed with a transport timeout or peer reset
    /// (common when an edge/WAF tarpits traffic instead of returning HTTP 429).
    pub fn is_throttled_transport(&self) -> bool {
        let Self::Reqwest(err) = self else {
            return false;
        };
        let mut current: Option<&(dyn StdError + 'static)> = Some(err);
        while let Some(source) = current {
            if let Some(req_err) = source.downcast_ref::<reqwest::Error>()
                && (req_err.is_timeout() || req_err.is_connect())
            {
                return true;
            }
            if let Some(io_err) = source.downcast_ref::<io::Error>()
                && matches!(
                    io_err.kind(),
                    io::ErrorKind::TimedOut
                        | io::ErrorKind::ConnectionReset
                        | io::ErrorKind::ConnectionAborted
                        | io::ErrorKind::UnexpectedEof
                )
            {
                return true;
            }
            current = source.source();
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use std::{net::TcpListener, thread, time::Duration};

    use reqwest::Client;

    use super::ScoutError;

    #[tokio::test]
    async fn detects_timeout_as_throttled_transport() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind local listener");
        let addr = listener.local_addr().expect("listener address");
        let server = thread::spawn(move || {
            if let Ok((_stream, _)) = listener.accept() {
                thread::sleep(Duration::from_millis(200));
            }
        });

        let client = Client::builder()
            .timeout(Duration::from_millis(30))
            .build()
            .expect("build client");
        let err = client
            .get(format!("http://{addr}/"))
            .send()
            .await
            .expect_err("request should time out");
        let scout_err = ScoutError::from(err);
        assert!(scout_err.is_throttled_transport());
        assert!(!ScoutError::Runtime("other".into()).is_throttled_transport());

        let _ = server.join();
    }
}
