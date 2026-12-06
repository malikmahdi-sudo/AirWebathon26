# AirWebathon26

## ResolveAI facilities workspace

Install dependencies with `npm ci`, run locally with `npm run dev`, and build for production with `npm run build`.

To enable the shared Supabase demo, run [supabase/schema.sql](supabase/schema.sql) in the project SQL Editor. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`, then restart Vite. The workspace indicator reads **Supabase demo** once the functions are available. Missing keys, an unavailable service, or a pending schema installation activate the browser-local demo.

Role and organization selectors switch among fictional accounts. **Reset Demo Data** restores the active backend's fixtures. With Supabase it resets the shared `resolveai_demo` schema. In local mode it resets this browser's demo snapshot.

After the base schema, apply [the Citizen intake migration](supabase/migrations/202612060001_citizen_intake.sql) in the SQL Editor. It adds the atomic submission RPC and limits requester previews to evidence from an approved repair. The rule-based triage preview runs locally and matches the workspace's active departments. A submission stores the recommendation separately from the administrator's assignment.

Next, apply [the Operations Admin migration](supabase/migrations/202612060002_operations_admin.sql) for live triage decisions, verification and department management. Active workload excludes resolved and rejected complaints. Resolution rate is the percentage of all complaints verified as resolved.
