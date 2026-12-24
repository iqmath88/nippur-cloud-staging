# Timetable integration — 0.9.90
Source: iqmath88/school-timetable main, app version 0.9.49.0.
Vendor blobs:
- generator-worker.js: 74add12a8c02e4bab7240d46c18471629d3554c0
- mip-engine.js: afb3351ef7379dd7c7b8842106a9dd722685d152
- highs-engine.js: 45e0cafccc769c3abc613edafe0f2db6d1a20a55
- highs.wasm: 8d0d3d5cebf1a1efb231300d2d875e91ad7f2cb7 (pending transfer; do not enable fallback yet)

Integration contract:
- Use authoritative UUIDs for sections, grades, staff, subjects and assignments; never join by display name.
- Scope all input to selected academic year. Map day_of_week 1–7 to d0–d6, preserve stage-specific capacities.
- Worker assignments require id, teacherId, sectionId, subjectId, weeklyPeriods. Preserve teacherRules, subjectRules, advancedRules, fixedLessons and stageDayPeriods; reject incomplete inputs rather than silently dropping constraints.
- Worker output is a draft only. Independently validate before any activation. Never replace existing active timetable on generation failure.
- Existing attendance snapshots must remain immutable when timetable changes.
- Existing production reader returns subject_name and teacher_name but not authoritative subject/teacher IDs in timetable rows. Do not infer IDs from names. Inspect database schema and design scoped read interface before wiring.
- No production writes, grants, deployments or changes to existing attendance permissions in this phase.
- Release gates: verified WASM transfer, source/license review, worker fixture tests, full schedule validation, CSP/build assets, real browser tests, concurrency and activation authorization.
