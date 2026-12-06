-- Research progression (3.2.0). Research actions now drive the streak, XP and a set of research badges.

-- Research badges join the existing badge catalog.
INSERT INTO badges(key, name, description, icon, xp, sort_order) VALUES
  ('first_session', 'First Session', 'Complete your first daily research objective.', 'check-circle', 25, 11),
  ('injury_analyst', 'Injury Analyst', 'Review the injury report on 10 different days.', 'heart-pulse', 75, 12),
  ('line_watcher', 'Line Watcher', 'Analyze line movement 10 times.', 'trending-up', 75, 13),
  ('price_shopper', 'Price Shopper', 'Compare sportsbook prices on 25 games.', 'scale', 100, 14),
  ('film_room', 'Film Room', 'Review 25 live games.', 'radio', 100, 15),
  ('prop_scout', 'Prop Scout', 'Research 25 player props.', 'crosshair', 100, 16),
  ('trend_spotter', 'Trend Spotter', 'Review 15 team trend pages.', 'line-chart', 75, 17),
  ('full_desk', 'Full Desk', 'Complete every daily research objective on 5 days.', 'clipboard-check', 200, 18),
  ('centurion', 'Centurion', 'Log 100 research actions.', 'layers', 150, 19),
  ('iron_researcher', 'Iron Researcher', 'Research 30 days in a row.', 'flame', 300, 20)
ON CONFLICT (key) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, icon=EXCLUDED.icon, xp=EXCLUDED.xp, sort_order=EXCLUDED.sort_order;

-- The 7-day streak badge now means seven days of research, not seven app opens.
UPDATE badges SET name = 'On a Roll', description = 'Research 7 days in a row.' WHERE key = 'on_a_roll';

-- The streak used to count app opens. It restarts with the first research action; best streaks are kept.
UPDATE user_profiles SET streak_days = 0, last_active_date = NULL;
