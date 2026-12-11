mod registry;
mod store;

use crate::collaboration::InvalidPayload;

pub(crate) use registry::Sessions;
pub(crate) use store::SessionStore;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SessionError {
    Expired,
    Unavailable,
    Invalid,
}

impl From<InvalidPayload> for SessionError {
    fn from(_: InvalidPayload) -> Self {
        Self::Invalid
    }
}

pub(crate) type Result<T> = std::result::Result<T, SessionError>;
