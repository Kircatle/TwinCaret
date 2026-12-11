use crate::collaboration::Command;
use crate::sessions::{Event, Result, Role, Room, SessionError, Subscription};
use axum::extract::ws::{CloseFrame, Message, WebSocket};
use std::time::Duration;
use tokio::time::{self, Instant};

pub(super) async fn serve(mut socket: WebSocket, room: &Room, role: Role, heartbeat: Duration) {
    let result = match room.join(role).await {
        Ok(mut subscription) => {
            let result = exchange(&mut socket, room, &mut subscription, heartbeat).await;
            room.leave(subscription.peer).await;
            result
        }
        Err(error) => Err(error),
    };
    if let Err(error) = result {
        let (code, reason) = match error {
            SessionError::Expired => (4404, "Session ended"),
            SessionError::Invalid => (1002, "Invalid session message"),
            SessionError::Unavailable => (1013, "Reconnect"),
        };
        let _ = send(
            &mut socket,
            Message::Close(Some(CloseFrame {
                code,
                reason: reason.into(),
            })),
        )
        .await;
    }
}

async fn send(socket: &mut WebSocket, message: Message) -> Result<()> {
    time::timeout(Duration::from_secs(5), socket.send(message))
        .await
        .map_err(|_| SessionError::Unavailable)?
        .map_err(|_| SessionError::Unavailable)
}

async fn exchange(
    socket: &mut WebSocket,
    room: &Room,
    sub: &mut Subscription,
    heartbeat: Duration,
) -> Result<()> {
    for initial in sub.initial.drain(..) {
        send(socket, Message::Binary(initial.into_bytes())).await?;
    }
    let mut clock = time::interval_at(Instant::now() + heartbeat, heartbeat);
    clock.set_missed_tick_behavior(time::MissedTickBehavior::Skip);
    let mut last_pong = Instant::now();
    loop {
        tokio::select! {
            message = socket.recv() => match message {
                Some(Ok(Message::Binary(bytes))) => {
                    if let Some(reply) = room.receive(sub.peer, Command::decode(&bytes)?).await? {
                        send(socket, Message::Binary(reply.into_bytes())).await?;
                    }
                }
                Some(Ok(Message::Pong(_))) => last_pong = Instant::now(),
                Some(Ok(Message::Ping(_))) => (), // tungstenite answers control pings.
                Some(Ok(Message::Text(_))) => return Err(SessionError::Invalid),
                _ => return Ok(()),
            },
            event = sub.events.recv() => match event {
                Ok(Event::Message { sender, frame }) if sender != sub.peer => send(socket, Message::Binary(frame.into_bytes())).await?,
                Ok(Event::Message { .. }) => (),
                Ok(Event::Close(error)) => return Err(error),
                Err(_) => return Err(SessionError::Unavailable),
            },
            _ = clock.tick() => {
                if last_pong.elapsed() >= heartbeat * 3 {
                    return Err(SessionError::Unavailable);
                }
                room.keep_alive(sub.peer, heartbeat).await?;
                send(socket, Message::Ping(Default::default())).await?;
            }
        }
    }
}
