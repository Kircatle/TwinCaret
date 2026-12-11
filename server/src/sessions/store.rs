use super::Result;

#[async_trait::async_trait]
pub(crate) trait SessionStore: Send + Sync {
    async fn create(&self, snapshot: &[u8]) -> Result<String>;
    async fn load_and_touch(&self, id: &str) -> Result<Vec<u8>>;
    async fn save(&self, id: &str, snapshot: &[u8]) -> Result<()>;
    async fn touch(&self, id: &str) -> Result<()>;
}
