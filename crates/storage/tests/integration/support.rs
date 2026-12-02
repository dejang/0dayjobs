#[cfg(test)]
pub mod database {
    use std::io;

    use storage_testing::{TestDatabase, TestError};
    use tracing::level_filters::LevelFilter;

    pub fn test_database() -> Result<TestDatabase, TestError> {
        // Without a subscriber for the whole process, a log call that a test without one reaches
        // first is remembered as off in the tests that record it. Later calls change nothing.
        let _ = tracing_subscriber::fmt()
            .with_max_level(LevelFilter::TRACE)
            .with_writer(io::sink)
            .try_init();
        TestDatabase::from_env()
    }
}

#[cfg(test)]
pub mod logs {
    use std::{
        error::Error,
        io,
        sync::{Arc, Mutex},
    };

    use tracing::{instrument::WithSubscriber, level_filters::LevelFilter};
    use tracing_subscriber::fmt::format::FmtSpan;

    #[derive(Clone, Default)]
    pub struct Logs {
        written: Arc<Mutex<Vec<u8>>>,
    }

    impl Logs {
        pub async fn record<F: Future>(&self, future: F) -> F::Output {
            let logs = self.clone();
            let subscriber = tracing_subscriber::fmt()
                .with_max_level(LevelFilter::TRACE)
                .with_span_events(FmtSpan::CLOSE)
                .with_ansi(false)
                .with_writer(move || logs.clone())
                .finish();
            future.with_subscriber(subscriber).await
        }

        pub fn text(&self) -> Result<String, Box<dyn Error + Send + Sync>> {
            let written = self.written.lock().map_err(|error| error.to_string())?;
            Ok(String::from_utf8(written.clone())?)
        }
    }

    impl io::Write for Logs {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            self.written
                .lock()
                .map_err(|error| io::Error::other(error.to_string()))?
                .write(bytes)
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }
}
