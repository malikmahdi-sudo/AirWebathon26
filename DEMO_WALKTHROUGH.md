# ResolveAI live demo · 6 minutes

## Four founder answers

| Judge’s question | One-sentence answer |
| --- | --- |
| Who is your customer? | Our buyer is the facilities director at a university, housing society or commercial campus who coordinates several service departments. |
| What painful problem do they have today? | A leak reported in a chat can outlast a shift because the next supervisor cannot tell who took responsibility or whether anyone checked the repair. |
| Why would they pay? | A facilities director would pay to reduce time spent routing reports, chasing updates and sending staff back to check work that already has inspection evidence. |
| How is it better than their current tools? | Where a spreadsheet row and a chat photo have to be reconciled by hand, ResolveAI links the request, responsible team, repair photo and independent approval to one reference. |

## Before the judges arrive

- Open the landing page in one browser. Have two small JPEG, PNG or WebP files ready, one showing a leak and one showing a repair. Use demonstration photos without names, faces or addresses.
- For the **hosted run**, apply the base schema, migrations 001 to 005, `storage.sql` and migration 006 in that order. Sign in as an admin account, invite the Water and Sanitation staff account from **Organizations → Staff accounts**, and keep a requester account ready. Each portal shows **Supabase account**. Without accounts, choose **Explore the sample workspace** on the login page; it shows **Sample workspace** and keeps its data in that browser.
- For a **browser-local rehearsal**, run `npm run dev -- --mode rehearsal` and use its printed URL. Confirm **Sample workspace**. This runs the same screens without contacting Supabase. The local run uses its own browser data. Only reset fixtures in a workspace intended to be cleared.
- Use the reference generated on submission. Keep that reference through every role change. The electrical sample already on the public board is a different repair.

## Six-minute live sequence

| Time | On screen | What to say and show |
| --- | --- | --- |
| 0:00–0:30 | Landing → **Citizen / Requester** | “At shift handover, the facilities director needs three answers about a leak. Who owns it, what did they do, and who checked?” Open **Submit complaint** as Samira Khan. |
| 0:30–1:30 | Report and triage | Enter **Burst pipe at west library**. Use the description **A burst supply pipe is flooding the accessible entrance. Students are taking a detour.** Enter **West Library, north entrance** and attach the leak photo. Point out **Water and Sanitation**, **Pipeline Leakage**, **High**, the short summary and the registered Water and Sanitation Department. Click **Submit complaint**, read the reference, and point to **Submitted** and **Awaiting assignment**. |
| 1:30–2:20 | **Operations Admin** → **All complaints** | Search by that reference and open the report. Show the original recommendation beside the editable decision. Keep the recommended team and priority, then click **Assign department**. Show the review and assignment entries. “The recommendation saved a routing decision for a person to confirm.” |
| 2:20–3:35 | **Field Organization** → Water and Sanitation Department | Open the same reference in **Assigned complaints**, click **Start work**, enter **Supply isolated at library entrance**, and click **Save progress**. Change **Update type** to **Resolution submission**. Enter **Joint replaced, supply restored, and entrance checked for standing water**, attach the repair photo, and click **Submit resolution**. Point to **Resolution Submitted**. Operations now owns the verification decision. |
| 3:35–4:45 | **Operations Admin** → **Resolution verification** | Open the reference and inspect the field note and photo together. Enter **Repair photo and field test reviewed; entrance reopened** as the decision remarks. Click **Approve resolution**. Use the reference link in the confirmation to open the resolved record. Under **Community board**, click **Prepare public entry**, select **Academic buildings**, review the suggested sentence, and click **Publish to board**. Mention that open and in-progress issues can be published the same way once reviewed. |
| 4:45–5:25 | **Citizen/Requester** → **My complaints** | Open the same reference as Samira. Show **Resolved**, expand or point to the approved repair photo, and follow the timeline from the requester’s original report through the admin’s verification. “The person who first reported the leak can now see why the job was closed.” |
| 5:25–6:00 | ResolveAI wordmark → **Public issues board** | Filter to **Resolved**. Find the summary you published. Show its generalized location, category, priority, date and status. The private entrance description, names, photos and remarks stay in the portal. Close with the buyer’s outcome: the next shift can see ownership, evidence and verification on one record. |

## Judge Q&A

**What does AppContext.jsx do?** It gives all three portals the same way to load records, switch demo identities and save decisions. On a live save it calls Supabase, then reloads the selected account’s records so the queue, inspector and counts agree. Browser-local mode uses a separate dataset in localStorage. Local changes stay in that browser.

**What does aiTriage.js actually compute?** It scores issue terms in the title and description, weighting the title more heavily. It uses urgency cues such as “burst” and “flooding” for priority, selects a short observation for the summary, and looks up an active department in the matching service category. Unmatched reports enter manual routing. This demo runs a deterministic classifier without a remote model call.

**What does Supabase store?** Organizations are the service teams, profiles are the demo actors, complaints hold the current state, complaint_updates records who did what and when, and complaint_evidence links photos or inspection records to a complaint. Database functions check who may take each action. A resolution submission saves its change of status, audit entry and photo in one transaction.

**How does privacy work?** Requester views are scoped to the reporter and field views to the assigned organization. The public page uses a separate six-column database projection. Publication requires reviewed public copy and a generalized location. The admin writes the public sentence, starting from a neutral suggestion that never quotes the report, and picks an approved area. The database rejects a summary that contains the reporter's name, an email, a phone number, a link, the exact reported location or the original title. Open and in-progress issues can be published; rejected or withdrawn ones drop off the board.

**Is the role switcher production authentication?** No. The switcher exists only in the sample workspace, which runs entirely in the visitor's browser and never writes to Supabase. Live portals require a Supabase Auth sign-in, and every database function takes the actor from the session token, never from the browser. Admins provision department and admin accounts by email invitation, which is claimed only after the invitee confirms that address. Evidence lives in a private Storage bucket behind signed URLs.

**What if the repair is incomplete?** The admin enters a reason and chooses **Reject evidence**, returning the case to **In Progress**. A new submission gets its own evidence. The requester sees resolution evidence from the approved round.
