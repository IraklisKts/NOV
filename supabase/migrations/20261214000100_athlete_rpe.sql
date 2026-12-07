-- Per-athlete perceived effort (RPE, 1–10) for a session, entered by the coach in
-- the attendance list after the session. Only for athletes who trained (present /
-- late). Used for session-RPE load (minutes × RPE) and overload warnings.
-- Decision: product owner / head coach, 2026-12-07 (club approval of the field pending).
alter table public.training_attendance
  add column rpe smallint check (rpe between 1 and 10),
  add constraint training_attendance_rpe_trained check (rpe is null or status in ('present', 'late'));
comment on column public.training_attendance.rpe is 'Athlete perceived effort for the session, 1 (very light) – 10 (maximal)';
