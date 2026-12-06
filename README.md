# AirWebathon26

## ResolveAI facilities workspace

Install dependencies with `npm ci`, run locally with `npm run dev`, and build for production with `npm run build`.

To connect Supabase, run [supabase/schema.sql](supabase/schema.sql) in the project SQL Editor, then the migrations listed below. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`, then restart Vite. With keys set, every portal requires a Supabase Auth sign-in and shows **Supabase account**. Without keys, the app opens the browser-only sample workspace.

**Sample workspace.** The login page offers **Explore the sample workspace**. It uses fictional accounts with a role switcher and stores everything in that browser's localStorage, so a visitor can try every role without being able to act as anyone in the live database. **Reset Demo Data** restores its fixtures.

After the base schema, apply [the Citizen intake migration](supabase/migrations/202612060001_citizen_intake.sql) in the SQL Editor. It adds the atomic submission RPC and limits requester previews to evidence from an approved repair. The rule-based triage preview runs locally and matches the workspace's active departments. A submission stores the recommendation separately from the administrator's assignment.

Next, apply [the Operations Admin migration](supabase/migrations/202612060002_operations_admin.sql) for live triage decisions, verification and department management. Active workload excludes resolved and rejected complaints. Resolution rate is the percentage of all complaints verified as resolved.

Apply [the field workflow and public board migration](supabase/migrations/202612060003_field_and_public.sql) for scoped work updates, evidence submission and the six-field Community Issues projection. Then apply [the demo completion migration](supabase/migrations/202612060004_demo_completion.sql) so requesters can reply to information requests and administrators can publish a verified repair from its inspector.

Next, run [supabase/storage.sql](supabase/storage.sql). It creates the private `complaint-evidence` bucket and its policies, and lets the intake and field RPCs accept Storage references. New complaint and resolution photos are uploaded there, the record keeps a `storage://complaint-evidence/...` reference, and the inspector shows them through one-hour signed URLs. If Storage is unavailable, the photo is saved inline as before.

Then apply [migration 006](supabase/migrations/202612060006_identity_and_public_board.sql), after `storage.sql`. It:

- revokes the old anon `resolveai_demo_*` functions, which trusted an actor ID sent by the browser, so all live data flows through `resolveai_account_*` with the identity taken from the session token;
- lets admins publish a reviewed, anonymized summary of any reviewed open, in-progress or resolved issue to the public board (the database rejects names, emails, phone numbers, links and the exact location), and unpublish it;
- adds **Organizations → Staff accounts**, where admins invite department or admin accounts by email. The role is applied when the invitee signs up and confirms that address, or immediately if a confirmed account already uses it. Keep email confirmation enabled in Supabase Auth;
- lets admins edit a department's name, category, description and contact email;
- lets requesters edit a report while it is still **Submitted** and withdraw it until a department is assigned. A withdrawal is recorded as **Rejected** with the reason in the timeline.

The first admin still needs one SQL statement after signing up: `update resolveai_workspace.profiles set role = 'admin', organization_id = null where email = 'you@example.com';`

**Gemini triage.** Set `VITE_GEMINI_API_KEY` in `.env.local` to have `gemini-2.5-flash` classify each draft and suggest an active department. The result is validated against the category list, Low/Medium/High priority and the active organizations. Without a key, or on any error or timeout, the local keyword engine answers instead. The preview card shows which engine produced the result. `VITE_` variables are bundled into the browser, so restrict the key to your deployed domain in Google Cloud. See [.env.example](.env.example).

**Deploying to Vercel.** Import the project, keep the Vite preset, and add the `VITE_` variables under Project Settings > Environment Variables. [vercel.json](vercel.json) rewrites every route to `index.html` so refreshing `/portal/admin` or `/community-issues` works.

The landing page is at `/`, the public board at `/community-issues`, and the three portals at `/portal/citizen`, `/portal/admin` and `/portal/organization` (they redirect to sign-in when Supabase is configured). Follow the [six-minute walkthrough](DEMO_WALKTHROUGH.md) for the complete reporting and verification sequence. To rehearse in browser-local mode, run `npm run dev -- --mode rehearsal`.

The landing page uses a locally bundled [campus photograph from Unsplash](https://images.unsplash.com/photo-1562774053-701939374585).
