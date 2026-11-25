use crate::common::Result;
use reqwest::{Client, StatusCode};
use serde::Deserialize;

pub async fn get_json_or_status<T: for<'de> Deserialize<'de>>(
    client: &Client,
    url: &str,
) -> Result<StatusOr<T>> {
    let resp = client.get(url).send().await?;
    match resp.status() {
        StatusCode::NOT_FOUND | StatusCode::GONE => Ok(StatusOr::NotFound),
        StatusCode::TOO_MANY_REQUESTS => Ok(StatusOr::RateLimited),
        _ => Ok(StatusOr::Ok(resp.error_for_status()?.json::<T>().await?)),
    }
}

pub enum StatusOr<T> {
    Ok(T),
    NotFound,
    RateLimited,
}
