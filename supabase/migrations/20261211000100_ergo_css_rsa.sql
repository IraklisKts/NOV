-- =============================================================================
-- CSS and RSA tests (from the club's own test sheets, performance only).
--
-- CSS (critical swim speed) is derived in the app from two timed distances of
-- the same athlete on the same testing day (e.g. 100 m + 300/400 m, or
-- 200 m + 400 m): CSS = (d_long − d_short) / (t_long − t_short). So the only
-- new distance is 300 m.
--
-- RSA (repeated sprint ability) is 5 × 20 m at maximum speed with a 5″ stop;
-- each sprint is its own test so it can be entered poolside in the grid, and
-- best / mean / fatigue index / decrement are derived in the app.
-- =============================================================================

create or replace function app.seed_ergo_tests(org_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.ergo_tests (organization_id, code, name_el, name_en, category, unit, better, decimals, sort_order, protocol) values
    (org_id, 'swim_25_free', 'Κολύμβηση 25μ ελεύθερο', 'Swim 25 m freestyle', 'swimming', 's', 'lower', 2, 10, 'Εκκίνηση από το νερό, μέγιστη ένταση.'),
    (org_id, 'swim_50_free', 'Κολύμβηση 50μ ελεύθερο', 'Swim 50 m freestyle', 'swimming', 's', 'lower', 2, 20, 'Εκκίνηση από το νερό, μέγιστη ένταση.'),
    (org_id, 'swim_100_free', 'Κολύμβηση 100μ ελεύθερο', 'Swim 100 m freestyle', 'swimming', 's', 'lower', 2, 30, null),
    (org_id, 'swim_200_free', 'Κολύμβηση 200μ ελεύθερο', 'Swim 200 m freestyle', 'swimming', 's', 'lower', 2, 40, null),
    (org_id, 'swim_300_free', 'Κολύμβηση 300μ ελεύθερο', 'Swim 300 m freestyle', 'endurance', 's', 'lower', 2, 45, 'Για το CSS μαζί με τα 100μ, την ίδια ημέρα.'),
    (org_id, 'swim_400_free', 'Κολύμβηση 400μ ελεύθερο', 'Swim 400 m freestyle', 'endurance', 's', 'lower', 2, 50, null),
    (org_id, 'swim_10x50_avg', '10×50μ ελεύθερο (μέσος χρόνος)', '10×50 m freestyle (average time)', 'endurance', 's', 'lower', 2, 60, 'Αναχώρηση κάθε 1:00. Καταγράφεται ο μέσος χρόνος.'),
    (org_id, 'swim_25_ball', '25μ με μπάλα (ντρίπλα)', '25 m swim with ball', 'water_specific', 's', 'lower', 2, 70, null),
    (org_id, 'water_jump', 'Κάθετο άλμα στο νερό', 'In-water vertical jump', 'water_specific', 'cm', 'higher', 0, 80, 'Από θέση eggbeater, μέγιστη ανύψωση σώματος.'),
    (org_id, 'shot_velocity', 'Ταχύτητα σουτ', 'Shot velocity', 'water_specific', 'km_h', 'higher', 1, 90, 'Μέτρηση με ραντάρ, από 5μ, καλύτερη από 3 προσπάθειες.'),
    (org_id, 'intermittent_swim', 'Διαλειμματικό τεστ κολύμβησης', 'Intermittent swim test', 'endurance', 'm', 'higher', 0, 100, 'Συνολική απόσταση μέχρι την εξάντληση.'),
    (org_id, 'cmj', 'Άλμα CMJ (ξηρά)', 'Countermovement jump (dryland)', 'strength_power', 'cm', 'higher', 1, 110, null),
    (org_id, 'medball_throw', 'Ρίψη ιατρικής μπάλας (3 kg)', 'Medicine ball throw (3 kg)', 'strength_power', 'm', 'higher', 2, 120, null),
    (org_id, 'rsa_20_1', 'RSA 5×20μ — 1ο', 'RSA 5×20 m — 1st', 'water_specific', 's', 'lower', 2, 130, '5 × 20μ μέγιστης έντασης με 5″ στάση. 1η επανάληψη.'),
    (org_id, 'rsa_20_2', 'RSA 5×20μ — 2ο', 'RSA 5×20 m — 2nd', 'water_specific', 's', 'lower', 2, 131, '5 × 20μ μέγιστης έντασης με 5″ στάση. 2η επανάληψη.'),
    (org_id, 'rsa_20_3', 'RSA 5×20μ — 3ο', 'RSA 5×20 m — 3rd', 'water_specific', 's', 'lower', 2, 132, '5 × 20μ μέγιστης έντασης με 5″ στάση. 3η επανάληψη.'),
    (org_id, 'rsa_20_4', 'RSA 5×20μ — 4ο', 'RSA 5×20 m — 4th', 'water_specific', 's', 'lower', 2, 133, '5 × 20μ μέγιστης έντασης με 5″ στάση. 4η επανάληψη.'),
    (org_id, 'rsa_20_5', 'RSA 5×20μ — 5ο', 'RSA 5×20 m — 5th', 'water_specific', 's', 'lower', 2, 134, '5 × 20μ μέγιστης έντασης με 5″ στάση. 5η επανάληψη.')
  on conflict (organization_id, code) do nothing;
$$;

select app.seed_ergo_tests(id) from public.organizations;
