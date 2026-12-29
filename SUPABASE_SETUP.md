# Supabase account storage setup

This is an initial storage integration, not Supabase Auth. It stores the game's existing account records in Supabase. Existing local JSON accounts are not automatically imported.

1. In Supabase, open the SQL Editor and run the contents of `supabase-setup.sql`.
2. In Render, configure the web service's environment variables:
   - `SUPABASE_URL`: your project URL.
   - `SUPABASE_SECRET_KEY`: a Supabase secret API key (`sb_secret_...`), copied directly into Render. Do not commit or share the key.
3. Deploy or restart the service. It will fail to start if only one variable is set or if Supabase cannot be reached. Without either variable it falls back to local storage, which is temporary on free Render services.

Test sign-up, spending history, restart persistence, and multiple simultaneous players before releasing this publicly. Login sessions remain in server memory and end on restart. Account balances and game payments are still controlled by the client and must not be treated as secure. The game still needs proper Supabase Auth, protected server-side payment logic, and a migration plan for any old accounts.
