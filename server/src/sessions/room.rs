use std::sync::{Arc, Weak};
use std::time::Duration;
use tokio::{sync::Mutex, time::Instant};

use super::active::{ActiveRoom, PeerId};
use super::registry::Registry;
use super::{Result, Role, SessionError, SessionStore, Subscription};
use crate::collaboration::{Command, Frame};

pub(crate) struct Room {
    id: String,
    registry: Weak<Registry>,
    store: Arc<dyn SessionStore>,
    state: Mutex<Option<ActiveRoom>>,
}

impl Drop for Room {
    fn drop(&mut self) {
        if let Some(registry) = self.registry.upgrade() {
            registry.remove_if_current(&self.id, self);
        }
    }
}

fn invalidate(state: &mut Option<ActiveRoom>, error: SessionError) -> SessionError {
    if let Some(active) = state.take() {
        active.close(error);
    }
    error
}

impl Room {
    pub(super) fn new(id: String, registry: Weak<Registry>, store: Arc<dyn SessionStore>) -> Self {
        Self {
            id,
            registry,
            store,
            state: Mutex::new(None),
        }
    }

    pub(crate) async fn join(&self, role: Role) -> Result<Subscription> {
        let mut state = self.state.lock().await;
        if state.is_none() {
            let snapshot = self.store.load_and_touch(&self.id).await?;
            *state = Some(ActiveRoom::new(&snapshot)?);
        } else if let Err(error) = self.store.touch(&self.id).await {
            return Err(invalidate(&mut state, error));
        }
        Ok(state.as_mut().unwrap().join(role))
    }

    pub(crate) async fn receive(
        &self,
        peer: PeerId,
        command: Command<'_>,
    ) -> Result<Option<Frame>> {
        let mut state = self.state.lock().await;
        let room = active_for(&mut state, peer)?;
        match command {
            Command::StateVector(vector) => {
                Ok(Some(Frame::sync_reply(&room.document.difference(vector)?)))
            }
            Command::Edit {
                update,
                completes_sync,
            } => {
                room.document.apply(update)?;
                let snapshot = room.document.snapshot();
                if let Err(error) = self.store.save(&self.id, &snapshot).await {
                    return Err(invalidate(&mut state, error));
                }
                room.broadcast(peer, Frame::update(update));
                Ok(completes_sync.then(|| Frame::ready(room.is_creator(peer))))
            }
            Command::Presence(presence) => {
                room.set_presence(peer, presence)?;
                Ok(None)
            }
        }
    }

    pub(crate) async fn keep_alive(&self, peer: PeerId, interval: Duration) -> Result<()> {
        let mut state = self.state.lock().await;
        let room = active_for(&mut state, peer)?;
        if room.last_touch.elapsed() >= interval {
            if let Err(error) = self.store.touch(&self.id).await {
                return Err(invalidate(&mut state, error));
            }
            room.last_touch = Instant::now();
        }
        Ok(())
    }

    pub(crate) async fn leave(&self, peer: PeerId) {
        let mut state = self.state.lock().await;
        if let Ok(room) = active_for(&mut state, peer) {
            room.leave(peer);
            if room.is_empty() {
                let _ = self.store.touch(&self.id).await;
                *state = None;
            }
        }
    }
}

fn active_for(state: &mut Option<ActiveRoom>, peer: PeerId) -> Result<&mut ActiveRoom> {
    state
        .as_mut()
        .filter(|room| room.contains(peer))
        .ok_or(SessionError::Unavailable)
}
