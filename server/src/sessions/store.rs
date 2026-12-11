use super::Result;

#[async_trait::async_trait]
pub(crate) trait SessionStore: Send + Sync {
    /// Returns `false` without changes when the identifier is taken.
    async fn create(&self, id: &str, snapshot: &[u8]) -> Result<bool>;
    async fn load_and_touch(&self, id: &str) -> Result<Vec<u8>>;
    async fn save(&self, id: &str, snapshot: &[u8]) -> Result<()>;
    async fn touch(&self, id: &str) -> Result<()>;
}
