-- =============================================================================
-- SYNTHETIC DEVELOPMENT DATA — LOCAL / STAGING ONLY. NEVER RUN IN PRODUCTION.
--
-- Pilot: NOV, one season, one team (Κορασίδες). All athletes, opponents and
-- rule values are fictional. Accounts use the reserved .test domain and a
-- shared local-only password documented in docs/development.md.
-- =============================================================================

do $$
declare
  dev_password constant text := 'NovPolo-dev-2026';

  u_super     constant uuid := '00000000-0000-4000-8000-000000000001';
  u_admin     constant uuid := '00000000-0000-4000-8000-000000000002';
  u_head      constant uuid := '00000000-0000-4000-8000-000000000003';
  u_assistant constant uuid := '00000000-0000-4000-8000-000000000004';

  v_org     constant uuid := '10000000-0000-4000-8000-000000000001';
  v_dept    constant uuid := '10000000-0000-4000-8000-000000000002';
  v_season  constant uuid := '10000000-0000-4000-8000-000000000003';
  v_age     constant uuid := '10000000-0000-4000-8000-000000000004';
  v_venue   constant uuid := '10000000-0000-4000-8000-000000000005';
  v_team    constant uuid := '10000000-0000-4000-8000-000000000006';
  v_ts      constant uuid := '10000000-0000-4000-8000-000000000007';
  v_league  constant uuid := '10000000-0000-4000-8000-000000000008';
  v_friendly constant uuid := '10000000-0000-4000-8000-000000000009';

  r record;
  v_athlete uuid;
  v_opponents uuid[] := array[]::uuid[];
  v_opp uuid;
  v_match uuid;
  v_plan_players jsonb := '[]'::jsonb;
  -- Matches every second Saturday around today: five played, three to come. The
  -- sixth («Αγωνιστική 6», 7–13 days ahead) gets the draft plan the e2e tests use.
  v_next_saturday date := current_date + 7 + (13 - extract(isodow from current_date + 7)::int) % 7;
  v_first_match   date := v_next_saturday - 5 * 14;
  i int := 0;
begin
  perform setseed(0.42); -- deterministic random attendance

  -- ---------------------------------------------------------------- accounts
  for r in
    select * from (values
      (u_super,     'super.admin@example.test',     'Super admin (συνθετικός)'),
      (u_admin,     'club.admin@example.test',      'Διαχειριστής ομίλου (συνθετικός)'),
      (u_head,      'head.coach@example.test',      'Ισιδώρα — προπονήτρια (συνθετικός)'),
      (u_assistant, 'assistant.coach@example.test', 'Βοηθός προπονήτρια (συνθετικός)')
    ) as t(id, email, full_name)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated', r.email,
            extensions.crypt(dev_password, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', r.full_name, 'locale', 'el'),
            now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), r.id, r.id::text,
            jsonb_build_object('sub', r.id::text, 'email', r.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;

  insert into public.platform_admins (user_id) values (u_super);

  -- ---------------------------------------------------------- organisation
  insert into public.organizations (id, name, name_en, short_name, slug)
  values (v_org, 'Ναυτικός Όμιλος Βουλιαγμένης', 'Nautical Club of Vouliagmeni', 'ΝΟΒ', 'nov');
  insert into public.departments (id, organization_id, name, name_en)
  values (v_dept, v_org, 'Τμήμα υδατοσφαίρισης', 'Water polo department');

  insert into public.organization_members (organization_id, user_id, role) values
    (v_org, u_admin, 'club_admin'),
    (v_org, u_head, 'member'),
    (v_org, u_assistant, 'member');

  insert into public.seasons (id, organization_id, name, starts_on, ends_on, status)
  values (v_season, v_org, '2026-27', '2026-09-01', '2027-06-30', 'active');

  insert into public.age_groups (id, organization_id, code, name_el, name_en, gender_scope, description, sort_order)
  values (v_age, v_org, 'KORASIDES', 'Κορασίδες', 'Korasides (girls)', 'female', 'Κορίτσια 15–17 (περιγραφικό, όχι κανόνας)', 10);

  insert into public.venues (id, organization_id, name, address, pool_length_m, pool_width_m, is_home)
  values (v_venue, v_org, 'Κολυμβητήριο ΝΟΒ (συνθετικό)', 'Συνθετική διεύθυνση', 25, 20, true);

  insert into public.teams (id, organization_id, department_id, name, name_en, short_name, gender, age_group_id, color)
  values (v_team, v_org, v_dept, 'Κορασίδες', 'Korasides', 'ΚΟΡ', 'female', v_age, '#0EA5B7');

  insert into public.team_seasons (id, organization_id, team_id, season_id, default_venue_id)
  values (v_ts, v_org, v_team, v_season, v_venue);

  insert into public.team_staff (team_season_id, user_id, role, starts_on, organization_id) values
    (v_ts, u_head, 'head_coach', '2026-09-01', v_org),
    (v_ts, u_assistant, 'assistant_coach', '2026-09-01', v_org);

  -- ---------------------------------------------------------------- athletes
  for r in
    select * from (values
      ('Δανάη',     'Αλεξίου',      date '2010-03-14', 'goalkeeper'::public.playing_position, 1),
      ('Ελπίδα',    'Βασιλείου',    date '2011-07-02', 'goalkeeper',     13),
      ('Μυρτώ',     'Γεωργαντά',    date '2009-11-21', 'goalkeeper',     15),
      ('Ιφιγένεια', 'Δημάκη',       date '2010-01-09', 'centre_forward',  2),
      ('Ναταλία',   'Ευαγγέλου',    date '2009-05-30', 'centre_forward',  7),
      ('Ραφαέλα',   'Ζαχαρίου',     date '2010-08-18', 'centre_back',     3),
      ('Σοφία',     'Ηλιοπούλου',   date '2011-02-26', 'centre_back',     9),
      ('Θεοπίστη',  'Θεοδωρίδου',   date '2010-06-11', 'driver',          4),
      ('Κλεοπάτρα', 'Ιωαννίδου',    date '2009-09-03', 'driver',          5),
      ('Λυδία',     'Καραγιάννη',   date '2011-04-15', 'driver',          6),
      ('Μελίνα',    'Λαμπράκη',     date '2010-12-01', 'wing',            8),
      ('Νεφέλη',    'Μαυρίδου',     date '2010-10-27', 'wing',           10),
      ('Ξανθή',     'Νικολάου',     date '2011-01-19', 'wing',           11),
      ('Ολυμπία',   'Ξενάκη',       date '2009-08-08', 'utility',        12),
      ('Πηνελόπη',  'Οικονόμου',    date '2010-05-22', 'utility',        14),
      ('Ρόδω',      'Παπαδοπούλου', date '2011-09-12', 'driver',         16),
      ('Σταυρούλα', 'Ρήγα',         date '2010-02-05', 'wing',           17),
      ('Τερψιχόρη', 'Σταματίου',    date '2009-12-17', 'centre_back',    18)
    ) as t(first_name, last_name, dob, pos, cap)
  loop
    v_athlete := gen_random_uuid();
    insert into public.athletes (id, organization_id, first_name, last_name, date_of_birth, position, default_cap_number,
                                 status, created_by)
    values (v_athlete, v_org, r.first_name, r.last_name, r.dob, r.pos, r.cap,
            case when r.cap = 17 then 'injured'::public.athlete_status else 'active' end, u_head);
    insert into public.athlete_team_assignments (athlete_id, team_season_id, roster_role, cap_number, starts_on, organization_id)
    values (v_athlete, v_ts, 'regular', r.cap, '2026-09-01', v_org);
  end loop;

  -- ---------------------------------------------------------------- training
  -- Until the end of the season, and always at least ten weeks ahead (e2e tests need upcoming sessions)
  perform public.create_training_series(v_ts, array[1,2,4,5]::smallint[], '2026-09-07',
                                        greatest(date '2027-06-18', current_date + 70),
                                        '18:00', '20:00', v_venue, 'Προπόνηση', 'Τεχνική, κολύμβηση, τακτική');

  update public.training_sessions set status = 'completed' where team_season_id = v_ts and ends_at < now();
  update public.training_sessions set status = 'cancelled', is_series_exception = true
   where team_season_id = v_ts and (starts_at at time zone 'Europe/Athens')::date = '2026-10-28'; -- national holiday

  -- attendance for completed sessions (as the assistant coach, for audit realism)
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_assistant, 'role', 'authenticated')::text, true);
  with base as (
    select s.id as sid, a.athlete_id as aid, random() as r1, random() as r2
    from public.training_sessions s
    cross join public.athlete_team_assignments a
    where s.team_season_id = v_ts and s.status = 'completed' and a.team_season_id = v_ts
  ), graded as (
    select sid, aid,
           case when r1 < 0.82 then 'present'::public.attendance_status
                when r2 < 0.35 then 'late'
                when r2 < 0.65 then 'excused'
                else 'absent' end as status,
           r2
    from base
  )
  insert into public.training_attendance (session_id, athlete_id, status, minutes_late, organization_id, team_season_id)
  select sid, aid, status, case when status = 'late' then 5 + floor(r2 * 40)::int end, v_org, v_ts
  from graded;
  perform set_config('request.jwt.claims', '', true);

  -- ------------------------------------------------------------ drills (synthetic examples)
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_head, 'role', 'authenticated')::text, true);
  for r in
    select * from (values
      ('Ζέσταμα 400μ μικτό', 'Κολύμβηση ελεύθερο, πλάτη, χέρια/πόδια με μπάλα', 'Προθέρμανση', 1, 12, array['swimming'], array['200μ ελεύθερο','100μ πλάτη','100μ head-up με μπάλα']),
      ('Πάσες σε τρίγωνο με κίνηση', 'Τρεις αθλήτριες, πάσα και αλλαγή θέσης', 'Ακρίβεια πάσας υπό κίνηση', 2, 10, array['passing'], array['Τρίγωνο 5μ','Πάσα και κολύμβηση στη θέση της παραλήπτριας','Αλλαγή φοράς κάθε 2 λεπτά']),
      ('Σουτ από 5μ με αντίπαλη', 'Σουτ μετά από ντρίπλα με παθητική άμυνα', 'Γρήγορη εκτέλεση', 3, 15, array['shooting','attack'], array['Γραμμή στα 7μ','Ντρίπλα προς τα 5μ','Σουτ στη γωνία που ορίζει η προπονήτρια']),
      ('6v5 περιστροφή 4-2', 'Παίκτρια παραπάνω, σχήμα 4-2 με γρήγορες πάσες', 'Δημιουργία ελεύθερου σουτ', 4, 20, array['man_up','tactical'], array['Θέσεις 4-2','Πάσες 1-2-3 και σουτ από τη 4','Επανάληψη με αλλαγή πλευράς']),
      ('Άμυνα M-drop', 'Άμυνα με πίεση στο κέντρο και βοήθειες', 'Κάλυψη κέντρου', 4, 15, array['defence','tactical'], array['Στήσιμο M-drop','Βοήθεια από τις ακραίες','Επιστροφή στον μαρκαρισμό']),
      ('Αντεπίθεση 3v2', 'Γρήγορη μετάβαση μετά από κλέψιμο', 'Ταχύτητα και απόφαση', 3, 12, array['counterattack','conditioning'], array['Έναρξη από κλέψιμο','Σπριντ 15μ','Ολοκλήρωση με σουτ ή πάσα'])
    ) as t(name, description, objective, difficulty, minutes, cats, steps)
  loop
    perform public.save_drill(null, v_org,
      jsonb_build_object('name', r.name, 'description', r.description, 'objective', r.objective, 'difficulty', r.difficulty,
                         'duration_minutes', r.minutes, 'instructions', to_jsonb(r.steps), 'equipment', '["μπάλες"]'::jsonb),
      (select array_agg(c.id) from public.drill_categories c where c.organization_id = v_org and c.code = any (r.cats)));
  end loop;
  perform set_config('request.jwt.claims', '', true);

  -- ------------------------------------------------------------ plays (synthetic examples, 25 m pool)
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_head, 'role', 'authenticated')::text, true);
  perform public.save_tactic(null, v_org,
    '{"name":"6v5 4-2 βασική κυκλοφορία","situation":"man_up_6v5","pool_length_m":25}'::jsonb,
    jsonb_build_array(
      jsonb_build_object('duration_ms', 1500, 'caption', 'Αρχικές θέσεις', 'data', jsonb_build_object(
        'tokens', '[{"id":"o1","kind":"own_gk","cap":1,"x":-11.7,"y":0},{"id":"o2","kind":"own","cap":2,"x":10,"y":-3},{"id":"o3","kind":"own","cap":3,"x":10,"y":3},{"id":"o4","kind":"own","cap":4,"x":7,"y":-6.5},{"id":"o5","kind":"own","cap":5,"x":6.5,"y":-2},{"id":"o6","kind":"own","cap":6,"x":6.5,"y":2},{"id":"o7","kind":"own","cap":7,"x":7,"y":6.5},{"id":"p1","kind":"opp_gk","cap":1,"x":11.9,"y":0},{"id":"p2","kind":"opp","cap":2,"x":10.7,"y":-2},{"id":"p3","kind":"opp","cap":3,"x":10.7,"y":2},{"id":"p4","kind":"opp","cap":4,"x":8.3,"y":-4},{"id":"p5","kind":"opp","cap":5,"x":8,"y":0},{"id":"p6","kind":"opp","cap":6,"x":8.3,"y":4},{"id":"ball","kind":"ball","cap":null,"x":6,"y":2.2}]'::jsonb,
        'arrows', '[{"id":"a1","kind":"pass","points":[6,2.2,6.5,-2]}]'::jsonb, 'texts', '[]'::jsonb, 'zones', '[]'::jsonb)),
      jsonb_build_object('duration_ms', 1200, 'caption', 'Πάσα στη 5', 'data', jsonb_build_object(
        'tokens', '[{"id":"o1","kind":"own_gk","cap":1,"x":-11.7,"y":0},{"id":"o2","kind":"own","cap":2,"x":10,"y":-3},{"id":"o3","kind":"own","cap":3,"x":10,"y":3},{"id":"o4","kind":"own","cap":4,"x":7,"y":-6.5},{"id":"o5","kind":"own","cap":5,"x":6.5,"y":-2},{"id":"o6","kind":"own","cap":6,"x":6.5,"y":2},{"id":"o7","kind":"own","cap":7,"x":7,"y":6.5},{"id":"p1","kind":"opp_gk","cap":1,"x":11.9,"y":0},{"id":"p2","kind":"opp","cap":2,"x":10.7,"y":-2},{"id":"p3","kind":"opp","cap":3,"x":10.7,"y":2},{"id":"p4","kind":"opp","cap":4,"x":8.3,"y":-3.4},{"id":"p5","kind":"opp","cap":5,"x":8,"y":-0.8},{"id":"p6","kind":"opp","cap":6,"x":8.3,"y":4},{"id":"ball","kind":"ball","cap":null,"x":6.5,"y":-2.3}]'::jsonb,
        'arrows', '[{"id":"a2","kind":"pass","points":[6.5,-2.3,7,-6.5]}]'::jsonb, 'texts', '[]'::jsonb, 'zones', '[]'::jsonb)),
      jsonb_build_object('duration_ms', 1200, 'caption', 'Σουτ από την 4', 'data', jsonb_build_object(
        'tokens', '[{"id":"o1","kind":"own_gk","cap":1,"x":-11.7,"y":0},{"id":"o2","kind":"own","cap":2,"x":10,"y":-3},{"id":"o3","kind":"own","cap":3,"x":10,"y":3},{"id":"o4","kind":"own","cap":4,"x":7,"y":-6.5},{"id":"o5","kind":"own","cap":5,"x":6.5,"y":-2},{"id":"o6","kind":"own","cap":6,"x":6.5,"y":2},{"id":"o7","kind":"own","cap":7,"x":7,"y":6.5},{"id":"p1","kind":"opp_gk","cap":1,"x":11.9,"y":-0.8},{"id":"p2","kind":"opp","cap":2,"x":10.7,"y":-2.4},{"id":"p3","kind":"opp","cap":3,"x":10.7,"y":2},{"id":"p4","kind":"opp","cap":4,"x":8.3,"y":-4.8},{"id":"p5","kind":"opp","cap":5,"x":8,"y":-1},{"id":"p6","kind":"opp","cap":6,"x":8.3,"y":4},{"id":"ball","kind":"ball","cap":null,"x":7.2,"y":-6.2}]'::jsonb,
        'arrows', '[{"id":"a3","kind":"shot","points":[7.2,-6.2,12.4,1.2]}]'::jsonb, 'texts', '[]'::jsonb, 'zones', '[]'::jsonb))
    ));
  perform public.save_tactic(null, v_org,
    '{"name":"Άμυνα M-drop","situation":"defence_m_drop","pool_length_m":25}'::jsonb,
    jsonb_build_array(jsonb_build_object('duration_ms', 1500, 'caption', null, 'data', jsonb_build_object(
      'tokens', '[{"id":"o1","kind":"own_gk","cap":1,"x":-11.7,"y":0},{"id":"o2","kind":"own","cap":2,"x":-10.3,"y":0},{"id":"o3","kind":"own","cap":3,"x":-9.3,"y":-5.5},{"id":"o4","kind":"own","cap":4,"x":-9.3,"y":5.5},{"id":"o5","kind":"own","cap":5,"x":-8,"y":-2.5},{"id":"o6","kind":"own","cap":6,"x":-8,"y":2.5},{"id":"o7","kind":"own","cap":7,"x":-6.5,"y":0},{"id":"p1","kind":"opp_gk","cap":1,"x":11.9,"y":0},{"id":"p2","kind":"opp","cap":2,"x":-10.5,"y":0},{"id":"p3","kind":"opp","cap":3,"x":-9.5,"y":-7},{"id":"p4","kind":"opp","cap":4,"x":-9.5,"y":7},{"id":"p5","kind":"opp","cap":5,"x":-5.5,"y":-5},{"id":"p6","kind":"opp","cap":6,"x":-5,"y":0},{"id":"p7","kind":"opp","cap":7,"x":-5.5,"y":5},{"id":"ball","kind":"ball","cap":null,"x":-4.6,"y":0}]'::jsonb,
      'arrows', '[]'::jsonb, 'texts', '[]'::jsonb, 'zones', '[]'::jsonb))));
  perform set_config('request.jwt.claims', '', true);

  -- ------------------------------------------------------------ competitions
  insert into public.competitions (id, organization_id, season_id, name, level, gender, birth_year_from, birth_year_to,
                                   roster_min, roster_max, field_players, periods, period_seconds, overtime_rule,
                                   shootout_shooters, timeouts_per_team, cap_number_min, cap_number_max, goalkeeper_caps, rules_notes)
  values (v_league, v_org, v_season, 'Πρωτάθλημα Κορασίδων (συνθετικό)', 'youth', 'female', 2009, 2011,
          7, 13, 6, 4, 420, 'penalty_shootout', 5, 2, 1, 15, '{1,13}',
          'SYNTHETIC — confirm all rules with the club before real use.');

  insert into public.competitions (id, organization_id, season_id, name, level, gender,
                                   roster_min, roster_max, field_players, periods, period_seconds, overtime_rule,
                                   cap_number_min, cap_number_max, goalkeeper_caps, rules_notes)
  values (v_friendly, v_org, v_season, 'Φιλικοί αγώνες (συνθετικό)', 'friendly', 'female',
          7, 15, 6, 4, 420, 'none', 1, 20, '{1,13}', 'SYNTHETIC — friendly matches, relaxed roster.');

  -- --------------------------------------------------------------- opponents
  for r in
    select * from (values
      ('Ναυτικός Όμιλος Ακτής', 'Ν.Ο. Ακτής', 'Ακτή'),
      ('Αθλητικός Όμιλος Λιμένος', 'Α.Ο. Λιμένος', 'Λιμένας'),
      ('Όμιλος Φιλάθλων Πευκών', 'Ο.Φ. Πευκών', 'Πεύκα'),
      ('Κολυμβητικός Σύλλογος Αμμουδιάς', 'Κ.Σ. Αμμουδιάς', 'Αμμουδιά')
    ) as t(club, short, city)
  loop
    v_opp := gen_random_uuid();
    insert into public.opponents (id, organization_id, club_name, team_name, short_name, city, country, notes)
    values (v_opp, v_org, r.club || ' (συνθετικός)', 'Κορασίδες', r.short, r.city, 'GR', null);
    v_opponents := v_opponents || v_opp;
  end loop;

  -- ----------------------------------------------------------------- matches
  for i in 0..7 loop
    v_match := gen_random_uuid();
    insert into public.matches (id, organization_id, team_season_id, opponent_id, competition_id, round_label, starts_at,
                                venue_id, venue_text, is_home, status, own_score, opponent_score, created_by)
    values (
      v_match, v_org, v_ts, v_opponents[(i % 4) + 1],
      case when i = 3 then v_friendly else v_league end,
      case when i = 3 then null else 'Αγωνιστική ' || (i + 1) end,
      (v_first_match + i * 14 + time '17:00') at time zone 'Europe/Athens',
      case when i % 2 = 0 then v_venue end,
      case when i % 2 = 1 then 'Κολυμβητήριο αντιπάλου' end,
      i % 2 = 0,
      case when v_first_match + i * 14 < current_date then 'finished'::public.match_status else 'scheduled' end,
      case when v_first_match + i * 14 < current_date then 8 + (i % 4) end,
      case when v_first_match + i * 14 < current_date then 5 + ((i * 3) % 6) end,
      u_head
    );
  end loop;

  -- Three past league matches with a synthetic, verified event log (for analytics demos)
  declare
    m record;
    field uuid[];
    gk uuid;
    k int;
    r1 float;
    outcome public.shot_outcome;
    sit public.play_situation;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u_head, 'role', 'authenticated')::text, true);
    for m in
      select id from public.matches where team_season_id = v_ts and status = 'finished' and competition_id = v_league order by starts_at limit 3
    loop
      insert into public.match_roster (match_id, athlete_id, cap_number, is_starter, is_goalkeeper)
      select m.id, a.id, a.default_cap_number, a.default_cap_number <= 7, a.position = 'goalkeeper'
      from public.athletes a where a.organization_id = v_org and a.default_cap_number <= 13 and a.status = 'active';
      select array_agg(athlete_id) into field from public.match_roster where match_id = m.id and not is_goalkeeper;
      select athlete_id into gk from public.match_roster where match_id = m.id and is_goalkeeper and is_starter;

      for k in 1..22 loop -- NOV shots
        r1 := random();
        outcome := case when r1 < 0.36 then 'goal' when r1 < 0.64 then 'saved' when r1 < 0.88 then 'missed' else 'blocked' end;
        r1 := random();
        sit := case when r1 < 0.68 then 'even' when r1 < 0.84 then 'man_up' when r1 < 0.95 then 'counterattack' else 'penalty' end;
        insert into public.match_events (id, match_id, period, clock_seconds, side, type, actor_athlete_id, secondary_athlete_id, shot_outcome, situation, location_x, location_y)
        values (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, floor(random() * 420)::int, 'own', 'shot',
                field[1 + floor(random() * cardinality(field))::int],
                case when outcome = 'goal' and random() < 0.5 then field[1 + floor(random() * cardinality(field))::int] end,
                outcome, sit,
                case when sit = 'penalty' then 7.5 else round((3 + random() * 7)::numeric, 2) end,
                case when sit = 'penalty' then 0 else round((random() * 12 - 6)::numeric, 2) end);
      end loop;
      -- an assist can never be the shooter
      update public.match_events set secondary_athlete_id = null
       where match_id = m.id and secondary_athlete_id = actor_athlete_id;

      for k in 1..18 loop -- opponent shots on our goalkeeper
        r1 := random();
        outcome := case when r1 < 0.3 then 'goal' when r1 < 0.68 then 'saved' when r1 < 0.9 then 'missed' else 'blocked' end;
        insert into public.match_events (id, match_id, period, clock_seconds, side, type, goalkeeper_athlete_id, secondary_athlete_id, shot_outcome, situation, location_x, location_y)
        values (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, floor(random() * 420)::int, 'opponent', 'shot', gk,
                case when outcome = 'blocked' then field[1 + floor(random() * cardinality(field))::int] end,
                outcome, case when random() < 0.15 then 'man_down'::public.play_situation else 'even' end,
                round((-3 - random() * 7)::numeric, 2), round((random() * 12 - 6)::numeric, 2));
      end loop;

      for k in 1..6 loop
        insert into public.match_events (id, match_id, period, side, type, actor_athlete_id)
        values (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, 'own', 'steal', field[1 + floor(random() * cardinality(field))::int]),
               (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, 'own', 'turnover', field[1 + floor(random() * cardinality(field))::int]);
      end loop;
      for k in 1..4 loop
        insert into public.match_events (id, match_id, period, side, type, actor_athlete_id, situation)
        values (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, 'own', 'exclusion', field[1 + floor(random() * cardinality(field))::int], 'even');
        insert into public.match_events (id, match_id, period, side, type, secondary_athlete_id, situation)
        values (gen_random_uuid(), m.id, 1 + floor(random() * 4)::int, 'opponent', 'exclusion', field[1 + floor(random() * cardinality(field))::int], 'even');
      end loop;
      insert into public.match_events (id, match_id, period, side, type, secondary_athlete_id)
      values (gen_random_uuid(), m.id, 3, 'opponent', 'penalty_foul', field[1]);

      update public.matches set stats_status = 'in_progress', tracking_level = 'full' where id = m.id;
      perform public.verify_match_stats(m.id);
    end loop;
    perform set_config('request.jwt.claims', '', true);
  end;

  -- One upcoming league match with a draft preparation plan
  select m.id into v_match from public.matches m
   where m.team_season_id = v_ts and m.status = 'scheduled' and m.competition_id = v_league
   order by m.starts_at limit 1;

  if v_match is not null then
    select jsonb_agg(jsonb_build_object(
             'athlete_id', a.id,
             'cap_number', a.default_cap_number,
             'is_starter', a.default_cap_number in (1, 2, 3, 4, 5, 6, 7),
             'is_goalkeeper', a.position = 'goalkeeper'))
      into v_plan_players
    from public.athletes a
    where a.organization_id = v_org and a.default_cap_number <= 13 and a.status = 'active';

    perform public.save_match_plan(v_match,
      'Συνθετικές σημειώσεις: έμφαση στην άμυνα ζώνης και στις αντεπιθέσεις.',
      'Συνθετικός αντίπαλος: γρήγορες αντεπιθέσεις, δυνατό κέντρο.',
      v_plan_players);
  end if;
end;
$$;

-- ------------------------------------------------------------------ ergometrics
-- Three synthetic testing days with a gentle improvement trend (demo data only).
do $$
declare
  v_ts uuid;
  v_s uuid;
  d record;
  a record;
  t record;
  v_val numeric;
begin
  select ts.id into v_ts from public.team_seasons ts join public.teams tm on tm.id = ts.team_id where tm.name = 'Κορασίδες' limit 1;
  if v_ts is null then return; end if;
  perform setseed(0.42);
  for d in
    select * from (values
      (date '2026-09-15', 'Αρχική αξιολόγηση', 0, array['swim_25_free', 'swim_50_free', 'swim_200_free', 'water_jump']),
      (date '2026-10-20', 'Ενδιάμεσο τεστ Οκτωβρίου', 1, array['swim_25_free', 'swim_50_free', 'water_jump', 'shot_velocity']),
      (date '2026-11-24', 'Τεστ Νοεμβρίου', 2, array['swim_25_free', 'swim_50_free', 'swim_200_free', 'water_jump', 'shot_velocity'])
    ) as x(test_date, title, step, codes)
  loop
    v_s := gen_random_uuid();
    insert into public.ergo_sessions (id, team_season_id, test_date, title, notes)
    values (v_s, v_ts, d.test_date, d.title, 'Συνθετικά δεδομένα επίδειξης.');
    insert into public.ergo_session_tests (session_id, test_id, position)
    select v_s, et.id, (array_position(d.codes, et.code) - 1)::smallint
    from public.ergo_tests et join public.team_seasons ts on ts.organization_id = et.organization_id
    where ts.id = v_ts and et.code = any (d.codes);

    for a in
      select ath.id, ath.default_cap_number as cap, ath.position
      from public.athlete_team_assignments ata join public.athletes ath on ath.id = ata.athlete_id
      where ata.team_season_id = v_ts and ath.status = 'active'
    loop
      for t in select st.test_id, et.code from public.ergo_session_tests st join public.ergo_tests et on et.id = st.test_id where st.session_id = v_s
      loop
        continue when random() < 0.08; -- someone missed a test
        -- ability from the cap number (deterministic), trend per step, small noise
        v_val := case t.code
          when 'swim_25_free'  then 14.6 + (a.cap % 7) * 0.35 - d.step * 0.18 + random() * 0.3
          when 'swim_50_free'  then 32.0 + (a.cap % 7) * 0.8  - d.step * 0.4  + random() * 0.6
          when 'swim_200_free' then 152  + (a.cap % 7) * 3.5  - d.step * 2.0  + random() * 3
          when 'water_jump'    then 38   + ((a.cap * 3) % 11) + d.step * 1.5  + random() * 2
          when 'shot_velocity' then 44   + ((a.cap * 5) % 9)  + d.step * 0.8  + random() * 1.5
        end;
        if a.position = 'goalkeeper' and t.code = 'shot_velocity' then continue; end if;
        insert into public.ergo_results (session_id, test_id, athlete_id, value)
        values (v_s, t.test_id, a.id, round(v_val, case when t.code = 'water_jump' then 0 when t.code = 'shot_velocity' then 1 else 2 end));
      end loop;
    end loop;
  end loop;
end;
$$;

-- A synthetic CSS & RSA testing day: 100 m + 300 m (or 400 m) for CSS, and
-- 5 × 20 m with a 5″ stop for RSA (club protocol; demo values only).
do $$
declare
  v_ts uuid;
  v_s uuid := gen_random_uuid();
  a record;
  v_100 numeric;
  v_base numeric;
  k int;
  codes text[] := array['swim_100_free', 'swim_300_free', 'swim_400_free', 'rsa_20_1', 'rsa_20_2', 'rsa_20_3', 'rsa_20_4', 'rsa_20_5'];
begin
  select ts.id into v_ts from public.team_seasons ts join public.teams tm on tm.id = ts.team_id where tm.name = 'Κορασίδες' limit 1;
  if v_ts is null then return; end if;
  perform setseed(0.17);
  insert into public.ergo_sessions (id, team_season_id, test_date, title, notes)
  values (v_s, v_ts, date '2026-12-01', 'CSS & RSA', 'Συνθετικά δεδομένα επίδειξης. 100μ + 300/400μ και 5 × 20μ (5″ στάση).');
  insert into public.ergo_session_tests (session_id, test_id, position)
  select v_s, et.id, (array_position(codes, et.code) - 1)::smallint
  from public.ergo_tests et join public.team_seasons ts on ts.organization_id = et.organization_id
  where ts.id = v_ts and et.code = any (codes);

  for a in
    select ath.id, ath.default_cap_number as cap
    from public.athlete_team_assignments ata join public.athletes ath on ath.id = ata.athlete_id
    where ata.team_season_id = v_ts and ath.status = 'active'
  loop
    v_100 := 72 + (a.cap % 7) * 2.2 + random()::numeric * 2;
    insert into public.ergo_results (session_id, test_id, athlete_id, value)
    select v_s, et.id, a.id, round(v_100, 2) from public.ergo_tests et
    join public.team_seasons ts on ts.organization_id = et.organization_id
    where ts.id = v_ts and et.code = 'swim_100_free';
    -- most swim 300 m, every third cap number swims 400 m
    insert into public.ergo_results (session_id, test_id, athlete_id, value)
    select v_s, et.id, a.id,
           round(case when a.cap % 3 = 0 then v_100 * 4.55 else v_100 * 3.45 end + random()::numeric * 6, 2)
    from public.ergo_tests et join public.team_seasons ts on ts.organization_id = et.organization_id
    where ts.id = v_ts and et.code = case when a.cap % 3 = 0 then 'swim_400_free' else 'swim_300_free' end;

    v_base := 12.3 + (a.cap % 7) * 0.35;
    for k in 1..5 loop
      insert into public.ergo_results (session_id, test_id, athlete_id, value)
      select v_s, et.id, a.id, round(v_base + (k - 1) * (0.15 + (a.cap % 4) * 0.08) + random()::numeric * 0.4, 2)
      from public.ergo_tests et join public.team_seasons ts on ts.organization_id = et.organization_id
      where ts.id = v_ts and et.code = 'rsa_20_' || k;
    end loop;
  end loop;
end;
$$;

-- ------------------------------------------------------------------ training focus, intensity, ratings (synthetic)
update public.training_sessions s set
  focus = case extract(isodow from s.starts_at at time zone 'Europe/Athens')
            when 1 then array['swimming', 'technique']
            when 2 then array['tactics', 'shooting']
            when 4 then array['physical', 'swimming']
            else array['game', 'tactics'] end,
  intensity = 2 * (case extract(isodow from s.starts_at at time zone 'Europe/Athens')
            when 1 then 3 when 2 then 4 when 4 then 5 else 3 end
          + case when extract(week from s.starts_at) :: int % 4 = 0 then -1 else 0 end)
from public.teams tm join public.team_seasons ts on ts.team_id = tm.id
where s.team_season_id = ts.id and tm.name = 'Κορασίδες';
update public.training_sessions
   set rating = 3 + (extract(day from starts_at)::int % 3)
 where status = 'completed';

-- A synthetic plan on the next three upcoming sessions (for session mode demos)
insert into public.session_blocks (session_id, position, title, minutes, drill_id, notes)
select s.id, b.pos, b.title, b.minutes,
       (select d.id from public.drills d where d.organization_id = s.organization_id and d.name = b.drill limit 1), b.notes
from (select id, organization_id from public.training_sessions
      where status = 'scheduled' and starts_at > now() order by starts_at limit 3) s
cross join (values
  (0, 'Ζέσταμα στο νερό', 15, null, 'Ελεύθερο 400μ, eggbeater 4×30″.'),
  (1, 'Πάσες σε κίνηση', 15, null, 'Ζευγάρια, πάσα με το αδύνατο χέρι.'),
  (2, 'Αντεπίθεση', 20, 'Αντεπίθεση 3v2', null),
  (3, 'Παίκτρια παραπάνω 6v5', 25, null, 'Κυκλοφορία 4-2, σουτ από τη θέση 4.'),
  (4, 'Διπλό παιχνίδι', 30, null, null),
  (5, 'Αποθεραπεία', 10, null, 'Χαλαρό κολύμπι και διατάσεις.')
) as b(pos, title, minutes, drill, notes);

-- ------------------------------------------------------------------ ergometric targets (synthetic club standards)
insert into public.ergo_targets (test_id, age_group_id, target_value, basic_value)
select et.id, tm.age_group_id, x.target, x.basic
from public.teams tm
join public.ergo_tests et on et.organization_id = tm.organization_id
join (values
  ('swim_25_free', 14.80, 15.60), ('swim_50_free', 32.50, 34.50), ('swim_200_free', 155.00, 165.00),
  ('water_jump', 45, 40), ('shot_velocity', 50, 46)
) as x(code, target, basic) on x.code = et.code
where tm.name = 'Κορασίδες';
