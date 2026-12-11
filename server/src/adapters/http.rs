use std::{path::PathBuf, time::Duration};

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, State, WebSocketUpgrade},
    http::StatusCode,
    response::Response,
    routing::{get, post},
};
use serde::Serialize;
use tower_http::services::{ServeDir, ServeFile};

use super::websocket;
use crate::sessions::{SessionError, Sessions};

#[derive(Clone)]
struct AppState {
    sessions: Sessions,
    heartbeat: Duration,
}

pub(crate) fn router(sessions: Sessions, web: PathBuf, heartbeat: Duration) -> Router {
    Router::new()
        .route("/api/health", get(|| async { StatusCode::NO_CONTENT }))
        .route("/api/sessions", post(create))
        .route("/api/sessions/{id}/ws", get(connect))
        .route_service("/s/{id}", ServeFile::new(web.join("index.html")))
        .fallback_service(ServeDir::new(web))
        .layer(DefaultBodyLimit::max(64 * 1024 * 1024))
        .with_state(AppState {
            sessions,
            heartbeat,
        })
}

#[derive(Serialize)]
struct Created {
    path: String,
}

async fn create(
    State(state): State<AppState>,
    seed: Bytes,
) -> Result<(StatusCode, Json<Created>), StatusCode> {
    let id = state
        .sessions
        .create(&seed)
        .await
        .map_err(|error| match error {
            SessionError::Invalid => StatusCode::BAD_REQUEST,
            _ => StatusCode::SERVICE_UNAVAILABLE,
        })?;
    Ok((
        StatusCode::CREATED,
        Json(Created {
            path: format!("/s/{id}"),
        }),
    ))
}

async fn connect(
    State(state): State<AppState>,
    Path(id): Path<String>,
    ws: WebSocketUpgrade,
) -> Response {
    ws.on_upgrade(move |socket| async move {
        let room = state.sessions.room(id);
        websocket::serve(socket, &room, state.heartbeat).await;
    })
}
