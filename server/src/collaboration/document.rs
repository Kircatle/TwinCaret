use super::InvalidPayload;
use yrs::updates::{decoder::Decode, encoder::Encode};
use yrs::{Doc, ReadTxn, StateVector, Transact, Update};

#[derive(Default)]
pub(crate) struct Document(Doc);

impl Document {
    pub(crate) fn from_snapshot(bytes: &[u8]) -> Result<Self, InvalidPayload> {
        let document = Self::default();
        document.apply(bytes)?;
        Ok(document)
    }

    pub(crate) fn apply(&self, bytes: &[u8]) -> Result<(), InvalidPayload> {
        let update = Update::decode_v1(bytes).map_err(|_| InvalidPayload)?;
        self.0
            .transact_mut()
            .apply_update(update)
            .map_err(|_| InvalidPayload)
    }

    pub(crate) fn snapshot(&self) -> Vec<u8> {
        self.0
            .transact()
            .encode_state_as_update_v1(&StateVector::default())
    }

    pub(crate) fn vector(&self) -> Vec<u8> {
        self.0.transact().state_vector().encode_v1()
    }

    pub(crate) fn difference(&self, vector: &[u8]) -> Result<Vec<u8>, InvalidPayload> {
        let vector = StateVector::decode_v1(vector).map_err(|_| InvalidPayload)?;
        Ok(self.0.transact().encode_state_as_update_v1(&vector))
    }
}
