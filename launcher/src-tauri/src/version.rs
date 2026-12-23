// Stable Windows releases use three version fields. Windows can add a fourth.
fn numbers(value: &str) -> Option<[u32; 4]> {
    let mut parts = [0; 4];
    let mut count = 0;
    for (i, part) in value.trim().trim_start_matches(['v', 'V']).split('.').enumerate() {
        *parts.get_mut(i)? = part.parse().ok()?;
        count += 1;
    }
    (count >= 3).then_some(parts)
}

pub fn available(latest: &str, installed: Option<&str>) -> bool {
    match (numbers(latest), installed.and_then(numbers)) {
        (Some(remote), Some(local)) => remote > local,
        _ => false,
    }
}

pub fn supported(release: &str) -> bool {
    numbers(release).is_some_and(|version| version >= [1, 0, 19, 0])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_versions_only() {
        assert!(!supported("v1.0.18"));
        assert!(!supported("1.0.19-beta"));
        assert!(supported("v1.0.19"));
        assert!(supported("1.1.0"));
    }
    #[test]
    fn never_downgrade_or_guess() {
        assert!(!available("1.0.18", Some("1.0.19")));
        assert!(!available("v1.0.19", Some("1.0.19.0")));
        assert!(!available("v1.0.19", None));
        assert!(!available("v1.0.19", Some("Version inconnue")));
        assert!(available("v1.0.19", Some("1.0.9")));
    }
}
