use std::{env, error::Error, net::SocketAddr, path::PathBuf, time::Duration};

pub(crate) struct Config {
    pub(crate) listen_addr: SocketAddr,
    pub(crate) redis_url: String,
    pub(crate) session_ttl_seconds: u64,
    pub(crate) web_dist: PathBuf,
}

impl Config {
    pub(crate) fn from_env() -> Result<Self, Box<dyn Error>> {
        let session_ttl_seconds = env::var("SESSION_TTL_SECONDS")
            .unwrap_or_else(|_| "1800".into())
            .parse()?;
        if session_ttl_seconds == 0 {
            return Err("SESSION_TTL_SECONDS must be positive".into());
        }
        Ok(Self {
            listen_addr: env::var("LISTEN_ADDR")
                .unwrap_or_else(|_| "127.0.0.1:8080".into())
                .parse()?,
            redis_url: env::var("REDIS_URL").unwrap_or_else(|_| "redis://127.0.0.1:6379".into()),
            session_ttl_seconds,
            web_dist: env::var("WEB_DIST")
                .unwrap_or_else(|_| "web/dist".into())
                .into(),
        })
    }

    pub(crate) fn heartbeat(&self) -> Duration {
        Duration::from_secs_f64((self.session_ttl_seconds as f64 / 4.0).min(10.0))
    }
}
