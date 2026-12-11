mod document;
mod protocol;

pub(crate) use document::Document;
pub(crate) use protocol::{Command, Frame, Presence};

#[derive(Debug)]
pub(crate) struct InvalidPayload;
