-- Manual rollback of 010_premium_interest. Deletes the list of people waiting for Premium Picks.
BEGIN;
DROP TABLE IF EXISTS premium_interest;
DELETE FROM schema_migrations WHERE version = '010';
COMMIT;
