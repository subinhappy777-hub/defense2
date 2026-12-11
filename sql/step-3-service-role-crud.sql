-- Run in Supabase SQL Editor for the server-side CRUD API.
-- Browser roles remain blocked; this grant is only for the service_role API key.
grant select, insert, update, delete on table public.learning_notes to service_role;

