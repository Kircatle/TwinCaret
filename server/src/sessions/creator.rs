use sha2::{Digest, Sha256};

const DOMAIN: &[u8] = b"twincaret:session-creator:";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Role {
    Creator,
    Guest,
}

impl Role {
    pub(crate) fn of<'a>(session: &str, keys: impl IntoIterator<Item = &'a str>) -> Self {
        if keys.into_iter().any(|key| session_id(key) == session) {
            Self::Creator
        } else {
            Self::Guest
        }
    }
}

pub(super) fn generate_key() -> String {
    format!("{:032x}", rand::random::<u128>())
}

pub(super) fn session_id(key: &str) -> String {
    let digest = Sha256::new()
        .chain_update(DOMAIN)
        .chain_update(key)
        .finalize();
    digest[..16]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_generated_key_confirms_its_session() {
        let key = generate_key();
        let id = session_id(&key);
        assert!(id.len() == 32 && id.bytes().all(|byte| byte.is_ascii_hexdigit()));
        assert_ne!(generate_key(), key);
        assert_eq!(Role::of(&id, ["forged", key.as_str()]), Role::Creator);
        assert_eq!(Role::of(&id, []), Role::Guest);
        assert_eq!(Role::of(&id, [id.as_str(), "forged"]), Role::Guest);
        assert_eq!(
            Role::of(&session_id(&generate_key()), [key.as_str()]),
            Role::Guest
        );
    }

    #[test]
    fn derivation_is_stable() {
        // Changing the derivation demotes the creators of live sessions.
        assert_eq!(
            session_id("0123456789abcdef0123456789abcdef"),
            "59c7d2d4dce4cc8e65c695298f407e14"
        );
    }
}
