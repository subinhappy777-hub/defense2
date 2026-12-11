-- The server-only Supabase Secret key uses the service_role database role.
-- Grant only the read access needed by api/notes.js; browser roles stay blocked.
grant select on table public.learning_notes to service_role;

