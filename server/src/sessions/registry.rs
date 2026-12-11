use std::collections::HashMap;
use std::sync::{Arc, Mutex, Weak};

use super::{Result, Room, SessionStore, creator};
use crate::collaboration::Document;

#[derive(Default)]
pub(super) struct Registry {
    rooms: Mutex<HashMap<String, Weak<Room>>>,
}

impl Registry {
    pub(super) fn remove_if_current(&self, id: &str, room: &Room) {
        let mut rooms = self.rooms.lock().unwrap();
        // A concurrent join may already have replaced this last, dropped room.
        if rooms
            .get(id)
            .is_some_and(|weak| std::ptr::eq(weak.as_ptr(), room))
        {
            rooms.remove(id);
        }
    }
}

#[derive(Clone)]
pub(crate) struct Sessions {
    registry: Arc<Registry>,
    store: Arc<dyn SessionStore>,
}

pub(crate) struct NewSession {
    pub(crate) id: String,
    pub(crate) creator_key: String,
}

impl Sessions {
    pub(crate) fn new(store: Arc<dyn SessionStore>) -> Self {
        Self {
            registry: Arc::default(),
            store,
        }
    }

    pub(crate) async fn create(&self, seed: &[u8]) -> Result<NewSession> {
        let document = if seed.is_empty() {
            Document::default()
        } else {
            Document::from_snapshot(seed)?
        };
        let snapshot = document.snapshot();
        loop {
            let creator_key = creator::generate_key();
            let id = creator::session_id(&creator_key);
            if self.store.create(&id, &snapshot).await? {
                return Ok(NewSession { id, creator_key });
            }
        }
    }

    pub(crate) fn room(&self, id: String) -> Arc<Room> {
        let mut registry = self.registry.rooms.lock().unwrap();
        if let Some(room) = registry.get(&id).and_then(Weak::upgrade) {
            return room;
        }
        let room = Arc::new(Room::new(
            id.clone(),
            Arc::downgrade(&self.registry),
            self.store.clone(),
        ));
        registry.insert(id, Arc::downgrade(&room));
        room
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registrations_share_one_room_and_last_drop_removes_it() {
        let registry: Arc<Registry> = Default::default();
        struct UnusedStore;
        #[async_trait::async_trait]
        impl SessionStore for UnusedStore {
            async fn create(&self, _: &str, _: &[u8]) -> Result<bool> {
                unreachable!()
            }
            async fn load_and_touch(&self, _: &str) -> Result<Vec<u8>> {
                unreachable!()
            }
            async fn save(&self, _: &str, _: &[u8]) -> Result<()> {
                unreachable!()
            }
            async fn touch(&self, _: &str) -> Result<()> {
                unreachable!()
            }
        }
        let sessions = Sessions {
            registry: registry.clone(),
            store: Arc::new(UnusedStore),
        };
        let first = sessions.room("shared".into());
        let other = sessions.room("shared".into());
        assert!(Arc::ptr_eq(&first, &other));
        drop(other);
        assert_eq!(registry.rooms.lock().unwrap().len(), 1);
        drop(first);
        assert!(registry.rooms.lock().unwrap().is_empty());
    }
}
