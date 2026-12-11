use std::sync::Arc;

use super::{Result, SessionStore};
use crate::collaboration::Document;

#[derive(Clone)]
pub(crate) struct Sessions {
    store: Arc<dyn SessionStore>,
}

impl Sessions {
    pub(crate) fn new(store: Arc<dyn SessionStore>) -> Self {
        Self { store }
    }

    pub(crate) async fn create(&self, seed: &[u8]) -> Result<String> {
        let document = if seed.is_empty() {
            Document::default()
        } else {
            Document::from_snapshot(seed)?
        };
        self.store.create(&document.snapshot()).await
    }
}
