use std::{path::PathBuf, time::Duration};

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, State, WebSocketUpgrade},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::Serialize;
use tower_http::services::{ServeDir, ServeFile};

use super::websocket;
use crate::sessions::{Role, SessionError, Sessions};

const CREATOR_COOKIE: &str = "twincaret_creator";
const CREATOR_COOKIE_MAX_AGE: u32 = 30 * 24 * 60 * 60;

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
) -> Result<impl IntoResponse, StatusCode> {
    let session = state
        .sessions
        .create(&seed)
        .await
        .map_err(|error| match error {
            SessionError::Invalid => StatusCode::BAD_REQUEST,
            _ => StatusCode::SERVICE_UNAVAILABLE,
        })?;
    let cookie = format!(
        "{CREATOR_COOKIE}={}; Path=/api/sessions/{}; Max-Age={CREATOR_COOKIE_MAX_AGE}; HttpOnly; SameSite=Strict",
        session.creator_key, session.id,
    );
    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(Created {
            path: format!("/s/{}", session.id),
        }),
    ))
}

async fn connect(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    let role = Role::of(&id, creator_keys(&headers));
    ws.on_upgrade(move |socket| async move {
        let room = state.sessions.room(id);
        websocket::serve(socket, &room, role, state.heartbeat).await;
    })
}

fn creator_keys(headers: &HeaderMap) -> impl Iterator<Item = &str> {
    headers
        .get_all(header::COOKIE)
        .into_iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|cookies| cookies.split(';'))
        .filter_map(|cookie| cookie.trim().split_once('='))
        .filter(|(name, _)| *name == CREATOR_COOKIE)
        .map(|(_, key)| key)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn creator_keys_come_from_every_cookie_header() {
        let mut headers = HeaderMap::new();
        headers.append(
            header::COOKIE,
            HeaderValue::from_static("theme=dark; twincaret_creator=first"),
        );
        headers.append(
            header::COOKIE,
            HeaderValue::from_static("twincaret_creator=second;twincaret_creatorx=no"),
        );
        assert_eq!(
            creator_keys(&headers).collect::<Vec<_>>(),
            ["first", "second"]
        );
    }
}
