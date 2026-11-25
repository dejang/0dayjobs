use thiserror::Error;

#[derive(Error, Debug)]
pub enum ScoutError {
    #[error("Reqwest Error")]
    ReqwestError(#[from] reqwest::Error),
    #[error("Scout Error")]
    RuntimeError(String),
    #[error("IO Error")]
    IoError(#[from] std::io::Error),
}
