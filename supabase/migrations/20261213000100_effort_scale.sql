-- Session effort (training_sessions.intensity) moves from 1–5 to the 1–10 effort
-- scale the head coach uses (κλίμακα κόπωσης, CR-10 style). Existing values are
-- doubled so planned load (minutes × intensity) keeps its week-to-week shape.
alter table public.training_sessions drop constraint training_sessions_intensity_check;
update public.training_sessions set intensity = intensity * 2 where intensity is not null;
alter table public.training_sessions
  add constraint training_sessions_intensity_check check (intensity between 1 and 10);
comment on column public.training_sessions.intensity is 'Coach-set session effort, 1 (very light) – 10 (maximal)';
