# Mandhi Space on Supabase

Run supabase-setup.sql once. Existing installs with mandhi_accounts need no additional SQL.
Set SUPABASE_URL and SUPABASE_SECRET_KEY in the server environment only.
Use a single game server. Accounts are cached on startup and writes are serialized
in that process. Multiple replicas or overlapping writers can overwrite each other.
Group changes use one PostgREST batch per operation.

New email accounts use Supabase Auth when configured. Enable email sign-up
and set Authentication → URL Configuration → Site URL to the live game URL.
If email confirmation is enabled, confirm the email and sign in again.
Existing password accounts keep their existing login. Guests use a private
browser identifier. Treat guest IDs as credentials. Local development without
either environment variable uses files and local password verification.

Sessions expire after 30 days with up to five saved sessions and one active
game connection per account. Friend names are visible in the chat panel.
Unpaid orders persist until payment. Leaving through the exit charges the
departing diner twice the bill up to their remaining virtual coins.
History retains the last 30 entries. Never use these balances for real money.

Run node --test for local multiplayer and simulated Supabase restart checks.
