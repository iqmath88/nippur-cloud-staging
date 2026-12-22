# Nippur Cloud Staging 0.9.65.0

Synthetic data only. Connected exclusively to the isolated Supabase staging project. No school records or secret keys. 0.9.65.0 uses 60-second foreground polling when there are no local drafts; offline writes are blocked and never replayed. Expired sessions require sign-in. In-flight writes with an uncertain response require a fresh read before retrying. No tokens or records stored persistently.

Run `node tests/sync.test.mjs` for transport and synchronization tests. Device acceptance: sign in with the four synthetic accounts, verify manager/teacher grade update visibility, stale edits, offline reconnect, and logout. Never enter production credentials or real student information.


### 0.9.68.0 — Student registry (staging only)
Manager-only section creation, student creation and rename (revision-checked). No direct table mutation grants. Student transfer and official attendance/warning calculations intentionally deferred. Individual authorized student card can be printed on A4; only loaded records, not an official report. Run `node --test tests/*.test.mjs` and `tests/registry-rollback.sql` on the isolated staging project after applying `migrations/068_student_registry.sql`. The latter rolls back test records. Physical print layout still needs verification on iPad and Android.


### 0.9.69.0 — Student transfer
Dedicated manager-only workspace within the student area. Same-school transfers retain the student ID, attendance and grades; a revision-checked transaction records source, destination, timestamp, actor and reason. Previous grades are marked historical and visible only to the manager; other assigned teachers can enter new subjects but cannot replace a historical grade in the same subject until a multi-assessment model exists. No deletion or new paid resources. The migration and transactional rollback test are in migrations/069_student_transfer.sql and tests/transfer-rollback.sql.


### 0.9.70.0 — Student lifecycle
Manager-only enrollment status changes with reason and immutable edit history. Active, archived, withdrawn, graduated and deregistered states can be reversed by a manager. Non-active students remain visible to administrators for historical review, but are excluded from new attendance, grading and transfers. Teachers see only active assigned students. Names remain editable with audit history. Section filter uses existing section labels (no separate grade dimension yet). Existing polling remains enabled.

### 0.9.71.0 — Batch workflows
Manager-only UTF-8 CSV/Excel-export import; one column, up to 100 names, explicit preview and confirmation. Duplicate names in a section are flagged for individual review. Manager/deputy daily attendance per section with explicit status changes, revision checks and atomic rollback on conflict; no automatic retry. Printable A4 non-official daily report from saved records only. Manager assignment list and section counts. Apply 071_batch_workflows.sql to staging only and verify with batch-rollback.sql. No production data or Android rebuild.

### 0.9.72.0 — Staff planning (staging)
Manager: register profiles for existing active teacher accounts, add subjects, assign section/subject and weekly periods through the existing permission function. Teachers see their own card and assignments only; deputies have no staff-management module. Unspecified workloads remain visibly incomplete. Individual allocation is 1–35 periods; no official workload ceiling or timetable generation is assumed. Existing section labels remain the school structure. Revoking an assignment removes its planning workload, not grades. No real records or production keys.

### 0.9.73.0 — Cloud timetable pilot
Uses the existing school-timetable worker for bounded local generation, with weekly workload, school-wide day capacity, teacher daily maximum and blocked days. The manager previews and publishes; server validates complete workload, collisions, day limits and revision/source consistency. Deputy reads the school timetable; teacher reads only currently assigned own lessons. Full original advanced constraints, per-grade day overrides, manual edits and printing are deferred. No production integration or Android rebuild. Apply 073_cloud_timetable.sql only to staging.

### 0.9.74.0 — Backup migration rehearsal (staging only)
The manager can locally preview the original timetable JSON and a year-scoped Masar export (export-masar-2026.sql). Original data stays on the device. The only write RPC accepts counts, generates independent fictional records, and is atomic and idempotent per school. Lesson attendance is maintained separately in a private rehearsal table; not an official attendance record. Staff, workload, schedule, grades and warnings are preview-only; account linking and production import must be completed before real transfer. Do not send real records to staging. No source database writes.
