#[cfg(test)]
mod tests {
    use std::{
        error::Error,
        io::{BufRead, BufReader, Write},
        net::TcpListener,
        thread::{self, JoinHandle},
    };

    use reqwest::Client;

    use scout::ats_provider::{
        ProviderKind,
        ashby::AshbyBuilder,
        greenhouse::GreenhouseBuilder,
        job::{FetchResult, Job},
        lever::LeverBuilder,
        smart_recruiters::SmartRecruitersBuilder,
        workable::WorkableBuilder,
    };

    type TestResult = Result<(), Box<dyn Error>>;

    struct StubServer {
        base_url: String,
        handle: JoinHandle<std::io::Result<Vec<String>>>,
    }

    impl StubServer {
        fn start(responses: Vec<(u16, String)>) -> std::io::Result<Self> {
            let listener = TcpListener::bind("127.0.0.1:0")?;
            let base_url = format!("http://{}", listener.local_addr()?);
            let handle = thread::spawn(move || {
                let mut targets = Vec::new();
                for (status, body) in responses {
                    let (mut stream, _) = listener.accept()?;
                    let mut reader = BufReader::new(stream.try_clone()?);
                    let mut request_line = String::new();
                    reader.read_line(&mut request_line)?;
                    let mut header = String::new();
                    while reader.read_line(&mut header)? > 2 {
                        header.clear();
                    }
                    let target = request_line.split(' ').nth(1).unwrap_or_default();
                    targets.push(target.to_string());
                    write!(
                        stream,
                        "HTTP/1.1 {status} Stub\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                        body.len()
                    )?;
                }
                Ok(targets)
            });
            Ok(Self { base_url, handle })
        }

        fn targets(self) -> Result<Vec<String>, Box<dyn Error>> {
            let targets = self.handle.join().map_err(|_| "stub server panicked")?;
            Ok(targets?)
        }
    }

    async fn fetch(kind: &ProviderKind) -> Result<FetchResult, Box<dyn Error>> {
        let client = Client::builder().no_proxy().build()?;
        Ok(kind.fetch_jobs(&client, "acme").await?)
    }

    async fn fetch_listed(kind: &ProviderKind) -> Result<Vec<Job>, Box<dyn Error>> {
        match fetch(kind).await? {
            FetchResult::Ok(jobs) => Ok(jobs),
            other => Err(format!("expected jobs, got {other:?}").into()),
        }
    }

    #[tokio::test]
    async fn greenhouse_maps_postings() -> TestResult {
        let body = r#"{"jobs":[{"id":7,"title":"Engineer","company_name":"Acme","absolute_url":"https://acme.test/7","updated_at":"2026-01-02","location":{"name":"Remote - EU"},"departments":[{"name":"Core"},{"name":"Other"}],"content":"hi"}]}"#;
        let server = StubServer::start(vec![(200, body.into())])?;
        let kind = ProviderKind::Greenhouse(
            GreenhouseBuilder::default()
                .base_url(&server.base_url)
                .build(),
        );

        let jobs = fetch_listed(&kind).await?;

        assert_eq!(jobs.len(), 1);
        assert_eq!(jobs[0].external_id, "7");
        assert_eq!(jobs[0].company_slug, "acme");
        assert_eq!(jobs[0].is_remote, Some(true));
        assert_eq!(jobs[0].department.as_deref(), Some("Core"));
        assert_eq!(jobs[0].published_at.as_deref(), Some("2026-01-02"));
        assert_eq!(server.targets()?, ["/v1/boards/acme/jobs?content=true"]);
        Ok(())
    }

    #[tokio::test]
    async fn ashby_skips_unlisted_postings() -> TestResult {
        let body = r#"{"jobs":[{"id":"a","title":"Shown","jobUrl":"u","descriptionHtml":"<p>"},{"id":"b","title":"Hidden","jobUrl":"u","isListed":false}]}"#;
        let server = StubServer::start(vec![(200, body.into())])?;
        let kind = ProviderKind::Ashby(AshbyBuilder::default().base_url(&server.base_url).build());

        let jobs = fetch_listed(&kind).await?;

        assert_eq!(jobs.len(), 1);
        assert_eq!(jobs[0].title, "Shown");
        assert_eq!(jobs[0].description.as_deref(), Some("<p>"));
        assert_eq!(
            server.targets()?,
            ["/posting-api/job-board/acme?includeCompensation=true"]
        );
        Ok(())
    }

    #[tokio::test]
    async fn workable_joins_present_location_parts() -> TestResult {
        let body = r#"{"name":"Acme","jobs":[{"shortcode":"S","title":"T","url":"u","city":"Berlin","state":" ","country":"Germany","created_at":"2026-01-01"}]}"#;
        let server = StubServer::start(vec![(200, body.into())])?;
        let kind = ProviderKind::Workable(
            WorkableBuilder::default()
                .base_url(&server.base_url)
                .build(),
        );

        let jobs = fetch_listed(&kind).await?;

        assert_eq!(jobs[0].location.as_deref(), Some("Berlin, Germany"));
        assert_eq!(jobs[0].company_name.as_deref(), Some("Acme"));
        assert_eq!(jobs[0].published_at.as_deref(), Some("2026-01-01"));
        assert_eq!(
            server.targets()?,
            ["/api/v1/widget/accounts/acme?details=true"]
        );
        Ok(())
    }

    #[tokio::test]
    async fn smart_recruiters_follows_pages() -> TestResult {
        let first =
            r#"{"totalFound":2,"content":[{"id":"1","name":"One","location":{"hybrid":true}}]}"#;
        let second = r#"{"totalFound":2,"content":[{"id":"2","name":"Two","ref":"detail"}]}"#;
        let server = StubServer::start(vec![(200, first.into()), (200, second.into())])?;
        let kind = ProviderKind::SmartRecruiters(
            SmartRecruitersBuilder::default()
                .base_url(&server.base_url)
                .jobs_url("https://jobs.test")
                .page_size(1)
                .build(),
        );

        let jobs = fetch_listed(&kind).await?;

        assert_eq!(jobs.len(), 2);
        assert_eq!(jobs[0].workplace_type.as_deref(), Some("Hybrid"));
        assert_eq!(jobs[1].url, "https://jobs.test/acme/2");
        assert_eq!(jobs[1].detail_url.as_deref(), Some("detail"));
        assert_eq!(
            server.targets()?,
            [
                "/v1/companies/acme/postings?limit=1&offset=0",
                "/v1/companies/acme/postings?limit=1&offset=1",
            ]
        );
        Ok(())
    }

    #[tokio::test]
    async fn lever_falls_back_to_next_endpoint() -> TestResult {
        let body = r#"[{"id":"x","text":"T","createdAt":1767225600000,"hostedUrl":"u","workplaceType":"remote","descriptionPlain":"intro","lists":[{"text":"You","content":"c"}],"additionalPlain":"end"}]"#;
        let us = StubServer::start(vec![(404, String::new())])?;
        let eu = StubServer::start(vec![(200, body.into())])?;
        let kind = ProviderKind::Lever(
            LeverBuilder::default()
                .base_urls(vec![us.base_url.clone(), eu.base_url.clone()])
                .build(),
        );

        let jobs = fetch_listed(&kind).await?;

        assert_eq!(
            jobs[0].published_at.as_deref(),
            Some("2026-01-01T00:00:00Z")
        );
        assert_eq!(jobs[0].is_remote, Some(true));
        assert_eq!(
            jobs[0].description.as_deref(),
            Some("intro\n\nYou\nc\n\nend")
        );
        assert_eq!(us.targets()?, ["/v0/postings/acme?mode=json"]);
        assert_eq!(eu.targets()?, ["/v0/postings/acme?mode=json"]);
        Ok(())
    }

    #[tokio::test]
    async fn lever_is_not_found_when_every_endpoint_is() -> TestResult {
        let us = StubServer::start(vec![(404, String::new())])?;
        let eu = StubServer::start(vec![(410, String::new())])?;
        let kind = ProviderKind::Lever(
            LeverBuilder::default()
                .base_urls(vec![us.base_url.clone(), eu.base_url.clone()])
                .build(),
        );

        assert!(matches!(fetch(&kind).await?, FetchResult::NotFound));
        Ok(())
    }

    #[tokio::test]
    async fn rate_limiting_is_reported() -> TestResult {
        let server = StubServer::start(vec![(429, String::new())])?;
        let kind = ProviderKind::Ashby(AshbyBuilder::default().base_url(&server.base_url).build());

        assert!(matches!(fetch(&kind).await?, FetchResult::RateLimited));
        Ok(())
    }
}
