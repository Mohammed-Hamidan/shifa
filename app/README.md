# SHIFA | شفاء

Local facility workspace for synthetic data. The source lives in this directory. The earlier prototype and documentation are independent sibling directories.

## Start locally

Use PHP 8.4 with PDO SQLite, Composer and Node 22.12+ or 24 LTS. Run the following from the app directory in PowerShell. For an already initialized workspace, only the last command is needed.

```powershell
composer install
if (!(Test-Path .env)) { Copy-Item .env.example .env; php artisan key:generate }
if (!(Test-Path database/database.sqlite)) { New-Item database/database.sqlite -ItemType File }
php artisan migrate --seed
npm.cmd ci
npm.cmd run build
php artisan serve --host=127.0.0.1 --port=8126
```

Open http://127.0.0.1:8126/login and enter the demo workspace. Use English or Arabic. Register a fictional alias, open the record, schedule a date and mark a due appointment complete. The dashboard uses the Tripoli calendar. Its weekly chart counts scheduled visits from today through day six. Appointment dates are unique per patient, including cancelled dates in this first iteration.

## Verify

```powershell
php artisan test
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd run build
```

Feature tests use a separate in-memory SQLite database. The demo seeder adds a single local account and fictional patients with appointment dates relative to the first seed. Repeating the seed preserves edits.

## Scope

The local selector opens eleven fixed synthetic identities without passwords. Keep it on loopback, never proxy it or expose it to a network. Never enter personal information. Browser sessions check the selected assignment at every protected request. The UI loads the small authorized dataset for local filtering.

## Try the access flows

- Sign in as officer. Select the facility code in the header to switch between Tripoli and Benghazi. Only the healthcare officer role can open patient records.
- Sign in as manager and request an officer assignment using a fictional lowercase username. The end date is exclusive in Tripoli time. Sign out, select admin, approve with a reason, then copy the one-time code before leaving the page. Use Invitation on the login screen within 24 hours to set a local password. Existing usernames receive approved assignments directly.
- An admin can also sponsor officer or facility manager assignments. Switch to reviewer to decide an administrator's own proposal. Both administrator identities have the same permissions. Review accounts, sessions and audit events from their menu.
- Use regional to propose a western facility and national to review it. Only approved sites whose opening date has arrived can receive grants. Retirement is blocked by patient records or outstanding assignments. Returned proposals remain on file and require a new proposal with a distinct code in this release.
- For an existing v1 workspace, run php artisan migrate and php artisan db:seed --class=AccessSeeder once. Previous browser sessions require a fresh login. The legacy users.facility field does not confer any access.

## National dashboard and monthly reports

Choose national to open the dashboard. Regional coordinators and facility managers can reach it from the directory. The server restricts their results to the assigned region or facility. Use the map, keyboard, table or selectors to focus a facility. Select a metric to change the series. Monthly reports shows the breakdown and six calendar months of values.

- Sample network uses six fictional facilities. November 2026 matches the design example of 8,600 reported days out of 10,000. The example never creates patients or changes local totals.
- Local records reads the SQLite training workspace. Results are grouped by episode site. Periods start at local midnight in Africa/Tripoli. The current month is partial. Eligible days are counted by deadline, with late receipts through the displayed refresh time. Refreshing recalculates the results. The identifier describes the returned view.
- Small local groups of one to four are withheld along with dependent totals. A zero denominator has no percentage. This provisional rule needs disclosure review before use with real data. Transfer attribution and verified site submissions remain outside this dashboard.
- The offline outline in resources/js/libya.ts uses the Libya exterior ring from Natural Earth 1:50m Admin 0 Countries. Markers use the prototype's approximate city centres. Reporting groups are illustrative. No patient locations are plotted. Additional sites without city anchors remain available in the table.

## Custom reports and releases

For an existing installation run `npm.cmd ci`, `npm.cmd run build`, `php artisan migrate` and `php artisan db:seed --class=ReportingSeeder`. The renderer needs Node.js and Google Chrome on the application host. Configure REPORT_NODE in .env if the executable differs from the default Windows installation path. PHP must support subprocesses.

1. Sign in as analyst, choose a month, grouping, indicators and document language. Save the definition. Prepare an edition to submit it for independent review. A partial month or a failed structural check blocks release.
2. Sign out. As national, open Release review, inspect the values and enter a reason to approve or return the edition. Approval rechecks the displayed data. A changed result requires another revision.
3. The analyst or national reviewer with a separate export capability can generate a PDF or XLSX from the approved snapshot. Download it from the same account and assignment within 15 minutes. The deadline applies to retrieval, not to copies already saved on disk.
4. The analyst can open a definition again to prepare a numbered revision with a reason. To change the filters, customize a copy. Earlier approved editions retain their frozen values.

PDF uses headless Chrome and the embedded SHIFA fonts. Excel uses numeric cells, literal text and a right-to-left sheet for Arabic. Generation runs synchronously on this local build. Expired payloads are pruned on subsequent generation. Verified submission completeness, full clinical quality checks, production identity assurance, queued rendering and distribution to external recipients are outside this demo.

## TB monitoring walkthrough

On an existing access-enabled installation run `php artisan migrate` and `php artisan db:seed --class=TreatmentSeeder`. A fresh installation already includes the fixtures. Use synthetic entries only.

1. Select patient to submit a check-in or a help request for LY-1301. The receipt confirms that the server stored the statement. No external messages or calls are made. The browser portal has one fixed synthetic link and requires connectivity.
2. Sign out and select clinician. In TB follow-up, review the same episode and record a signed assessment. The ordinary officer can open cases and read the queue without signing. Only the seeded clinician has the additional signing flag. Signatures record the local identity and time.
3. Open another patient record to create an episode. Enter a fictional source and instructions. Each signed version schedules 1–90 days in Tripoli time with an exclusive end date and up to one approved pause. The demo supports successive non-overlapping versions only.
4. Missing reports create one follow-up per eligible day after the demo cutoff of 02:00 the following morning. The queue refreshes on access. For unattended checks run `php artisan schedule:work` locally. Run `php artisan care:follow-ups` for a single sweep. Late reports preserve earlier reviews and reopen follow-up. A help request is a local queue item only.
5. Review outstanding items and sign an outcome. Closure is a separate action requiring a current outcome and no outstanding work or remaining eligible days. Programme rules and deadlines are placeholders for review.

### Clinical records and laboratory

Use the local demo selector. As `clinician`, open a patient’s clinical record, sign a consultation, then request a test from Diagnostics or Laboratory. The queue starts empty. Use synthetic text and files only.

As `lab` at TRP-01, open the order, confirm collection and enter the generated specimen identifier on receipt. Submit a sample result. Switch to `clinician` to return it with a reason or verify it. The entering user cannot verify the same submission. Returned versions remain in order history. Verification is final in this demo. Staff receive in-app notices for verified results for seven days.

Facility care officers can view charts, read approved results and add documents. Clinical signers can archive documents. The local database stores PDF, JPEG and PNG attachments up to 1900 KB each. Type checks are basic. Production needs malware scanning, encryption, retention rules, controlled amendments, clinical validation and independently protected audit logs. Consultation signing records the authenticated author and time.

### Pharmacy and inventory

The local TRP-01 demo includes three synthetic products and four batches. Existing development installations can run `php artisan migrate` then `php artisan db:seed --class=PharmacySeeder` once. No patient prescriptions are seeded.

1. Select `clinician` at TRP-01. Open Pharmacy or Medication history in a clinical record. Sign a test prescription for 10 units of DEMO-A with an explicit end date and synthetic text.
2. Select `pharmacist`. Review the proposed batch split, then confirm. The initial demo takes 8 units from A-12 and 2 from A-100. Open Movements to reconcile stock against the prescription code.
3. Use Inventory to create products and receive uniquely numbered batches. Use Batches to record a write-off with a reason. The pharmacist sees patient references and prescription details without clinical notes.

Each prescription covers one item, fulfilled in full once. A clinical signer may cancel a pending prescription with a reason. The demo uses inclusive local dates and consumes the earliest eligible expiry first. Insufficient stock or a changed allocation blocks the transaction. Alerts cover pending prescriptions, usable stock at or below the configured minimum, expired batches and batches expiring within 30 days. These are demo defaults. This module does not validate medication choice, dosing, interactions or allergies. Production requires clinical and pharmacy review, reconciliation controls and concurrent testing on the target database.

### Referrals and transfers

Use two distinct demo users. In Tripoli, select `officer`, open a patient and select Refer patient. Choose Benghazi and either Consultation or Transfer care. Enter a synthetic reason without names or identifiers and confirm authorization. One open request per patient is allowed. Only the sending site can withdraw the request.

Sign out and select `clinician`. Use the facility switcher to choose BEN-01. Open Referrals from the menu or bell. The receiving team sees the shared reason and referral code. Acceptance alone does not unlock the chart. Declining, withdrawing and answering a consultation require a note. Consultations close with a reply and leave ownership unchanged.

For a transfer, confirm arrival, review scheduled dates and select an existing or new follow-up date. Acceptance and handover require a different user from the sender. Outstanding lab work, unexpired pending prescriptions, a duplicate destination reference or changed appointment list block handover. On confirmation the patient, scheduled appointments, active care episode and linked patient access move together. The receiving officer assumes the episode. The patient keeps the same identifier and check-in history. Incoming staff can see prior consultations, documents, verified results and dispensed medication history. Original clinical records retain their site. The former site retains the referral trail and loses access to the chart. Local programme reports assign each episode to the facility responsible at period end.

Only use synthetic data. Identity and sharing permission are staff attestations in this demo. Verify consent, referral governance, appointment coordination, regional data sharing and audit requirements before deployment.

### Contacts and screening

Select `officer` and open Contacts, or follow the contact register link from a care episode. Choose an active episode and a synthetic local code such as `C-01`. The code must be unique within that episode. Do not enter personal details. Confirm authorization and set the outreach date. Staff can log unsuccessful outreach, book with consent, change a date or record refusal. The `clinician` account can sign a screening entry, arrange follow-up and sign its completion. There are no automatic clinical recommendations or outbound messages.

The register starts empty. Each action stores its actor, facility, time and revision. Registration and booking require staff attestations. Open items due today or earlier appear in the in-app inbox. Operational access follows the patient's current facility. Clinical validation, consent governance and privacy review are required before real use.

### Screening atlas

Select `national` and open Screening atlas in Analytics, or visit `/analytics?view=screening`. Use the illustrative six-site network to explore the layers. Local mode uses the register. Managers see only local data for their own facility. Regional users are restricted to their region. Zoom or drag the map and select a city or a table row. The Natural Earth outline and city-centre markers are bundled locally. No contact locations are collected. Facilities without coordinates remain in the comparison table.

Each month shows the cohort registered that month and its state at the cutoff, attributed to the registering site. A person linked to two episodes counts twice. Screened includes signed entries awaiting further review. Coverage uses all registrations including refusals. Overdue counts open items with a due date before the cutoff day. Charts show programme activity, not population prevalence. Late changes do not rewrite a completed month. Local groups of 1–4 and related totals are withheld, including when fewer than five episodes contribute. Blank values are distinct from zero. These demo safeguards do not guarantee anonymity.

### In-app notifications

Open the bell or visit `/notifications`. Patient reminders start off. Enable today’s pending check-in and scheduled visits today or tomorrow independently. Quiet hours use Tripoli time and may cross midnight. Opening or refreshing the page checks current eligibility. Visits receive a fresh reminder on the day of the appointment.

Officers see unresolved follow-ups within the selected facility. Administrators see pending requests from other sponsors. National reviewers see pending reports and analysts see decisions on their own work for seven days. Reading an item leaves its source unchanged. The inbox derives active items on demand and stores read receipts per assignment. There is no background push, SMS or email delivery.

Before clinical use, replace local passwords, demo identities and manual invitation handoff with verified OIDC, MFA and protected enrolment. Complete identity matching, patient enrolment, the remaining role matrix, read auditing, retention, backup and recovery. Verify concurrency and migrations against PostgreSQL. The offline mobile API, devices and native app remain future work.

