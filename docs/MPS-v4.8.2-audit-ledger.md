# MPS v4.8.2 — Audit Ledger (working record)

**Audit baseline (corrected after source cross-check)**
- Complete uploaded source file: `Code(20261130-114232).gs`, 524,185 bytes, SHA-256 `bc8051e5292536ccbbba7e4821c8b814083c0befb78993c9654b93abc7fffd23`. This file includes the Drive file/folder privacy helpers and owner-only admin bootstrap, and its `sendVipInvite_()` treats `getChatMember` as observation only.
- Commit `66d745f` (`candidates/Code.gs`) contains the Trading Journal schema/API delta, but is **not safe to use verbatim**: it omits `assertMpsDriveFileTreePrivate_()` and `initializeMPSAdmin_()` and reintroduces `reconcileVipMembershipFromTelegram_()` from invite-time `getChatMember` observation.
- Rebuild baseline: preserve the complete uploaded source and selectively integrate the Journal schema/provisioning/API changes from the tested PR #191 candidate, while retaining the event-authoritative VIP transition behavior.
- Integrated candidate under review: PR #191, branch `fix/mps-trading-journal-vip-gate`, latest verified head `386528f92ca5ef6bc01f51c6b5a4fe02b397e658`.
- PR #191 is still Draft/open; it is not merged and has not been deployed to Apps Script or GitHub Pages.
- Latest observed CI for PR #191: 109/109 workflow steps succeeded. This is a mocked/static test result, not a live Apps Script, Drive, Telegram, or production test.
- Production snapshots `apps-script-live/Code.gs` and `apps-script-live/Index.html` remain separate from the candidate.

Severity: **P0** release blocker/security boundary; **P1** high priority; **P2** medium/operational; **P3** polish or policy confirmation.

## P0 — Release blockers

### A-001 — Live Apps Script source snapshot does not enforce VIP gates
- Evidence: `apps-script-live/Code.gs` has no `requireVipPortal_`; the premium endpoints such as Market Pulse, Learning, Dashboard, Heatmap and Trading Signals use member-level authorization in this snapshot.
- Candidate PR #191 adds VIP gates, but is unmerged and undeployed.
- Impact: if the live Apps Script deployment matches this snapshot, an approved non-VIP member may reach premium endpoints.
- Required: migrate the corrected candidate to Apps Script only after the complete candidate passes audit and tests; then verify deployed version and direct API rejection for non-VIP sessions.
- Runtime caveat: the actual deployed Apps Script source was not directly readable from this GitHub audit.

### A-002 — Public News API exposes full published analysis without authentication
- Evidence: `candidates/Code.gs` defines `MPS_PUBLIC_NEWS.includeAnalysis: true`; `apiGetPublicNews()` has no member/VIP authorization and filters only on `Status === 'Published'`. It returns `Summary` and associated `Analysis` fields, including XAUUSD bias and bullish/bearish scenarios.
- The public News view in `candidates/Index.html` calls this API before login.
- The API ignores the news `Access` column; its code comment explicitly describes News & Review as fully public.
- Impact: VIP research/analysis can be scraped by anyone. This conflicts with the approved product rule: public receives teaser only; full News & Review is VIP.
- Required: public endpoint must return teaser-only fields, no analysis, no full context, and no unrestricted full summary. VIP endpoint must require verified VIP access. Bump the public-news cache key when correcting the boundary.

### A-003 — Member Intelligence returns premium calendar/analysis to non-VIP members
- Evidence: `buildMpsMemberIntelligence_()` attaches published analysis to news rows without requiring `includeVipContent`; it also returns published calendar rows to every authenticated member. `apiGetMemberIntelligence()` initially requires only `requireMember_()`.
- `isMpsNewsAccessible_()` permits `PUBLIC` and `MEMBER` rows to non-VIP members and treats blank access as `MEMBER`. Existing tests explicitly assert this behavior.
- Impact: non-VIP members can receive full news analysis/calendar data, contrary to the VIP-only News & Review/calendar requirement.
- Required: VIP-only full data and calendar; non-VIP receives no more than public teaser data. Update the existing tests, which currently encode the wrong product boundary.

### A-004 — Active IB verification was lost from the candidate source
- Evidence: candidate `candidates/Code.gs` has no `apiAdminSetIbVerification()`; `memberHasActiveEntitlement_()` returns true for any row whose deposit status is `Disetujui`, without checking the Membership Plans `IB Verification Status`.
- Candidate registration creates Active IB plans with verification status `PENDING`, but approval/activation does not require verified IB status and does not update the IB verification fields.
- The old test `tests/apps-script/rebuild-admin-ib-pin-rollback.test.mjs` reads `rebuild/v4.8.1/Code.gs`, where the IB verification function and entitlement check exist. It does **not** test the candidate source. This explains why CI can pass while the candidate has lost the workflow.
- Impact: deposit approval alone can be treated as an indefinitely active Active IB entitlement, without verified Exness IB status.
- Required: restore a candidate-native Admin IB verification workflow, require verified status before approval/activation and entitlement, handle UNVERIFY/review states, and add tests that import `candidates/Code.gs` directly.

## P1 — High-priority functional/security corrections

### A-005 — Active IB plan ledger remains inconsistent
- Evidence: `activateMemberAfterPin_()` updates the plan row only for Regular members. Active IB plan status and `IB Verification Status` are not transitioned after approval.
- Required: explicitly reconcile Active IB plan status, verifier, timestamp, review state, and member entitlement atomically; rollback all related rows on failure.

### A-006 — Active IB deposit submission lacks the requested Telegram archive/backup
- Evidence: `registerMember_()` correctly returns no initial admin Telegram message. However, `saveDeposit_()` also returns an empty `telegramMessage`, so `submitCore_()` sends no admin archive after an Active IB deposit submission. Regular QRIS and Regular renewal flows do create admin Telegram messages.
- Required: after the deposit transaction commits and the lock is released, send a privacy-minimized admin archive for the registration + deposit submission. Do not send an initial-registration alert. Do not include proof URLs, PINs, passwords, OTPs, or other secrets.

### A-007 — Admin bootstrap instruction name does not match the private function
- Evidence: the user-reported runtime instruction says to run `initializeMPSAdmin()`, but the reviewed source defines only owner-checked `initializeMPSAdmin_()`. The current candidate source does not contain the reported message, so it may come from an older deployed version.
- Impact: the owner may try to run a function name that does not exist. The underscore is intentional: a public no-underscore wrapper could be exposed to `google.script.run` on an execute-as-owner web app.
- Required: keep the owner-only private implementation; update all visible diagnostics/run instructions to the exact editor function name `initializeMPSAdmin_()`. Do not add an unauthenticated public wrapper. Verify the owner can run the private function from the Apps Script editor.

### A-008 — Journal page still advertises a live route in the candidate's public pages
- Evidence: PR #191 is based on commit `66d745f` and does not include PR #190's `journal.html` safety update. The base `journal.html` still links to the Apps Script portal. The live `apps-script-live/Index.html` also has a Journal UI gated only by member session, while the live backend snapshot has no Journal APIs.
- Candidate `Index.html` correctly keeps the Journal UI disabled and the candidate Journal APIs use `requireVipPortal_()`.
- Required: port the safe disabled Journal copy from PR #190 into the consolidated candidate; retain the candidate portal's disabled state until VIP-positive/negative runtime tests pass.

### A-009 — Candidate test suite is mixed across different source files
- Evidence: `rebuild-admin-ib-pin-rollback.test.mjs` and other `rebuild-*` tests load `rebuild/v4.8.1/Code.gs`, while `api-contract.test.mjs` reads the candidate. Therefore the green 109-step CI run does not mean every legacy rebuild test exercised `candidates/Code.gs`.
- Required: retarget relevant tests to the actual candidate source, or clearly separate legacy reconstruction tests from candidate acceptance tests. Candidate release acceptance must run against the exact candidate file.

### A-010 — Journal tests only prove non-VIP rejection, not successful VIP use
- Evidence: the candidate API contract test checks that all three Journal APIs reject non-VIP sessions before sheet/rate-limit access and checks member-row ownership statically. It does not execute a successful verified-VIP CRUD path.
- Required: add positive VIP read/create/update/delete tests, cross-member isolation tests, replay/idempotency tests, and rollback tests against candidate source.

### A-011 — Admin preview access does not cover all menu items consistently
- Evidence: Learning admin list and VIP News preview are Super Admin-only; Calculator and Journal have no admin-preview API; Trading Signals has an admin health endpoint but not a full read-only preview. Other admin menu APIs accept ordinary Admin.
- Required: provide consistent read-only admin preview for every menu without member ID/PIN; preserve stricter Super Admin requirements for configuration, writes, and destructive actions.

### A-012 — Database Drive privacy check does not traverse the parent chain
- Evidence: `openDatabase_()` checks the spreadsheet's own `getSharingAccess()` but does not call `assertMpsDriveFileTreePrivate_()`. The Drive audit similarly inspects the spreadsheet itself without traversing ancestors.
- Required: verify the database file and every parent folder are private before opening it. Extend the storage audit and tests to simulate a private file inside a public/shared parent.

### A-013 — System configuration audit can report a missing VIP group as healthy
- Evidence: `apiAdminCheckSystemConfiguration()` uses `!vipGroupId || numericPattern`, which returns true when `MPS_TELEGRAM_VIP_CHAT_ID` is empty.
- It also reports webhook-secret transport as true unconditionally and does not check the Trading Journal sheet schema.
- Required: missing VIP group must be a failed check when VIP modules are enabled; check journal schema/provisioning and report webhook configuration accurately.

## P2 — Operational, content, and release-readiness findings

### A-014 — Public News teaser experience is incomplete
- Evidence: News schema has no preview-image field; `apiGetPublicCenter()` currently returns `news: []`; public `news-review.html` is static and does not render a live teaser feed.
- Required: expose safe public teaser cards with image/fallback, title, category, short summary and source attribution; never include VIP analysis. Preserve VIP full-detail gating.

### A-015 — Public Center is deliberately disabled
- Evidence: `config.js` has `publicCenter.enabled: false`; backend public-center flag is fail-closed. The public site therefore does not receive the live ticker/announcement feed yet.
- Status: safe release gate, not an accidental enablement. Do not enable until the candidate is deployed and feed/privacy checks pass.

### A-016 — Duplicate ticker renderer in Apps Script Index expects the wrong field
- Evidence: backend `apiGetPublicCenter()` returns `MemberName`; the Apps Script candidate Index renderer filters `PublicAlias`. The public GitHub `js/public-center.js` renderer correctly expects `MemberName`.
- Required: align the Apps Script renderer with the API contract and add a renderer contract test.

### A-017 — VIP authorization cache can remain valid after Telegram removal
- Evidence: `requireVipPortal_()` caches a successful membership check for 60 seconds under a session-derived key; Telegram leave/kick event does not invalidate that session-derived cache.
- Required: invalidate member VIP cache on leave/kick or use a member-keyed cache that the webhook can revoke; otherwise document and test the maximum revocation delay.

### A-018 — Journal mutations are not added to the MPS audit log
- Evidence: Journal save/update/delete functions enforce ownership and VIP access but do not write action audit events.
- Required: audit metadata-only create/update/delete events (member reference + journal ID + action), without logging trade notes or sensitive journal content.

### A-019 — Journal list scans the entire journal sheet
- Evidence: `apiGetTradingJournal()` reads all journal rows then filters by member. Per-member active cap exists, but total sheet size is not bounded.
- Required: introduce bounded/paged reads or a safe member index before production scale; retain member scoping.

### A-020 — Backup/recovery is manual and database-only
- Evidence: `apiAdminCreateBackup()` creates a manual spreadsheet copy; no scheduled backup trigger was found. Restore creates a database recovery candidate only and explicitly excludes proof files, Learning assets, Script Properties, Apps Script source, triggers, and Telegram webhook configuration.
- Required: define and test a complete recovery plan, scheduled backup policy, retention, and separate backup of source/configuration/assets. Do not claim full disaster recovery from the spreadsheet-only backup.

### A-021 — Domain-copy monitoring is not implemented in the repository
- Evidence: no automated domain/site-clone monitoring workflow or scheduled monitor was found.
- Required: define a monitoring approach and alert destination if this remains an approved security requirement.

### A-022 — Admin login requires TOTP in addition to password
- Evidence: `apiAdminLogin()` requires valid Admin and Super Admin TOTP secrets. Earlier UX requirement described admin review using the admin password without member ID/PIN.
- Required: retain strong MFA if security policy approves it, but make the requirement explicit in the Admin UI/onboarding. Do not silently present this as password-only.

### A-023 — Applicant preview can be claimed before deposit/payment submission
- Evidence: `MPS_PREVIEW.applicantNeedsSubmission: false`; a pending applicant can receive a second 10-minute sample preview before submitting payment/deposit.
- The pack contains sample metadata only (no PDF, Pulse/Signals data, news analysis, or Calculator code), so this is not full VIP access.
- Required: confirm alignment with the no-free-trial policy; safest default is to require payment/deposit submission for the applicant preview.

### A-024 — Public pages from PR #190 are not fully carried into PR #191
- Evidence: PR #191 does not include PR #190's changes to `journal.html`, `join.html`, `news-review.html`, and `heatmap.html`.
- Required: port the safe copy/disclosure changes into the consolidated candidate. Do not merge both PRs independently.

### A-025 — PR #190 service-worker change should not be copied blindly
- Evidence: PR #190 removes the `no-cache` exclusion, but the non-code asset branch is cache-first. This can cache a public `no-cache` response and continue serving it without network revalidation.
- Required: keep the stricter current exclusion, or redesign/test all `no-cache` asset paths before changing service-worker behavior.

### A-026 — Version identifiers are inconsistent/stale
- Evidence: candidate source still reports `4.8.1-diag7` / `4.8.1`, while the approved target label is `MPS v4.8.2 – Public News & VIP Gate Release`; PR wording also uses a separate v4.9 label.
- Required: normalize Code.gs, Index.html meta/version display, release notes, and PR title/body to the approved release label after fixes are complete.

### A-027 — Netlify deployment is not represented in this repository
- Evidence: no `netlify.toml`, Netlify functions, or Netlify deployment workflow was found. The repository has GitHub Pages deployment workflow.
- Required: verify the actual Netlify site/connection separately; do not claim Netlify has been updated from this repository audit.

### A-028 — Telegram webhook secret is transported in the URL query
- Evidence: webhook secret is checked via the `mpsw` query parameter because Apps Script does not expose request headers in this flow; configuration comments warn that the full URL must be protected and rotated if exposed.
- Required: retain strict secret strength/rotation and avoid sharing full webhook URLs. Consider a header-validating proxy/edge function only if an approved Netlify/Cloudflare deployment is available.

### A-029 — Storage audit is partial by design
- Evidence: Drive audit scans at most 100 files per Proof/Learning folder and reports when the scan is partial; it does not recursively inspect all nested items/ancestor chains.
- Required: preserve the partial-result warning and add recursive/ancestor-aware checks before treating the audit as complete.

### A-030 — Candidate Journal self-test is incomplete
- Evidence: `mpsSelfTestPremiumGates()` does not include the three Journal APIs or News access boundaries.
- Required: add Journal and News public/member/VIP checks to the self-test and candidate acceptance suite.

## Positive checks retained
- Claude's commit `66d745f` is the baseline; it includes the Trading Journal schema and explicit sheet provisioning.
- PR #191 candidate uses `requireVipPortal_()` for all three Journal APIs and scopes reads/updates/deletes to the authenticated member.
- PR #191 includes Drive file-tree privacy helper and owner bootstrap implementation from the security branch.
- Initial registration stores Application Ref only and returns no Telegram admin message; member ID is provisioned only after deposit/payment submission, while PIN/activation remain approval-gated.
- Regular QRIS fee is exactly Rp100,000 and remains separate from Exness deposit; Active IB first deposit minimum is Rp500,000.
- Telegram VIP status writes are driven by `chat_member` transitions; the invite-time `getChatMember` observation is not used to write membership state.
- Current public calculator prototype is informational/locked; candidate portal Journal UI remains disabled pending end-to-end verification.
- No production database, Script Properties, Drive assets, Telegram configuration, or live deployments were modified during this audit.

## Required order before release
1. Correct News/Calendar data boundaries and add leak tests.
2. Restore Active IB verification and entitlement enforcement in the candidate source.
3. Fix Admin bootstrap entry point and Admin read-only preview coverage.
4. Restore deposit Telegram archive and complete storage privacy checks.
5. Integrate safe public page copy; retain strict service-worker cache rules.
6. Add Journal positive-VIP tests, audit logging, cache revocation, and self-test coverage.
7. Normalize version label and verify deployment artifacts.
8. Run full candidate-only CI, then obtain explicit approval before any production deployment.


## Additional findings from continued audit

### A-031 — There is no separate VIP entitlement; every approved member can be invited and pass the VIP gate
- Evidence: `apiAdminIssuePin()` calls `sendVipInvite_()` after every successful member activation. `apiAdminRetryVipInvite()`, `processVipJoinRequest_()`, and `resolveMpsVipChatMemberTransition_()` check approved/active member status but do not check a separate VIP grant/entitlement. `requireVipMember_()` checks member approval, VIP Access row, and current Telegram group membership, but no separate entitlement record.
- Impact: Regular and Active IB members can be invited into the VIP group and gain VIP modules merely by joining, contrary to the approved rule that neither membership plan automatically includes VIP.
- Required: add an explicit, auditable VIP entitlement ledger and Super Admin grant/revoke workflow. Gate invite creation, join-request approval, chat-member transitions, ticker eligibility, and every VIP API on an active entitlement plus current Telegram membership. Remove automatic VIP invitations from ordinary PIN/member activation.

### A-032 — Active IB entitlement does not require verified Exness IB status
- Evidence: `memberHasActiveEntitlement_()` returns true whenever Database Member deposit status is `Disetujui`; it does not inspect the Membership Plans `IB Verification Status`. Active IB plans are created with `PENDING`, but there is no candidate-native `apiAdminSetIbVerification()` workflow and activation does not transition the Active IB plan to a verified/active state.
- Impact: deposit approval alone can activate an Active IB member and grant continuing entitlement without verified active Exness IB status.
- Required: restore a candidate-native IB verification workflow, require verified status for Active IB activation/entitlement, update plan verifier/timestamps/status atomically, and fail closed on UNVERIFY/review-required states. Retarget the old IB rollback tests to the candidate source.

### A-033 — Ordinary member approval automatically triggers VIP invite delivery
- Evidence: after `activateMemberAfterPin_()`, `apiAdminIssuePin()` unconditionally calls `sendVipInvite_()`; `apiAdminVerify()` invokes PIN issuance after approving a deposit/payment.
- Impact: even without an explicit VIP purchase/grant, approved Regular and Active IB members are queued for VIP access.
- Required: decouple member activation/PIN delivery from VIP invite issuance. Invite only after a separate active VIP entitlement is granted.

### A-034 — VIP leave/kick does not hide the public ticker event or invalidate its cache
- Evidence: `resolveMpsVipChatMemberTransition_()` creates a ticker event on ACTIVE transitions, but the LEFT/DENIED transition does not mark the member's prior ticker event Hidden. The post-transition cache invalidation only runs for ACTIVE; `mps_public_center_v481` can therefore keep serving stale activity for up to its cache TTL.
- Impact: a former/departed VIP can remain displayed as a current VIP join.
- Required: hide all visible ticker events for that member on LEFT/KICK/entitlement revoke and invalidate public-center cache on every relevant transition.

### A-035 — Apps Script Index ticker renderer uses a field the backend does not return
- Evidence: `candidates/Index.html` filters `data.activity` by `PublicAlias`, while `apiGetPublicCenter()` returns `MemberName`. The GitHub Pages renderer uses `MemberName` correctly.
- Impact: Apps Script portal ticker falls back to generic text instead of showing confirmed VIP member names.
- Required: align the Apps Script renderer with `MemberName` and add a backend/frontend contract test.

### A-036 — Candidate logout dereferences Journal elements that are not in the candidate DOM
- Evidence: candidate `Index.html` disables/removes the Journal form and member panel, but `logoutMember()` still calls `mpsJournalEntries.replaceChildren()`, `journalMemberPanel`, `journalLockedPanel`, and `mpsTradingJournalForm.reset()`.
- Impact: logout can throw a null-reference error and leave client-side cleanup incomplete.
- Required: remove stale references or restore the complete VIP-gated Journal UI; add a browser test that logs in and logs out from each member route.

### A-037 — Live Apps Script HTML and backend source snapshots are an incompatible pair for Journal
- Evidence: `apps-script-live/Index.html` contains the active Journal form and calls `apiGetTradingJournal`, `apiSaveTradingJournal`, and `apiDeleteTradingJournal`; `apps-script-live/Code.gs` contains none of those functions. Conversely, candidate Index keeps Journal disabled while candidate backend contains the APIs.
- Impact: deploying the live HTML with the live backend produces missing-function Journal calls; deploying candidate backend alone does not enable Journal UI.
- Required: produce one matched Code.gs/Index.html pair. Keep Journal disabled until the positive-VIP and negative-non-VIP acceptance tests pass, then enable only the VIP-aware UI.

### A-038 — Public News cache is not invalidated when news visibility/content changes
- Evidence: `apiGetPublicNews()` uses a script-cache key, but the admin news review/status/analysis update paths do not remove that key. A public item changed to VIP/Hidden can remain in the cached public response until expiry.
- Required: use a new cache namespace for the teaser-only response and invalidate it after every news publish, unpublish, access-level, or deletion change.

### A-039 — Public News route bypasses the backend Public Center feature flag
- Evidence: `doGet()` gates `publicCenter=1` through `MPS_PUBLIC_CENTER_ENABLED`, but `publicNews=1` calls `apiGetPublicNews()` unconditionally.
- Impact: the News endpoint remains reachable even when the backend Public Center is disabled; this makes the preview/release boundary inconsistent.
- Required: define an explicit News teaser feature flag or deliberately document News as a separate public service; never let the public endpoint return VIP analysis.

### A-040 — VIP verification accepts any one matching row even if duplicate VIP Access identities exist
- Evidence: `isVerifiedVipDatabaseState_()` uses `accessRows.some()`; one active matching row is enough even if duplicate rows for the same member/Telegram identity contain conflicting states.
- Impact: ambiguous or duplicated identity records do not fail closed at the VIP gate, even though transition processing rejects duplicate identities.
- Required: require exactly one matching member/Telegram/Chat row and reject duplicates or conflicting records.

### A-041 — Journal API documentation comment contradicts its actual VIP guard
- Evidence: the Journal API comment says “active member” while the three APIs actually call `requireVipPortal_()`.
- Impact: misleading maintenance documentation can lead a later change to weaken the guard.
- Required: update the comment and API contract docs to state verified VIP entitlement plus current Telegram membership.

### A-042 — Admin read-only preview still has gaps for Learning, News, Signals, Calculator, and Journal
- Evidence: ordinary Admin can use some read-only endpoints (Dashboard/Heatmap/Market Pulse), but Learning list/file and VIP News content are Super Admin-only; no Admin Calculator preview or Journal template preview endpoint exists; Trading Signals exposes health rather than a full read-only preview.
- Required: provide consistent read-only preview for Admin and Super Admin without member ID/PIN, while keeping entitlement grants, settings, uploads, approvals, and destructive actions Super Admin-only.

### A-043 — The public news page is a teaser only in copy, not in the current API contract
- Evidence: candidate public renderer displays `Summary` and all attached analysis fields (impact, USD impact, XAUUSD bias, bullish/bearish/neutral scenarios, volatility risk, analyst context). Backend sets `includeAnalysis: true` and does not filter the news `Access` field.
- Impact: public users can retrieve full premium research, not merely a teaser.
- Required: public response must contain only PUBLIC title/category/short teaser/source attribution; remove all analysis fields and full context. VIP full detail must require explicit VIP entitlement.

### A-044 — Candidate CI does not prove Journal positive-VIP CRUD or the complete release runtime
- Evidence: Journal contract tests statically inspect guards and execute only the non-VIP rejection path; no verified-VIP create/read/update/delete path is executed. The browser test intentionally expects Journal UI to remain disabled. CI does not run inside the live Apps Script/Drive/Telegram environment.
- Required: add candidate-native positive/negative Journal runtime harness tests, cross-member isolation, replay/idempotency, rollback, logout/browser tests, and obtain separate Apps Script deployment acceptance before release.



### A-045 — Latest Journal candidate regresses the safe public-news projection in the complete upload
- Evidence: the complete uploaded `Code(20261130-114232).gs` defines a teaser-only `MPS_PUBLIC_NEWS` projection: only Published + Access=PUBLIC, truncated title/summary, and no Analysis. The newer `candidates/Code.gs` at commit `66d745f` and the current PR #191 candidate instead set `includeAnalysis: true`, ignore the Access field, and return all published analysis fields.
- Impact: integrating Journal by copying the whole candidate file would reintroduce a public premium-research leak that the complete upload had already avoided.
- Required: when building the new Code.gs, use the complete upload as the source for public-news behavior and transplant only the Journal schema/provisioning/API delta. Add tests proving public payloads never contain Analysis and never include MEMBER/VIP access rows.

### A-046 — PR #191 has the uploaded source's function inventory but is not a body-identical superset
- Evidence: the complete upload has 288 top-level functions. PR #191 candidate has 294: it retains the uploaded function inventory except the unused `recordMpsActivity_()`, and adds seven Journal helpers/APIs. However, the `MPS_PUBLIC_NEWS` configuration and `apiGetPublicNews()` body differ materially and regress the safe teaser boundary.
- Impact: function-count or syntax checks alone are insufficient to prove that PR #191 preserves every important behavior from the complete upload.
- Required: compare critical function bodies and preserve the complete upload's safe behavior before creating the consolidated Code.gs. Do not replace the complete source wholesale with the current PR #191 candidate.

### A-047 — Admin instruction/runtime message is not present in the current source snapshot
- Evidence: the exact text `Admin belum diinisialisasi. Jalankan initializeMPSAdmin()` is absent from the reviewed complete Code.gs and candidate Index.html; only `initializeMPSAdmin_()` exists in the reviewed source.
- Impact: the reported error cannot be traced to the current candidate files and may originate from the deployed Apps Script version or a different UI response.
- Required: after the new source is prepared, search the full Code.gs and Index.html for all bootstrap diagnostics and make them consistent. Confirm the deployed version before attributing the message to the new candidate.

