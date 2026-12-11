mod active;
mod creator;
mod registry;
mod room;
mod store;

use crate::collaboration::InvalidPayload;

pub(crate) use active::{Event, Subscription};
pub(crate) use creator::Role;
pub(crate) use registry::Sessions;
pub(crate) use room::Room;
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
