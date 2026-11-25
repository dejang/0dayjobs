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
pub mod tls {
    use std::{error::Error, fs, path::PathBuf, sync::Arc};

    use rcgen::{BasicConstraints, CertificateParams, CertifiedIssuer, IsCa, KeyPair};
    use rustls::{ServerConfig, crypto::aws_lc_rs, pki_types::PrivateKeyDer};
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt, copy_bidirectional},
        net::{TcpListener, TcpStream},
    };
    use tokio_rustls::TlsAcceptor;
    use url::Url;
    use uuid::Uuid;

    // Speaks TLS to the client and passes the decrypted traffic on to the real server.
    pub struct TlsProxy {
        pub url: Url,
        pub ca_file: PathBuf,
    }

    impl TlsProxy {
        pub async fn start(
            upstream: &Url,
            certified_host: &str,
        ) -> Result<Self, Box<dyn Error + Send + Sync>> {
            let mut ca_params = CertificateParams::default();
            ca_params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
            let ca = CertifiedIssuer::self_signed(ca_params, KeyPair::generate()?)?;
            let ca_file = PathBuf::from(env!("CARGO_TARGET_TMPDIR"))
                .join(format!("ca_{}.pem", Uuid::new_v4().simple()));
            fs::write(&ca_file, ca.pem())?;

            let key = KeyPair::generate()?;
            let certificate =
                CertificateParams::new(vec![certified_host.to_string()])?.signed_by(&key, &ca)?;
            let config =
                ServerConfig::builder_with_provider(Arc::new(aws_lc_rs::default_provider()))
                    .with_safe_default_protocol_versions()?
                    .with_no_client_auth()
                    .with_single_cert(
                        vec![certificate.der().clone()],
                        PrivateKeyDer::try_from(key.serialize_der())?,
                    )?;
            let acceptor = TlsAcceptor::from(Arc::new(config));

            let listener = TcpListener::bind("127.0.0.1:0").await?;
            let mut url = upstream.clone();
            url.set_host(Some("localhost"))?;
            url.set_port(Some(listener.local_addr()?.port()))
                .map_err(|()| "the url cannot have a port")?;
            url.set_query(None);

            let address = format!(
                "{}:{}",
                upstream.host_str().ok_or("no host")?,
                upstream.port().ok_or("no port")?
            );
            tokio::spawn(async move {
                while let Ok((mut client, _)) = listener.accept().await {
                    let acceptor = acceptor.clone();
                    let address = address.clone();
                    tokio::spawn(async move {
                        let mut ssl_request = [0; 8];
                        client.read_exact(&mut ssl_request).await?;
                        client.write_all(b"S").await?;
                        let mut client = acceptor.accept(client).await?;
                        let mut server = TcpStream::connect(address).await?;
                        copy_bidirectional(&mut client, &mut server).await
                    });
                }
            });
            Ok(Self { url, ca_file })
        }
    }

    impl Drop for TlsProxy {
        fn drop(&mut self) {
            let _ = fs::remove_file(&self.ca_file);
        }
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
