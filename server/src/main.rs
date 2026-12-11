mod adapters;
mod collaboration;
mod config;
mod sessions;

use adapters::RedisStore;
use config::Config;
use sessions::Sessions;
use std::{error::Error, sync::Arc};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let config = Config::from_env()?;
    let store = RedisStore::connect(&config.redis_url, config.session_ttl_seconds).await?;
    let sessions = Sessions::new(Arc::new(store));
    let heartbeat = config.heartbeat();
    let router = adapters::router(sessions, config.web_dist, heartbeat);
    let listener = tokio::net::TcpListener::bind(config.listen_addr).await?;
    println!("Listening on http://{}", listener.local_addr()?);
    axum::serve(listener, router).await?;
    Ok(())
}
