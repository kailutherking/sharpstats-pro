-- No accounts (3.0.0). Each browser has an anonymous local profile identified by a random device ID
-- it keeps in localStorage; only its SHA-256 hash is stored. Email and password are no longer used.
ALTER TABLE users ADD COLUMN IF NOT EXISTS device_hash CHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS users_device_hash_idx ON users(device_hash) WHERE device_hash IS NOT NULL;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
-- Sign-in sessions no longer exist.
DELETE FROM refresh_tokens;
