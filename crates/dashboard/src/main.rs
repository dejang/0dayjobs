use std::{env, error::Error, io};

use dashboard::{LinkedInClient, ServerConfig, router};
use storage::StorageBuilder;
use tokio::{net::TcpListener, signal};
use tracing::info;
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
    let linkedin = LinkedInClient::new(config.linkedin()?)?;
    let auth = config.auth()?;

    let listener = TcpListener::bind(config.bind()).await?;
    info!(
        address = %listener.local_addr()?,
        public_origin = %config.public_origin(),
        "dashboard server listening"
    );

    axum::serve(listener, router(auth, linkedin, storage))
        .with_graceful_shutdown(async {
            let ctrl_c = async {
                let _ = signal::ctrl_c().await;
            };
            #[cfg(unix)]
            let terminate = async {
                if let Ok(mut term) = signal::unix::signal(signal::unix::SignalKind::terminate()) {
                    let _ = term.recv().await;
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
