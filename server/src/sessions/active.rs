use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use tokio::sync::broadcast;
use tokio::time::Instant;

use super::{Result, Role, SessionError};
use crate::collaboration::{Document, Frame, Presence};

pub(crate) type PeerId = u64;
static NEXT_PEER: AtomicU64 = AtomicU64::new(1);
const QUEUE_SIZE: usize = 128;

pub(super) struct ActiveRoom {
    pub(super) document: Document,
    members: HashMap<PeerId, Member>,
    events: broadcast::Sender<Event>,
    pub(super) last_touch: Instant,
}

struct Member {
    role: Role,
    presence: Option<Presence>,
}

#[derive(Clone)]
pub(crate) enum Event {
    Message { sender: PeerId, frame: Frame },
    Close(SessionError),
}

pub(crate) struct Subscription {
    pub(crate) peer: PeerId,
    pub(crate) initial: Vec<Frame>,
    pub(crate) events: broadcast::Receiver<Event>,
}

impl ActiveRoom {
    pub(super) fn new(snapshot: &[u8]) -> Result<Self> {
        let document = Document::from_snapshot(snapshot).map_err(|_| SessionError::Unavailable)?;
        Ok(Self {
            document,
            members: HashMap::new(),
            events: broadcast::channel(QUEUE_SIZE).0,
            last_touch: Instant::now(),
        })
    }

    pub(super) fn join(&mut self, role: Role) -> Subscription {
        let peer = NEXT_PEER.fetch_add(1, Ordering::Relaxed);
        let mut initial = vec![Frame::vector(&self.document.vector())];
        initial.extend(self.presences().map(|state| state.frame.clone()));
        self.members.insert(
            peer,
            Member {
                role,
                presence: None,
            },
        );
        Subscription {
            peer,
            initial,
            events: self.events.subscribe(),
        }
    }

    pub(super) fn broadcast(&self, sender: PeerId, frame: Frame) {
        let _ = self.events.send(Event::Message { sender, frame });
    }

    pub(super) fn set_presence(&mut self, peer: PeerId, state: Presence) -> Result<()> {
        let member = self
            .members
            .get_mut(&peer)
            .ok_or(SessionError::Unavailable)?;
        if member
            .presence
            .as_ref()
            .is_some_and(|old| old.client_id != state.client_id)
        {
            return Err(SessionError::Invalid);
        }
        let frame = state.frame.clone();
        member.presence = Some(state);
        self.broadcast(peer, frame);
        Ok(())
    }

    pub(super) fn leave(&mut self, peer: PeerId) {
        if let Some(Member {
            presence: Some(old),
            ..
        }) = self.members.remove(&peer)
        {
            // An overlapping reconnect may already advertise the same Yjs client.
            if !self
                .presences()
                .any(|state| state.client_id == old.client_id)
            {
                self.broadcast(peer, Frame::left(old.client_id));
            }
        }
    }

    fn presences(&self) -> impl Iterator<Item = &Presence> {
        self.members
            .values()
            .filter_map(|member| member.presence.as_ref())
    }

    pub(super) fn is_creator(&self, peer: PeerId) -> bool {
        self.members
            .get(&peer)
            .is_some_and(|member| member.role == Role::Creator)
    }

    pub(super) fn contains(&self, peer: PeerId) -> bool {
        self.members.contains_key(&peer)
    }

    pub(super) fn is_empty(&self) -> bool {
        self.members.is_empty()
    }

    pub(super) fn close(self, error: SessionError) {
        let _ = self.events.send(Event::Close(error));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::broadcast::error::TryRecvError;
    use yrs::updates::encoder::Encode;
    use yrs::{Doc, ReadTxn, StateVector, Text, Transact};

    #[test]
    fn a_lagging_subscriber_does_not_interrupt_other_peers() {
        let mut room = ActiveRoom::new(&Document::default().snapshot()).unwrap();
        let mut slow = room.join(Role::Guest);
        let mut fast = room.join(Role::Guest);
        for _ in 0..=QUEUE_SIZE {
            room.broadcast(fast.peer, Frame::update(&[0, 0]));
            assert!(fast.events.try_recv().is_ok());
        }
        assert!(matches!(
            slow.events.try_recv(),
            Err(TryRecvError::Lagged(_))
        ));

        room.leave(slow.peer);
        let writer = Doc::new();
        writer
            .get_or_insert_text("code")
            .insert(&mut writer.transact_mut(), 0, "новая строка");
        room.document
            .apply(
                &writer
                    .transact()
                    .encode_state_as_update_v1(&StateVector::default()),
            )
            .unwrap();
        let rejoined = room.join(Role::Guest);
        assert_ne!(rejoined.peer, slow.peer);
        assert_eq!(
            rejoined.initial[0],
            Frame::vector(&writer.transact().state_vector().encode_v1())
        );
    }
}
