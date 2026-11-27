use std::{env, error::Error, io};

use storage::StorageBuilder;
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

    let directory = env::args_os()
        .nth(1)
        .ok_or("pass the migrations directory")?;
    let builder = StorageBuilder::from_variables(|name| env::var(name).ok())?.max_connections(1);
    builder.build()?.migrate(directory).await?;
    Ok(())
}
