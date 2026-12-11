mod collaboration;

use axum::{Router, http::StatusCode, routing::get};
use std::{env, error::Error};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let address = env::var("LISTEN_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let app = Router::new().route("/api/health", get(|| async { StatusCode::NO_CONTENT }));
    let listener = tokio::net::TcpListener::bind(address).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
