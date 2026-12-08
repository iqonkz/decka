# apk-update fixtures — TEST ONLY

Fixtures for `agent/core/tests/apk_update.rs` (the phone app update from the PC).

- `TEST-ONLY-updater.key` / `TEST-ONLY-updater.key.pub` — a minisign key pair made with `tauri signer generate`
  **for these tests only**. The private key is public on purpose and has no password. It is **not** the release key:
  the agent's code knows only `UPDATE_PUBKEY` (`agent/core/src/apk_update.rs`), and a test checks that this key
  refuses everything signed here and that no agent source names the test key.
- `SHA256SUMS.aisana.txt` + `.sig`, `Aisana-9.9.0.apk` — a release under the current name.
- `SHA256SUMS.txt` + `.sig`, `Decka-9.9.0.apk` — a release under the old name (before T48.3).
- `SHA256SUMS.foreign.sig` — a signature by yet another key; it must be refused.

Never sign anything real with the test key, and never put the release key here.
To re-sign after a change: `npx tauri signer sign -f TEST-ONLY-updater.key -p "" <file>` (from `agent/`).
