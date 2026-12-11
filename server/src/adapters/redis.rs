use crate::sessions::{Result, SessionError, SessionStore};
use redis::{Cmd, aio::ConnectionManager};
use std::time::Duration;

pub(crate) struct RedisStore {
    connection: ConnectionManager,
    ttl_seconds: u64,
}

impl RedisStore {
    pub(crate) async fn connect(url: &str, ttl_seconds: u64) -> redis::RedisResult<Self> {
        let connection = redis::Client::open(url)?.get_connection_manager().await?;
        Ok(Self {
            connection,
            ttl_seconds,
        })
    }

    async fn query<T: redis::FromRedisValue>(&self, cmd: &mut Cmd) -> Result<T> {
        let mut connection = self.connection.clone();
        tokio::time::timeout(Duration::from_secs(4), cmd.query_async(&mut connection))
            .await
            .map_err(|_| SessionError::Unavailable)?
            .map_err(|_| SessionError::Unavailable)
    }
}

fn key(id: &str) -> String {
    format!("twincaret:session:{id}")
}

#[async_trait::async_trait]
impl SessionStore for RedisStore {
    async fn create(&self, snapshot: &[u8]) -> Result<String> {
        loop {
            let id = format!("{:032x}", rand::random::<u128>());
            let created: Option<String> = self
                .query(
                    redis::cmd("SET")
                        .arg(key(&id))
                        .arg(snapshot)
                        .arg("NX")
                        .arg("EX")
                        .arg(self.ttl_seconds),
                )
                .await?;
            if created.is_some() {
                return Ok(id);
            }
        }
    }

    async fn load_and_touch(&self, id: &str) -> Result<Vec<u8>> {
        self.query::<Option<Vec<u8>>>(
            redis::cmd("GETEX")
                .arg(key(id))
                .arg("EX")
                .arg(self.ttl_seconds),
        )
        .await?
        .ok_or(SessionError::Expired)
    }

    async fn save(&self, id: &str, snapshot: &[u8]) -> Result<()> {
        self.query::<Option<String>>(
            redis::cmd("SET")
                .arg(key(id))
                .arg(snapshot)
                .arg("XX")
                .arg("KEEPTTL"),
        )
        .await?
        .map(|_| ())
        .ok_or(SessionError::Expired)
    }

    async fn touch(&self, id: &str) -> Result<()> {
        let found: bool = self
            .query(redis::cmd("EXPIRE").arg(key(id)).arg(self.ttl_seconds))
            .await?;
        found.then_some(()).ok_or(SessionError::Expired)
    }
}
