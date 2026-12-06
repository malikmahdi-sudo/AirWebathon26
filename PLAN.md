# ResolveAI implementation plan

## Product and buyer

ResolveAI is an Operations & Facility Resolution SaaS platform for universities, housing societies, and commercial campuses. The buyer is the facilities director or estate manager who needs to answer three questions at shift handover. Which reports still need an owner? Which service teams are carrying the work? Which repairs have actually been verified?

A student reporting a library leak, a resident reporting a failed streetlight, and a tenant reporting a damaged loading bay all use the documented Citizen workflow. Each customer workspace represents one campus or estate. Its registered organizations are the service departments and contractors eligible for assignment. A contractor and the campus that buys ResolveAI occupy different places in the data model.

## Portals and page inventory

The Role Switcher labels the three documented roles **Citizen/Requester** (`citizen`), **Operations Admin** (`admin`) and **Field Organization** (`organization`). The Field Organization portal includes an organization account switcher. Switching live accounts authenticates the selected account and reloads its queue. In the offline demo, the same control selects a fictional team.

| Audience | Pages and work |
| --- | --- |
| Public | Landing explains the service to buyers and reporters. About describes responsibilities. Community Issues shows anonymized public records. Login and Registration provide entry to the application. Self-registration creates a Citizen profile. |
| Citizen | Dashboard, Submit Complaint, My Complaints, Complaint Details, Complaint Tracking, Profile. Submit a title, description, location and optional image. Inspect the live triage preview, open a personal report, respond to requests for information, and follow the assigned team, progress remarks and approved resolution evidence. |
| Admin | Dashboard, All Complaints, Complaint Details, AI Analysis Review, Organization Assignment, Organizations Management, Resolution Verification, Analytics. Filter the whole workspace queue, confirm or override category and priority, review summary and routing rationale, assign or reassign work, request details, reject invalid reports and verify repairs. Inspect counts by category and priority, organization workload and resolution rate. |
| Organization | Dashboard, Assigned Complaints, Complaint Details, Progress Updates, Submit Resolution, Work History, Organization Profile. All registered teams use one shared portal. Each account sees work assigned to its organization, including location and relevant images. Staff start work, record remarks, upload progress or resolution evidence and submit repairs for review. History and statistics use the same organization scope. |

## Complaint lifecycle

A successful Citizen submission creates a **Submitted** record, a unique reference such as `RA-2026-001`, and the first history entry. The initial assignment is null. Every transition below records the actor, timestamp, previous and new status, and applicable remarks in the same saved change as the complaint.

| From | To | Actor and action |
| --- | --- | --- |
| Submitted | Under Review | Admin opens a review using an explicit action. Reading the detail page alone preserves the current status. |
| Under Review | Assigned | Admin confirms a registered, active service team and writes its ID to the assignment field. |
| Assigned | In Progress | The assigned organization starts work. It can add dated progress remarks and evidence while work continues. |
| In Progress | Resolution Submitted | The assigned organization submits resolution details and supporting evidence for review. |
| Resolution Submitted | Resolved | Admin verifies the submitted repair. The Citizen can now see the approved evidence for this submission. |
| Under Review | Rejected | Admin rejects an invalid complaint and records the reason. |
| Under Review | Needs More Information | Admin records a question visible to the reporter. |
| Needs More Information | Under Review | The Citizen supplies the requested details and returns the report to the admin queue. |
| Resolution Submitted | In Progress | Admin explains why the evidence was rejected. The team sees the reason, continues work and can submit a new resolution. |
| Assigned | Under Review | Admin reopens the assignment for review. Clear the current assignment, retain the prior team in history and use the ordinary assignment action to select a team. |

Keep `assigned_organization_id`, the admin's routing decision, separate from both `status` and `ai_suggested_organization_id`. Only an admin controls assignment and final verification. Validate the current actor, record scope and previous status at mutation time, including when an inspector has become stale.

## Data and triage

Use Vite, React with plain JavaScript, React Router, Lucide React and Tailwind CSS v4. Use JSX for React files and plain JS for data and domain logic. Supabase Auth supplies the session, PostgreSQL holds the five tables below, and private Supabase Storage holds evidence files. React Context exposes the active profile, scoped records and workflow actions. For the initial deployment, one Supabase project serves one customer campus or estate.

If keys are missing or the service is offline, offer a clearly labeled demo backed by a versioned localStorage snapshot. Seed the demo once with fictional profiles, teams, reports across all eight statuses, dated history and evidence. Keep demo writes local. If connectivity fails during a live save, retain the draft and verify the remote result before retrying. A permission denial stays visible as an access error.

| Supabase table | Ownership and purpose |
| --- | --- |
| `organizations` | Registered service teams with ID, name, service category, description, contact email, active flag and creation time. Inactive teams retain their history. |
| `profiles` | Profile ID, name, email, role, timestamps and organization ID for organization accounts. Citizen and admin profiles have a null organization ID. |
| `complaints` | Unique ID and reference number, Citizen ID, title, description, location and optional coordinates/image, confirmed category, subcategory and priority, original triage recommendation, assigned team, status, public flag and timestamps. |
| `complaint_updates` | Complaint and actor IDs, previous and new status, remarks and timestamp. Same-status entries carry progress remarks. Distinguish reporter-visible remarks from internal notes. |
| `complaint_evidence` | Complaint and uploader IDs, evidence type (`Complaint`, `Progress`, `Resolution`), file reference, description and timestamp. Link resolution evidence to its specific submission so approval of a later repair does not publish a rejected photo. |

`aiTriage.js` analyzes the draft title, description and location against the current registered teams. Start with deterministic local rules for issue type, urgency and impact. Return this JSON shape for the live preview and store the submitted recommendation for admin review.

```json
{
  "category": "Water and Sanitation",
  "subcategory": "Pipeline Leakage",
  "priority": "High",
  "summary": "A burst supply pipe is flooding the library entrance.",
  "suggested_organization_id": null,
  "reason": "Flooding affects a busy entrance. No active water service team is registered."
}
```

Validate category against the configured service taxonomy and priority against Low, Medium or High. Resolve recommendations to existing active organization IDs. Fall back to manual routing when there is no match. Permit submission if analysis fails. Show suggested and confirmed values together during review and retain the admin's decision in history.

## Visibility and persistence

Scope lists, deep links, history, evidence and actions to the authenticated profile. Use Supabase row-level security (RLS) across all five tables and authorize workflow transitions in the database. Link profile IDs to Supabase Auth user IDs. Issue signed evidence URLs only after checking the viewer's access. On account changes, clear the previous inspector, queue and cached evidence links before loading the new account.

Serve Community Issues from a restricted database view of records approved for publication. Return only category, generalized location, optional priority, submission date, status and a reviewed anonymized summary. Reserve access to names, contact details, exact addresses, attachments, internal remarks and raw report text for authorized users. Mirror the public fields in the offline demo.

## Planned source tree

The page files below correspond to the inventory above. Assignment, triage review, progress and verification can occupy the inspector while retaining a directly addressable route.

```text
supabase/
  config.jsonc
  schema.sql
src/
  main.jsx
  App.jsx
  index.css
  lib/
    supabase.js
  data/
    seedData.js
  utils/
    aiTriage.js
    complaintWorkflow.js
    publicIssues.js
  context/
    AppContext.jsx
  components/
    PortalShell.jsx
    Sidebar.jsx
    ContextBar.jsx
    RoleSwitcher.jsx
    OrganizationAccountSwitcher.jsx
    ComplaintTable.jsx
    QueueFilters.jsx
    ComplaintInspector.jsx
    StatusBadge.jsx
    StatusTimeline.jsx
    TriagePreview.jsx
    EvidenceUpload.jsx
  pages/
    public/
      Landing.jsx
      About.jsx
      CommunityIssues.jsx
      Login.jsx
      Registration.jsx
    citizen/
      Dashboard.jsx
      SubmitComplaint.jsx
      MyComplaints.jsx
      ComplaintDetails.jsx
      ComplaintTracking.jsx
      Profile.jsx
    admin/
      Dashboard.jsx
      AllComplaints.jsx
      ComplaintDetails.jsx
      AIAnalysisReview.jsx
      OrganizationAssignment.jsx
      OrganizationsManagement.jsx
      ResolutionVerification.jsx
      Analytics.jsx
    organization/
      Dashboard.jsx
      AssignedComplaints.jsx
      ComplaintDetails.jsx
      ProgressUpdates.jsx
      SubmitResolution.jsx
      WorkHistory.jsx
      OrganizationProfile.jsx
```

`supabase/schema.sql` defines the documented tables, foreign keys, status constraints, RLS policies, workflow functions, public view and evidence storage policies. `src/lib/supabase.js` creates the client with `@supabase/supabase-js`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `src/context/AppContext.jsx` coordinates authenticated reads, writes and the fallback demo. `src/utils/aiTriage.js` supplies the six-field preview above.

`App.jsx` owns routes and portal entry. `complaintWorkflow.js` exposes permitted actions for the interface and enforces transitions in the offline demo. `publicIssues.js` projects fictional records for the demo. `index.css` imports Tailwind and owns the approved theme.

## Delivery checkpoints

1. **Design approved.** Option A, Civic Slate & Terracotta, is locked. Use its semantic tokens from DESIGN_SYSTEM.md across all portals and public pages.
2. **Foundation.** Configure Vite and the Tailwind v4 Vite plugin, apply the selected tokens, seed the data and connect the routed shell and demo identities. Verify role switching, scoped navigation and persistence after refresh.
3. **Intake and routing.** Connect Citizen intake and live triage to the admin queue. Exercise manual fallback, override, information request and reply, rejection, assignment and reassignment.
4. **Repair and verification.** Complete the shared team portal, evidence handling, admin verification, tracking, public projection and analytics. Exercise both verification outcomes, a resubmission and a switch between two organization accounts.
5. **End-to-end acceptance.** Follow a library leak from submission to verified repair. Check the Citizen timeline, approved photo, anonymized public entry and updated workload and resolution counts. Check keyboard navigation and the narrow-screen queue. Verify the deployment URL during the deployment phase.

Run the app with `npm run dev`. After each prompt run `npm run build`. Once it passes, use the commit command specified in that prompt and report its hash.
