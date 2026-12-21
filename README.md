# Nippur Cloud Staging 0.9.65.0

Synthetic data only. Connected exclusively to the isolated Supabase staging project. No school records or secret keys. 0.9.65.0 uses 60-second foreground polling when there are no local drafts; offline writes are blocked and never replayed. Expired sessions require sign-in. In-flight writes with an uncertain response require a fresh read before retrying. No tokens or records stored persistently.

Run `node tests/sync.test.mjs` for transport and synchronization tests. Device acceptance: sign in with the four synthetic accounts, verify manager/teacher grade update visibility, stale edits, offline reconnect, and logout. Never enter production credentials or real student information.
