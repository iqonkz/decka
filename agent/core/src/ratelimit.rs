//! Fixed-window rate limiter keyed by string (IP address, socket id, ...).

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct RateLimiter {
    max: u32,
    window: Duration,
    entries: Mutex<HashMap<String, (Instant, u32)>>,
}

impl RateLimiter {
    pub fn new(max: u32, window: Duration) -> RateLimiter {
        RateLimiter { max, window, entries: Mutex::new(HashMap::new()) }
    }

    /// Returns true if the call is within the limit (and counts it).
    pub fn check(&self, key: &str) -> bool {
        self.check_at(key, Instant::now())
    }

    /// True if the key already used up its allowance in the current window (does not count).
    pub fn exhausted(&self, key: &str) -> bool {
        let now = Instant::now();
        let mut entries = self.entries.lock().unwrap();
        entries.retain(|_, (start, _)| now.saturating_duration_since(*start) < self.window);
        entries.get(key).is_some_and(|(_, n)| *n >= self.max)
    }

    fn check_at(&self, key: &str, now: Instant) -> bool {
        let mut entries = self.entries.lock().unwrap();
        entries.retain(|_, (start, _)| now.saturating_duration_since(*start) < self.window);
        let entry = entries.entry(key.to_string()).or_insert((now, 0));
        if entry.1 < self.max {
            entry.1 += 1;
            true
        } else {
            false
        }
    }
}

/// T38.3: sockets that have not proven themselves yet: at most this many of one address, and this many together.
pub const PENDING_PER_ADDRESS: u32 = 8;
pub const PENDING_TOTAL: u32 = 64;

#[derive(Default)]
pub struct PendingGate {
    counts: Mutex<HashMap<IpAddr, u32>>,
}

/// A place among the sockets before the handshake; dropping it frees the place.
pub struct Pending {
    gate: Arc<PendingGate>,
    address: IpAddr,
}

impl PendingGate {
    /// `None`: no place is free for this address; the socket is to be closed at once.
    pub fn enter(self: &Arc<Self>, address: IpAddr) -> Option<Pending> {
        let mut counts = self.counts.lock().unwrap();
        if counts.values().sum::<u32>() >= PENDING_TOTAL || counts.get(&address).is_some_and(|n| *n >= PENDING_PER_ADDRESS) {
            return None;
        }
        *counts.entry(address).or_default() += 1;
        drop(counts);
        Some(Pending { gate: self.clone(), address })
    }
}

impl Drop for Pending {
    fn drop(&mut self) {
        let mut counts = self.gate.counts.lock().unwrap();
        if let Some(n) = counts.get_mut(&self.address) {
            *n -= 1;
            if *n == 0 {
                counts.remove(&self.address);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn eight_pending_of_an_address_and_sixty_four_together() {
        let gate = Arc::new(PendingGate::default());
        let ip = |n: u8| IpAddr::from([192, 168, 1, n]);
        let mut first: Vec<Pending> = (0..PENDING_PER_ADDRESS).map(|_| gate.enter(ip(1)).expect("a free place")).collect();
        assert!(gate.enter(ip(1)).is_none());
        first.pop();
        first.push(gate.enter(ip(1)).expect("the place that was freed"));
        // Seven more addresses fill the rest; then nobody else gets in.
        let rest: Vec<Pending> = (2..=8).flat_map(|n| (0..PENDING_PER_ADDRESS).map(move |_| n)).map(|n| gate.enter(ip(n)).expect("a free place")).collect();
        assert_eq!(first.len() + rest.len(), PENDING_TOTAL as usize);
        assert!(gate.enter(ip(200)).is_none());
        drop(rest);
        assert!(gate.enter(ip(200)).is_some());
        drop(first);
        assert!(gate.counts.lock().unwrap().is_empty());
    }

    #[test]
    fn allows_max_then_blocks_then_resets_after_window() {
        let limiter = RateLimiter::new(3, Duration::from_secs(60));
        let t0 = Instant::now();
        assert!(limiter.check_at("ip", t0));
        assert!(limiter.check_at("ip", t0));
        assert!(limiter.check_at("ip", t0));
        assert!(!limiter.check_at("ip", t0 + Duration::from_secs(59)));
        assert!(limiter.check_at("ip", t0 + Duration::from_secs(60)));
    }

    #[test]
    fn keys_are_independent() {
        let limiter = RateLimiter::new(1, Duration::from_secs(60));
        let t0 = Instant::now();
        assert!(limiter.check_at("a", t0));
        assert!(!limiter.check_at("a", t0));
        assert!(limiter.check_at("b", t0));
    }
}
