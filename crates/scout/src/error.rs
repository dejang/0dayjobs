use thiserror::Error;

#[derive(Error, Debug)]
pub enum ScoutError {
    #[error("Reqwest Error")]
    Reqwest(#[from] reqwest::Error),
    #[error("Scout Error")]
    Runtime(String),
    #[error("IO Error")]
    Io(#[from] std::io::Error),
}
