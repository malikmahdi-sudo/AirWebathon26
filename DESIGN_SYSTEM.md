# ResolveAI design system

**Approved palette: Option A · Civic Slate & Terracotta.** Use the Option A column for every portal and public page. In the assignment queue, a copper keyline marks the selected report, a crimson High badge identifies urgency, and a charcoal button confirms the assignment.

## Palette options

**Option A · Civic Slate & Terracotta.** A warm stone canvas frames white work surfaces. Charcoal anchors navigation and primary buttons. Burnt copper marks the active queue and selected row. Ochre identifies ongoing work and muted forest green identifies verified repairs.

**Option B · Nordic Navy & Teal.** Cool alabaster separates white panels from a midnight navy navigation rail. Teal-emerald marks focus and selection. Deep pine, amber and crimson carry explicit state labels in compact badges.

| Semantic token | Option A | Option B | Use |
| --- | --- | --- | --- |
| `canvas` | `#F7F7F5` | `#F4F6F8` | Workspace background |
| `surface` | `#FFFFFF` | `#FFFFFF` | Tables, inspector, inputs, context bar |
| `subtle` | `#EFEFEB` | `#EAF0F2` | Column headers, hover backgrounds, badge fill |
| `line` | `#D5D5CE` | `#CFD9DE` | Structural dividers and table rules |
| `ink` | `#20252A` | `#172B35` | Headings, field values, complaint titles |
| `muted` | `#565C61` | `#4A606B` | Supporting text, inactive icons, control outlines |
| `brand` | `#182230` | `#0F2942` | Navigation rail, primary action, inline links |
| `brand-fg` | `#FFFFFF` | `#FFFFFF` | Text and icons on brand |
| `accent` | `#C2410C` | `#0D9488` | Selected-row keyline, active-tab underline, focus ring on light surfaces |
| `status-resolved` | `#356444` | `#176348` | Verified resolution |
| `status-progress` | `#855B16` | `#795814` | Active work, pending verification, medium priority |
| `status-urgent` | `#A22D41` | `#A32F43` | High priority, invalid complaint, action required |
| `status-neutral` | `#535B61` | `#4B606C` | Intake, review, assignment, low priority |

Define the Option A values in the Tailwind v4 `@theme` block in `src/index.css`, following `@import "tailwindcss";`. Each token becomes a `--color-*` variable. Map the project's `--color-accent-teal` utility alias to `var(--color-accent)` so it uses the approved burnt copper. Use semantic utilities such as `bg-canvas`, `border-line`, `text-ink`, `bg-brand`, `text-brand-fg` and `text-status-resolved` throughout JSX. Keep hex literals in the theme.

### Status and priority

| Status label | Color family | Lucide icon |
| --- | --- | --- |
| Submitted | Neutral | Inbox |
| Under Review | Neutral | Search |
| Assigned | Neutral | UserCheck |
| In Progress | Progress | Wrench |
| Resolution Submitted | Progress | ClipboardCheck |
| Resolved | Resolved | CircleCheck |
| Rejected | Urgent | CircleX |
| Needs More Information | Urgent | MessageSquare |

Use the full status label, a 14 px icon and semantic foreground on a subtle background, with a 1 px line border and 6 px corners. Keep priority in its own labeled column or field. Pair Low, Medium and High with neutral, progress and urgent text respectively. For example, a high-priority report can retain its High priority alongside a green Resolved badge.

## Portal shell

- **Persistent left sidebar.** Reserve 224 px on wide screens for the workspace name, portal name and role-specific destinations. Keep navigation visible while the queue scrolls. Use a brand background with brand-fg labels. Distinguish the active route with a leading marker, heavier label and current-page semantics.
- **Top context bar.** Use a 56 px surface bar with a bottom rule. Show the current workspace and page on the left. On the right, the Role Switcher offers Citizen/Requester, Operations Admin and Field Organization. Display the active identity. Entering a different live role requires an authorized account.
- **Organization account switcher.** In Field Organization, show the active team name beside the Role Switcher. Selecting another account closes the inspector and loads that account's assigned work after sign-in. In demo mode, switching between seeded teams demonstrates the same queue change.
- **Queue.** Place the page title, result count and one primary action above the filters. Align the reference, complaint title/location, priority, status, assigned team and updated time into stable columns. Give the title the flexible width. Preserve filters, selected record and scroll position when returning from detail.
- **Split inspector.** At 1280 px and wider, reserve 384 px beside the queue for the selected record. Lead with its reference, title and status. Follow with location, reporter-visible details, AI suggestion and confirmed assignment, evidence and chronological timeline. Put the next permitted action near the information needed for that decision. For verification, show the submitted repair and evidence together with Approve and Return for further work.
- **Smaller windows.** Below 1280 px, open the inspector as a routed detail view with a Back to queue action. Below 900 px, move sidebar destinations to a keyboard-operable navigation drawer. On phones, show reference, title, priority and status in stacked rows. The detail view carries the remaining fields. Keep role switching accessible from the context bar.

## Typography and spacing

| Element | Typeface | Size / line height | Weight |
| --- | --- | --- | --- |
| Page heading | Inter | 28 / 36 px | 650 |
| Inspector title | Inter | 20 / 28 px | 600 |
| Section heading | Inter | 16 / 24 px | 600 |
| Body, table row, form control | Inter | 14 / 20 px | 400 body, 500 controls |
| Column header, label, badge | Inter | 12 / 16 px | 600 |
| Reference, timestamp | JetBrains Mono | 12 / 18 px | 500 |
| KPI value | JetBrains Mono | 24 / 32 px | 600 |

Use system sans-serif and monospace fallbacks. Apply `tabular-nums` to references such as `RA-2026-001`, timestamps, counts and KPI values. Left-align identifiers, right-align comparable numeric values, and use sentence case for actions.

Use a 4 px spacing base. Set icon-to-label gaps at 8 px, table cell padding at 12 px horizontally, related form-field gaps at 16 px, and section padding at 24 px. Use 32 px between major sections and 16 px page gutters on phones. Aim for 44 px queue rows and 36 px desktop controls. Allow rows to grow for wrapped labels and provide 44 px touch targets on mobile.

## Components and interaction

- **Structure.** Use 1 px semantic borders, 6 px radii for buttons and inputs, and 8 px radii for panels and tables. Group KPI values in a single ruled strip. Use solid surfaces, Lucide line icons and restrained emphasis. Reserve strong color for actions, selection and status.
- **Buttons and forms.** Give each action a specific label such as “Assign team” or “Approve resolution.” Use brand with brand-fg for the primary button. Use ink for small action text on light surfaces and accent for the marker. Label every input, explain invalid fields beside the control, and keep entered values on failure.
- **Queue and inspector.** Search and filters update the records and count together. The reference link opens the record by keyboard. Use subtle fill and an accent keyline for selection. Provide a clear-filters action when filters hide all rows. Return focus to the originating row when detail closes.
- **Triage and assignment.** Label the suggested team and its routing reason in the review panel. Show the confirmed assignment in its own field. If analysis is unavailable, keep submission available for manual review. The admin can override category and priority and confirm the responsible team.
- **Timeline and evidence.** Each timeline entry shows actor, action, timestamp and applicable remarks. Keep the submission, its photos and the admin decision linked. An uploader shows the selected file, preview, remove action, save result and retry on failure. A failed save keeps the work in its prior state.
- **Dialogs and feedback.** Label each dialog, keep focus inside it, support Escape and restore focus on close. A successful action updates the queue, inspector and timeline from the same persisted record. Explain disabled actions and present save failures beside the action.
- **Accessibility.** Use visible 2 px focus indicators with an offset, using accent on light surfaces and brand-fg on the rail. Keep normal text at 4.5:1 contrast or higher and meaningful icons and focus indicators at 3:1 or higher. Check default, hover, focus and selected states for the locked palette. Use text and icon shape alongside color for every status.
