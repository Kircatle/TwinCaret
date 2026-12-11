use std::io::{self, Read, Write};
use yrs::updates::decoder::Decode;
use yrs::{Doc, ReadTxn, StateVector, Text, Transact, Update};

fn main() {
    let mut input = Vec::new();
    io::stdin().read_to_end(&mut input).unwrap();
    let doc = Doc::new();
    let text = doc.get_or_insert_text("code");
    let mut txn = doc.transact_mut();
    text.insert(&mut txn, 0, "Rust🦀");
    for _ in 0..2 {
        txn.apply_update(Update::decode_v1(&input).unwrap())
            .unwrap();
    }
    let merged = txn.encode_state_as_update_v1(&StateVector::default());
    io::stdout().write_all(&merged).unwrap();
}
