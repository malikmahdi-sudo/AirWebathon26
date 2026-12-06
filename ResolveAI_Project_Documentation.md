# ResolveAI

## AI-Powered Complaint Management & Resolution Platform

**Tagline:** Report. Route. Resolve.

## 1. Project Overview

ResolveAI is a civic-technology platform that connects citizens,
administrators, and responsible organizations through a centralized
complaint-management workflow.

Citizens can report community and public-infrastructure issues such as
water leakage, garbage accumulation, damaged roads, broken streetlights,
electrical hazards, and damaged public facilities. The platform uses AI
to assist with complaint classification, priority assessment,
summarization, and responsible-organization recommendations.

Administrators review AI suggestions, assign complaints, monitor
progress, and verify submitted resolutions. Organizations handle
complaints assigned to them, provide progress updates, and submit
resolution evidence. Citizens can track their own complaints, while a
public Community Issues page displays safe, anonymized information.

> **Competition note:** The event theme is announced on the day.
> ResolveAI is a proposed concept and must be adapted to the announced
> theme. The competition rules require the actual project, code, design,
> and deployment work to be created from scratch after the event begins.
> This document is planning material, not a prebuilt competition
> submission.

## 2. Problem Statement

Citizens often lack a centralized and transparent way to report
community problems. Reports may not reach the correct department,
citizens may not know who is responsible, and progress or resolution may
be difficult to track.

ResolveAI addresses this by providing one platform for reporting,
routing, tracking, and verifying complaints.

## 3. Objectives

-   Provide a simple way for citizens to submit complaints.
-   Use AI to classify complaints and assess their priority.
-   Recommend the most relevant registered organization.
-   Give administrators control over complaint review and assignment.
-   Give organizations a shared portal for handling their assigned work.
-   Maintain a transparent complaint-status and update history.
-   Allow administrators to verify resolution evidence.
-   Publish anonymized community issues without exposing private citizen
    information.

## 4. User Roles and Portals

The application has **three role-based portals**. The AI intelligence
layer is a backend capability, not a separate portal.

### 4.1 Citizen Portal

Citizens can:

-   Register and log in.
-   Submit a complaint with a title, description, optional image, and
    location.
-   View the AI analysis preview.
-   View and manage their own complaint list.
-   Open complaint details and track status.
-   See the assigned organization, progress remarks, and approved
    resolution evidence.
-   Browse the public Community Issues page.

### 4.2 Admin Portal

Administrators can:

-   View dashboard statistics.
-   View and filter all complaints.
-   Review AI-generated category, priority, summary, and organization
    recommendation.
-   Confirm or override AI category and priority suggestions.
-   Assign or reassign complaints to registered organizations.
-   Reject invalid complaints.
-   Request additional information.
-   Monitor organization progress.
-   Review resolution submissions and approve or reject them.
-   Manage registered organizations.
-   View analytics such as complaint categories, priorities,
    organization workload, and resolution rates.

### 4.3 Shared Organization Portal

There is **one shared organization portal**, used by all registered
organizations. Each organization has its own account and can access only
complaints assigned to its organization.

Organizations can:

-   View their dashboard and assigned complaints.
-   Open complaint details, including relevant images and location
    information.
-   Update an assigned complaint to **In Progress**.
-   Add progress remarks.
-   Upload progress or resolution evidence.
-   Submit a resolution for administrator verification.
-   View work history and basic statistics.

Organizations cannot assign complaints to themselves, change complaint
ownership, or approve their own resolution submissions.

### 4.4 Example Organizations

-   Water and Sanitation Department
-   Waste Management Department
-   Electricity Department
-   Municipal and Roads Department

These are example organizations. The application should use the
organizations actually registered in its database.

## 5. AI Intelligence Layer

AI should perform meaningful backend work rather than act as a
decorative chatbot.

### 5.1 Core AI Features

1.  **Complaint classification:** Predict the main category and, where
    useful, a subcategory.
2.  **Priority assessment:** Recommend Low, Medium, or High priority
    using urgency, safety risk, and potential impact.
3.  **Complaint summarization:** Generate a concise summary for
    administrators and organizations.
4.  **Organization recommendation:** Recommend the most relevant
    organization from the organizations registered in the database.

A single Gemini API request can return structured JSON containing these
fields.

### 5.2 Example AI Output

``` json
{
  "category": "Water and Sanitation",
  "subcategory": "Pipeline Leakage",
  "priority": "High",
  "summary": "Continuous leakage from a damaged pipeline.",
  "suggested_organization": "Water and Sanitation Department",
  "reason": "The complaint concerns a damaged water pipeline."
}
```

### 5.3 AI Validation and Human Review

-   Validate the category and priority against the application's allowed
    values.
-   Match the suggested organization to an organization record in the
    database. Do not trust invented organization names or IDs from the
    model.
-   Treat AI output as a recommendation, not an automatic assignment.
-   Administrators retain authority to confirm or override AI
    suggestions.
-   A complaint must still be submittable if the AI service is
    unavailable; it can be reviewed manually.

### 5.4 Optional AI Enhancements

If time permits:

-   Detect potentially duplicate complaints using similar descriptions
    and locations.
-   Recognize issue types from uploaded images.
-   Generate AI-assisted administrative insights.

## 6. Complaint Status Workflow

Assignment and status are separate concepts:

-   **Assignment** identifies the organization responsible for the
    complaint.
-   **Status** identifies the complaint's current stage.

### 6.1 Status Values

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  Submitted                           Citizen has submitted the
                                      complaint.

  Under Review                        Administrator is reviewing the
                                      complaint.

  Assigned                            Complaint has been assigned to an
                                      organization.

  In Progress                         Assigned organization is working on
                                      it.

  Resolution Submitted                Organization has submitted a
                                      proposed resolution for review.

  Resolved                            Administrator has verified and
                                      approved the resolution.

  Rejected                            Administrator has rejected an
                                      invalid complaint.

  Needs More Information              More details are required before
                                      proceeding.
  -----------------------------------------------------------------------

### 6.2 Main Workflow

`Submitted → Under Review → Assigned → In Progress → Resolution Submitted → Resolved`

Additional transitions:

-   Under Review → Rejected
-   Under Review → Needs More Information
-   Needs More Information → Under Review
-   Resolution Submitted → In Progress, if the administrator rejects the
    evidence and asks for further work
-   Assigned → Under Review, if the administrator reopens or reassigns
    the complaint

### 6.3 Responsibilities

-   The administrator controls assignment and reassignment.
-   The organization moves its assigned complaint from Assigned to In
    Progress.
-   The organization adds remarks and submits resolution
    details/evidence.
-   The administrator verifies the submission and changes the status to
    Resolved if approved.
-   If the submission is rejected, the administrator provides an
    explanation and returns it to In Progress.

The `assigned_organization_id` remains separate from the `status` field.
It is null until an administrator makes an assignment. The AI
recommendation is stored separately and does not assign the complaint.

## 7. Public Community Issues Page and Privacy

The Community Issues page provides public visibility into community
problems and their progress.

It may show:

-   Complaint category
-   Generalized location
-   Priority, where appropriate
-   Submission date
-   Current status
-   Anonymized complaint summary

It must not expose:

-   Citizen names
-   Email addresses or phone numbers
-   Exact residential addresses
-   Private attachments
-   Private conversations or internal remarks

Use a restricted public view or server-side projection that returns only
approved public fields. Do not expose the full complaints table to
unauthenticated users.

## 8. Database Design

The proposed database uses Supabase PostgreSQL with five main tables.

### 8.1 `profiles`

Stores application profile information linked to Supabase Auth users.

  -----------------------------------------------------------------------
  Column                  Type                    Description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID, primary key       References the Supabase
                                                  Auth user ID.

  `full_name`             TEXT                    User's full name.

  `email`                 TEXT                    User email.

  `role`                  TEXT                    `citizen`, `admin`, or
                                                  `organization`.

  `organization_id`       UUID, nullable, foreign Organization associated
                          key                     with an organization
                                                  user; null for citizens
                                                  and admins.

  `created_at`            TIMESTAMPTZ             Profile creation time.

  `updated_at`            TIMESTAMPTZ             Last profile update
                                                  time.
  -----------------------------------------------------------------------

### 8.2 `organizations`

Stores registered organizations. Authentication credentials are managed
by Supabase Auth, not stored in this table.

  Column            Type                Description
  ----------------- ------------------- -------------------------------------
  `id`              UUID, primary key   Organization identifier.
  `name`            TEXT                Organization name.
  `category`        TEXT                Organization's service category.
  `description`     TEXT                Short description.
  `contact_email`   TEXT                Organization contact email.
  `is_active`       BOOLEAN             Whether the organization is active.
  `created_at`      TIMESTAMPTZ         Creation time.

### 8.3 `complaints`

Stores the complaint record and its AI analysis and assignment
information.

  --------------------------------------------------------------------------------
  Column                           Type                    Description
  -------------------------------- ----------------------- -----------------------
  `id`                             UUID, primary key       Complaint identifier.

  `reference_number`               TEXT, unique            Human-readable
                                                           reference,
                                                           e.g. `RA-2026-001`.

  `citizen_id`                     UUID, foreign key       Profile of the citizen
                                                           who submitted it.

  `title`                          TEXT                    Complaint title.

  `description`                    TEXT                    Citizen's complaint
                                                           description.

  `category`                       TEXT                    Confirmed complaint
                                                           category.

  `subcategory`                    TEXT, nullable          More specific complaint
                                                           type.

  `priority`                       TEXT                    Low, Medium, or High.

  `ai_summary`                     TEXT, nullable          AI-generated summary.

  `ai_suggested_organization_id`   UUID, nullable, foreign Organization
                                   key                     recommended by AI.

  `assigned_organization_id`       UUID, nullable, foreign Organization assigned
                                   key                     by an administrator.

  `status`                         TEXT                    Current complaint
                                                           status.

  `image_url`                      TEXT, nullable          Complaint image storage
                                                           path or URL.

  `location_text`                  TEXT                    Human-readable
                                                           location.

  `latitude`                       DOUBLE PRECISION,       Optional latitude.
                                   nullable                

  `longitude`                      DOUBLE PRECISION,       Optional longitude.
                                   nullable                

  `is_public`                      BOOLEAN                 Whether an anonymized
                                                           version may appear
                                                           publicly.

  `created_at`                     TIMESTAMPTZ             Submission time.

  `updated_at`                     TIMESTAMPTZ             Last update time.
  --------------------------------------------------------------------------------

### 8.4 `complaint_updates`

Stores the complaint's status and progress history.

  -----------------------------------------------------------------------
  Column                  Type                    Description
  ----------------------- ----------------------- -----------------------
  `id`                    UUID, primary key       Update identifier.

  `complaint_id`          UUID, foreign key       Related complaint.

  `updated_by`            UUID, foreign key       Profile of the user who
                                                  made the update.

  `previous_status`       TEXT, nullable          Status before the
                                                  update.

  `new_status`            TEXT                    Status after the
                                                  update.

  `remarks`               TEXT, nullable          Explanation or progress
                                                  note.

  `created_at`            TIMESTAMPTZ             Update time.
  -----------------------------------------------------------------------

### 8.5 `complaint_evidence`

Stores references to complaint, progress, and resolution evidence files.

  Column            Type                Description
  ----------------- ------------------- -------------------------------------------
  `id`              UUID, primary key   Evidence identifier.
  `complaint_id`    UUID, foreign key   Related complaint.
  `uploaded_by`     UUID, foreign key   Profile of the uploader.
  `evidence_type`   TEXT                `Complaint`, `Progress`, or `Resolution`.
  `file_url`        TEXT                Storage object path or URL.
  `description`     TEXT, nullable      Evidence description.
  `created_at`      TIMESTAMPTZ         Upload time.

### 8.6 Relationships

-   `profiles.organization_id` → `organizations.id`
-   `complaints.citizen_id` → `profiles.id`
-   `complaints.assigned_organization_id` → `organizations.id`
-   `complaints.ai_suggested_organization_id` → `organizations.id`
-   `complaint_updates.complaint_id` → `complaints.id`
-   `complaint_updates.updated_by` → `profiles.id`
-   `complaint_evidence.complaint_id` → `complaints.id`
-   `complaint_evidence.uploaded_by` → `profiles.id`

## 9. Security and Row-Level Access

Use Supabase Row Level Security (RLS) and server-side authorization.

### Citizen access

-   Can create complaints as themselves.
-   Can read their own complaints and related updates/evidence.
-   Cannot change administrator-controlled assignment or final
    resolution status.
-   Can read the restricted public Community Issues view.

### Administrator access

-   Can read and manage all complaints.
-   Can assign and reassign organizations.
-   Can review and verify resolution submissions.
-   Can manage registered organizations.

### Organization access

-   Can read only complaints assigned to their own organization.
-   Can make permitted operational status updates.
-   Can add progress remarks and upload evidence.
-   Cannot change assignment or approve its own resolution.

### Security requirements

-   Never trust a role or organization ID supplied by the browser.
-   Enforce authorization in backend routes and RLS policies.
-   Only trusted administrative/backend processes may change profile
    roles.
-   Use private storage buckets and signed URLs for complaint and
    resolution photos.
-   Never expose the Supabase service-role key in frontend code.

## 10. Application Pages

### Public pages

-   Landing
-   About
-   Community Issues
-   Login
-   Registration

### Citizen pages

-   Dashboard
-   Submit Complaint
-   My Complaints
-   Complaint Details
-   Complaint Tracking
-   Profile

### Admin pages

-   Dashboard
-   All Complaints
-   Complaint Details
-   AI Analysis Review
-   Organization Assignment
-   Organizations Management
-   Resolution Verification
-   Analytics

### Organization pages

-   Dashboard
-   Assigned Complaints
-   Complaint Details
-   Progress Updates
-   Submit Resolution
-   Work History
-   Organization Profile

## 11. Technology Stack

  Layer                                Technology
  ------------------------------------ ---------------------
  Frontend and application framework   Next.js
  Language                             TypeScript
  Styling                              Tailwind CSS
  UI                                   Reusable components
  Database                             Supabase PostgreSQL
  Authentication                       Supabase Auth
  File storage                         Supabase Storage
  AI                                   Gemini API
  Backend                              Next.js API routes
  Hosting                              Vercel
  Version control                      GitHub

A separate FastAPI service is not required for the proposed MVP; Next.js
API routes can handle the backend.

## 12. Suggested API Routes

All routes must enforce authentication and role authorization.

  ---------------------------------------------------------------------------------------
  Method                  Route                                   Purpose
  ----------------------- --------------------------------------- -----------------------
  POST                    `/api/complaints`                       Submit a complaint.

  GET                     `/api/complaints`                       Retrieve complaints
                                                                  allowed for the current
                                                                  user.

  GET                     `/api/complaints/[id]`                  Retrieve an authorized
                                                                  complaint.

  PATCH                   `/api/complaints/[id]`                  Update permitted
                                                                  complaint fields.

  POST                    `/api/ai/analyze-complaint`             Generate AI complaint
                                                                  analysis.

  GET                     `/api/admin/complaints`                 Retrieve complaints for
                                                                  administrators.

  POST                    `/api/admin/assign-complaint`           Assign a complaint.

  POST                    `/api/admin/reassign-complaint`         Reassign a complaint.

  POST                    `/api/admin/verify-resolution`          Approve or reject
                                                                  resolution evidence.

  POST                    `/api/admin/manage-organizations`       Manage organizations.

  GET                     `/api/organization/complaints`          Retrieve complaints
                                                                  assigned to the current
                                                                  organization.

  POST                    `/api/organization/update-status`       Add an allowed
                                                                  operational status
                                                                  update.

  POST                    `/api/organization/submit-resolution`   Submit resolution
                                                                  details and evidence.

  GET                     `/api/community/complaints`             Return safe, anonymized
                                                                  public complaints.
  ---------------------------------------------------------------------------------------

## 13. UI and Design Direction

Use a professional civic-technology visual style:

-   Deep navy or blue as the primary color.
-   White and light grey surfaces.
-   Green for successful or resolved states.
-   Amber for warnings or medium priority.
-   Red for high-priority or urgent issues.
-   Grey for neutral states.

Useful interface elements include:

-   Statistic cards
-   Complaint tables and filters
-   Complaint detail panels
-   AI analysis cards
-   Status timelines
-   Assignment controls
-   Evidence upload areas
-   Analytics charts

Avoid a generic AI-generated dashboard appearance. Prioritize clarity,
accessibility, consistent spacing, responsive layouts, and functional
controls. Every visible button and form should work.

## 14. MVP Scope and Priorities

### Must-have features

1.  Citizen complaint submission.
2.  Complaint storage in the database.
3.  AI complaint classification.
4.  AI priority recommendation.
5.  AI complaint summary.
6.  Administrator dashboard.
7.  Organization assignment.
8.  Shared organization portal with organization-level data isolation.
9.  Organization progress updates.
10. Resolution submission.
11. Administrator resolution verification.
12. Citizen complaint tracking.
13. Anonymized Community Issues page.
14. Working deployment.

### Recommended if time permits

-   Complaint photos
-   Reassignment
-   Resolution evidence uploads
-   Complaint history
-   Analytics
-   Organization performance statistics
-   Map-based location display

### Future enhancements

-   Duplicate complaint detection
-   Image-based issue recognition
-   Notifications
-   Multilingual complaints
-   Geographic analytics
-   Response-time analysis
-   Overdue complaint escalation

Prioritize a complete working complaint lifecycle over optional
features. Simplify the scope if necessary rather than leaving core
workflow steps broken.

## 15. Three-Hour Development Plan

  -----------------------------------------------------------------------
  Time                                Task
  ----------------------------------- -----------------------------------
  9:00--9:15                          Understand the announced theme,
                                      create a new public GitHub
                                      repository, initialize Next.js and
                                      Supabase.

  9:15--9:40                          Build app layout and role
                                      navigation; set up database,
                                      authentication/demo access, and
                                      organization seed data.

  9:40--10:15                         Build citizen complaint form,
                                      persistence, My Complaints, and
                                      basic public Community Issues page.

  10:15--10:40                        Integrate Gemini analysis for
                                      classification, priority, summary,
                                      and organization recommendation.

  10:40--11:15                        Build admin dashboard, complaint
                                      review, AI recommendations, and
                                      organization assignment.

  11:15--11:35                        Build organization dashboard,
                                      assigned complaints, progress
                                      updates, and resolution submission.

  11:35--12:00                        Integrate, test, fix critical bugs,
                                      deploy, verify the live URL, and
                                      submit.
  -----------------------------------------------------------------------

This is a target schedule, not a guarantee. If time becomes limited,
preserve the end-to-end complaint workflow and reduce optional UI or
analytics.

## 16. Live Demonstration Sequence

A concise demonstration can show the full workflow:

1.  A citizen submits a water-leakage complaint with a description,
    image, and location.
2.  AI suggests Water and Sanitation, High priority, a concise summary,
    and the relevant registered organization.
3.  An administrator reviews the AI result and confirms the assignment.
4.  The organization logs in and sees the assigned complaint.
5.  The organization changes the status to In Progress.
6.  The organization submits resolution details and a photo as evidence.
7.  The administrator reviews and approves the resolution.
8.  The complaint status becomes Resolved.
9.  The citizen sees the updated status and approved evidence.
10. The Community Issues page displays the anonymized complaint and its
    resolved status.

This sequence demonstrates the three portals, AI assistance, role-based
access, assignment, progress tracking, and resolution verification.

## 17. Competition Compliance Checklist

-   Adapt the idea to the theme announced at the event.
-   Create the project, code, design, and deployment from scratch after
    the permitted start time.
-   Create a new public GitHub repository after the start time, as
    required by the event rules.
-   Ensure the team understands and can explain the implementation.
-   Use AI tools responsibly; do not submit unexplained generated code.
-   Ensure all visible buttons, forms, and actions work.
-   Deploy the application and verify the live URL if possible.
-   Prepare a 5--7 minute live demo; the event format does not allow
    slides.
-   Submit before the portal closes.

**Rule-book reference:** The event-specific requirements should be
checked against the official Air Webathon '26 rule book supplied for
this planning conversation.
