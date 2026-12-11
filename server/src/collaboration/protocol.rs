use bytes::{BufMut, Bytes, BytesMut};
use yrs::sync::awareness::AwarenessUpdate;
use yrs::updates::decoder::Decode;

use super::InvalidPayload;

const VECTOR: u8 = 0;
const SYNC_REPLY: u8 = 1;
const UPDATE: u8 = 2;
const PRESENCE: u8 = 3;
const LEFT: u8 = 4;
const READY: u8 = 5;

pub(crate) enum Command<'a> {
    StateVector(&'a [u8]),
    Edit {
        update: &'a [u8],
        completes_sync: bool,
    },
    Presence(Presence),
}

impl<'a> Command<'a> {
    pub(crate) fn decode(message: &'a [u8]) -> Result<Self, InvalidPayload> {
        let (&kind, body) = message.split_first().ok_or(InvalidPayload)?;
        match kind {
            VECTOR => Ok(Self::StateVector(body)),
            SYNC_REPLY | UPDATE => Ok(Self::Edit {
                update: body,
                completes_sync: kind == SYNC_REPLY,
            }),
            PRESENCE => Ok(Self::Presence(Presence::decode(body)?)),
            _ => Err(InvalidPayload),
        }
    }
}

// A broadcast shares the already encoded payload between all subscribers.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Frame(Bytes);

impl Frame {
    fn new(kind: u8, body: &[u8]) -> Self {
        let mut message = BytesMut::with_capacity(1 + body.len());
        message.put_u8(kind);
        message.extend_from_slice(body);
        Self(message.freeze())
    }

    pub(crate) fn vector(body: &[u8]) -> Self {
        Self::new(VECTOR, body)
    }
    pub(crate) fn sync_reply(body: &[u8]) -> Self {
        Self::new(SYNC_REPLY, body)
    }
    pub(crate) fn update(body: &[u8]) -> Self {
        Self::new(UPDATE, body)
    }
    pub(crate) fn left(client_id: u32) -> Self {
        Self::new(LEFT, &client_id.to_be_bytes())
    }
    pub(crate) fn ready(creator: bool) -> Self {
        Self::new(READY, &[u8::from(creator)])
    }
    pub(crate) fn into_bytes(self) -> Bytes {
        self.0
    }
}

#[derive(Clone)]
pub(crate) struct Presence {
    pub(crate) client_id: u32,
    pub(crate) frame: Frame,
}

impl Presence {
    fn decode(body: &[u8]) -> Result<Self, InvalidPayload> {
        // Each socket advertises only its own cursor.
        if body.first() != Some(&1) || body.len() > 16 * 1024 {
            return Err(InvalidPayload);
        }
        let update = AwarenessUpdate::decode_v1(body).map_err(|_| InvalidPayload)?;
        let id = update.clients.keys().next().ok_or(InvalidPayload)?;
        let client_id = u32::try_from(*id).map_err(|_| InvalidPayload)?;
        Ok(Self {
            client_id,
            frame: Frame::new(PRESENCE, body),
        })
    }
}
