# AirWebathon26

## ResolveAI facilities workspace

Install dependencies with `npm ci`, run locally with `npm run dev`, and build for production with `npm run build`.

To enable the shared Supabase demo, run [supabase/schema.sql](supabase/schema.sql) in the project SQL Editor. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`, then restart Vite. The workspace indicator reads **Supabase demo** once the functions are available. Missing keys, an unavailable service, or a pending schema installation activate the browser-local demo.

Role and organization selectors switch among fictional accounts. **Reset Demo Data** restores the active backend's fixtures. With Supabase it resets the shared `resolveai_demo` schema. In local mode it resets this browser's demo snapshot.

After the base schema, apply [the Citizen intake migration](supabase/migrations/202612060001_citizen_intake.sql) in the SQL Editor. It adds the atomic submission RPC and limits requester previews to evidence from an approved repair. The rule-based triage preview runs locally and matches the workspace's active departments. A submission stores the recommendation separately from the administrator's assignment.

Next, apply [the Operations Admin migration](supabase/migrations/202612060002_operations_admin.sql) for live triage decisions, verification and department management. Active workload excludes resolved and rejected complaints. Resolution rate is the percentage of all complaints verified as resolved.

Apply [the field workflow and public board migration](supabase/migrations/202612060003_field_and_public.sql) for scoped work updates, evidence submission and the six-field Community Issues projection. Then apply [the demo completion migration](supabase/migrations/202612060004_demo_completion.sql) so requesters can reply to information requests and administrators can publish a verified repair from its inspector.

The landing page is at `/`, the public board at `/community-issues`, and the three demo entry points at `/portal/citizen`, `/portal/admin` and `/portal/organization`. Follow the [six-minute walkthrough](DEMO_WALKTHROUGH.md) for the complete reporting and verification sequence. To rehearse in browser-local mode, run `npm run dev -- --mode rehearsal`.

The landing page uses a locally bundled [campus photograph from Unsplash](https://images.unsplash.com/photo-1562774053-701939374585).
