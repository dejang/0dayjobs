use std::{env, error::Error, io};

use dashboard::{OAuthClients, OidcClient, ServerConfig, router};
use storage::StorageBuilder;
use tokio::{net::TcpListener, signal};
use tracing::{error, info, warn};
use tracing_subscriber::{EnvFilter, filter::LevelFilter};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let filter = EnvFilter::builder()
        .with_default_directive(LevelFilter::INFO.into())
        .from_env()?;
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_writer(io::stderr)
        .with_ansi(false)
        .init();

    let variable = |name: &str| env::var(name).ok();
    let config = ServerConfig::from_variables(variable)?;
    let storage = StorageBuilder::from_variables(variable)?.build()?;
    let clients = OAuthClients {
        linkedin: OidcClient::new(config.linkedin()?)?,
        google: OidcClient::new(config.google()?)?,
    };
    let auth = config.auth()?;

    if config.origin_secret().is_none() && config.public_origin().scheme() == "https" {
        warn!(
            public_origin = %config.public_origin(),
            "ORIGIN_SECRET is not set; direct origin requests will not be rejected"
        );
    }

    let listener = TcpListener::bind(config.bind()).await?;
    info!(
        address = %listener.local_addr()?,
        public_origin = %config.public_origin(),
        "dashboard server listening"
    );

    let app = router(
        auth,
        clients,
        storage,
        config.origin_secret().map(str::to_owned),
    );
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let ctrl_c = async {
                let _ = signal::ctrl_c().await;
            };
            #[cfg(unix)]
            let terminate = async {
                match signal::unix::signal(signal::unix::SignalKind::terminate()) {
                    Ok(mut term) => {
                        let _ = term.recv().await;
                    }
                    Err(err) => {
                        error!(error = %err, "failed to install SIGTERM handler");
                        std::future::pending::<()>().await;
                    }
                }
            };
            #[cfg(not(unix))]
            let terminate = std::future::pending::<()>();

            tokio::select! {
                () = ctrl_c => {},
                () = terminate => {},
            }
        })
        .await?;

    Ok(())
}
