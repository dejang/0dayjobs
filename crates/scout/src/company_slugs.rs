use std::{
    collections::{HashMap, HashSet},
    io::{BufRead, BufReader},
};

use crate::{
    ats_provider::{Provider, ProviderMode},
    common::Result,
    error::ScoutError,
};
use flate2::read::MultiGzDecoder;
use reqwest::{
    Client,
    header::{CONTENT_LENGTH, RANGE},
};
use serde::Deserialize;
use tracing::{debug, info, warn};

#[derive(Clone, Debug, Deserialize)]
struct CommonCrawlEntry {
    id: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct CdxBlock {
    filename: String,
    offset: u64,
    length: u64,
}

#[derive(Deserialize)]
struct CdxMeta {
    url: String,
}

struct ClusterEntry {
    key: String,
    block: CdxBlock,
}

pub struct CompanyExtractor {
    client: Client,
    providers: Vec<Provider>,
}

impl CompanyExtractor {
    pub fn new(providers: &[Provider]) -> Result<Self> {
        Ok(Self {
            client: Client::builder().user_agent("ATSDiscovery/1.0").build()?,
            providers: providers.into(),
        })
    }

    pub async fn extract(&self) -> Result<HashMap<Provider, Vec<String>>> {
        info!(
            providers = self.providers.len(),
            "querying latest Common Crawl index"
        );
        let Some(latest_crawl) = self.latest_common_crawl().await? else {
            warn!("no Common Crawl index collections found");
            return Ok(HashMap::new());
        };
        info!(crawl_id = %latest_crawl.id, "using Common Crawl index");

        let mut slugs: HashMap<Provider, Vec<String>> = HashMap::new();

        for provider in &self.providers {
            let provider_slugs = self.discover_slugs(&latest_crawl.id, provider).await?;
            slugs.insert(provider.clone(), provider_slugs);
        }

        Ok(slugs)
    }

    async fn latest_common_crawl(&self) -> Result<Option<CommonCrawlEntry>> {
        let entries: Vec<CommonCrawlEntry> = self
            .client
            .get("https://index.commoncrawl.org/collinfo.json")
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;

        Ok(entries.into_iter().next())
    }

    async fn discover_slugs(
        &self,
        common_crawl_segment_id: &str,
        provider: &Provider,
    ) -> Result<Vec<String>> {
        info!(
            provider = %provider.kind,
            domain = provider.domain,
            "discovering company slugs"
        );
        // Converts a host into a Common Crawl SURT prefix:
        // - Path mode:      `jobs.ashbyhq.com` -> `com,ashbyhq,jobs)/`
        // - Subdomain mode: `recruitee.com`    -> `com,recruitee,`
        let surt_mapping: String = {
            let domain_parts: Vec<String> = provider
                .domain
                .trim_matches('.')
                .split('.')
                .filter(|p| !p.is_empty())
                .rev()
                .map(|p| p.to_ascii_lowercase())
                .collect();
            let joined = domain_parts.join(",");
            match &provider.mode {
                ProviderMode::Path => format!("{joined})/"),
                ProviderMode::Subdomain => format!("{joined},"),
            }
        };

        let mut slugs: HashMap<String, String> = HashMap::new();

        let url = format!(
            "https://data.commoncrawl.org/cc-index/collections/{common_crawl_segment_id}/indexes"
        );

        let blocks = self
            .find_cdx_blocks(&format!("{url}/cluster.idx"), &surt_mapping)
            .await?;
        let total_blocks = blocks.len();
        info!(
            provider = %provider.kind,
            blocks = total_blocks,
            "found Common Crawl index blocks"
        );

        for (index, block) in blocks.into_iter().enumerate() {
            if block.length == 0 {
                continue;
            }
            debug!(
                provider = %provider.kind,
                block = index + 1,
                total_blocks,
                file = %block.filename,
                bytes = block.length,
                "reading Common Crawl block"
            );
            let end = block.offset + block.length - 1;
            let gz_bytes = self
                .http_range(&format!("{url}/{}", block.filename), block.offset, end)
                .await?;

            let reader = BufReader::new(MultiGzDecoder::new(&gz_bytes[..]));

            for raw_line in reader.split(b'\n') {
                let raw_line = raw_line?;
                let line = String::from_utf8_lossy(&raw_line);
                if !line.starts_with(&surt_mapping) {
                    continue;
                }
                let mut parts = line.splitn(3, ' ');
                let _surt = parts.next();
                let _ts = parts.next();
                let Some(json_str) = parts.next() else {
                    continue;
                };
                let Ok(meta) = serde_json::from_str::<CdxMeta>(json_str) else {
                    continue;
                };

                if let Some(slug) = provider.extract_slug(&meta.url) {
                    slugs.entry(slug.to_ascii_lowercase()).or_insert(slug);
                }
            }
        }

        let discovered: Vec<String> = slugs
            .values()
            .filter_map(|s| urlencoding::decode(s).ok())
            .map(|s| s.into_owned())
            .collect();
        info!(
            provider = %provider.kind,
            slugs = discovered.len(),
            "discovered company slugs"
        );

        Ok(discovered)
    }

    /// Binary-searches `cluster.idx` via 64 KB HTTP Range requests, then scans forward
    /// until keys pass `surt_prefix` (handles large providers spanning dozens of blocks).
    async fn find_cdx_blocks(&self, idx_url: &str, surt_prefix: &str) -> Result<Vec<CdxBlock>> {
        let head = self.client.head(idx_url).send().await?.error_for_status()?;
        let total_size: u64 = head
            .headers()
            .get(CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.parse().ok())
            .ok_or(ScoutError::Runtime(
                "missing Content-Length on cluster.idx".into(),
            ))?;

        if total_size == 0 {
            return Ok(vec![]);
        }
        let chunk: u64 = 65_536;
        let mut lo: u64 = 0;
        let mut hi: u64 = total_size;
        while hi.saturating_sub(lo) > chunk {
            let mid = lo + (hi - lo) / 2;
            let end = (mid + chunk).min(total_size - 1);
            let bytes = self.http_range(idx_url, mid, end).await?;

            let text = String::from_utf8_lossy(&bytes);
            let mut lines = text.lines();
            if mid > 0 {
                lines.next(); // drop partial first line
            }
            let Some(first_line) = lines.next() else {
                break;
            };
            let first_key = first_line.split_whitespace().next().unwrap_or("");
            if first_key < surt_prefix {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        // Stream forward in 128 KB chunks from slightly before `lo` until past `surt_prefix`
        let scan_step: u64 = 131_072;
        let mut pos = lo.saturating_sub(chunk);
        let mut carry = String::new();
        let mut is_first_chunk = true;
        let mut entries: Vec<ClusterEntry> = Vec::new();
        while pos < total_size {
            let end = (pos + scan_step - 1).min(total_size - 1);
            let bytes = self.http_range(idx_url, pos, end).await?;
            let raw = String::from_utf8_lossy(&bytes);
            let mut combined = String::with_capacity(carry.len() + raw.len());
            combined.push_str(&carry);
            combined.push_str(&raw);
            let mut slice: &str = &combined;
            if is_first_chunk && pos > 0 {
                slice = match slice.find('\n') {
                    Some(nl) => &slice[nl + 1..],
                    None => "",
                };
            }
            is_first_chunk = false;
            let complete = if end < total_size - 1 && !slice.ends_with('\n') {
                match slice.rfind('\n') {
                    Some(last_nl) => {
                        carry = slice[last_nl + 1..].to_string();
                        &slice[..last_nl]
                    }
                    None => {
                        carry = slice.to_string();
                        ""
                    }
                }
            } else {
                carry.clear();
                slice
            };

            entries.extend(complete.lines().filter_map(|line| {
                let mut cols = line.split('\t');
                let key = cols.next()?.split_whitespace().next()?.to_string();
                let filename = cols.next()?.to_string();
                let offset: u64 = cols.next()?.parse().ok()?;
                let length: u64 = cols.next()?.parse().ok()?;
                Some(ClusterEntry {
                    key,
                    block: CdxBlock {
                        filename,
                        offset,
                        length,
                    },
                })
            }));
            pos = end + 1;
            if let Some(last) = entries.last()
                && last.key.as_str() > surt_prefix
                && !last.key.starts_with(surt_prefix)
            {
                break;
            }
        }
        let mut blocks: Vec<CdxBlock> = Vec::new();
        for (i, entry) in entries.iter().enumerate() {
            if entry.key.starts_with(surt_prefix) {
                // Matching URLs may have started inside the preceding block
                if blocks.is_empty() && i > 0 && entry.key != surt_prefix {
                    blocks.push(entries[i - 1].block.clone());
                }
                blocks.push(entry.block.clone());
            } else if !blocks.is_empty() {
                break;
            }
        }
        // Entire provider may sit inside a single block whose start key < surt_prefix
        if blocks.is_empty() {
            for win in entries.windows(2) {
                if win[0].key.as_str() <= surt_prefix && surt_prefix < win[1].key.as_str() {
                    blocks.push(win[0].block.clone());
                    break;
                }
            }
            if blocks.is_empty()
                && let Some(last) = entries.last()
                && last.key.as_str() <= surt_prefix
            {
                blocks.push(last.block.clone());
            }
        }
        // Deduplicate while preserving order
        let mut seen = HashSet::new();
        blocks.retain(|b| seen.insert(b.clone()));
        Ok(blocks)
    }

    async fn http_range(&self, url: &str, start: u64, end: u64) -> Result<Vec<u8>> {
        let bytes = self
            .client
            .get(url)
            .header(RANGE, format!("bytes={start}-{end}"))
            .send()
            .await?
            .error_for_status()?
            .bytes()
            .await?;
        Ok(bytes.to_vec())
    }
}
