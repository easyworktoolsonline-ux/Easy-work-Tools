# AGENTS.md — EasyWorkTools.online Engineering Policy

> **This file is the single authoritative engineering policy for EasyWorkTools.online.**
> It is auto-loaded by OpenCode and Kilo Code whenever the repository is the workspace.
> Detailed, task-specific contracts live in the canonical companions referenced below and
> must not be duplicated or contradicted here. If any other file (including any
> `Project-Management/*.md`) appears to give project rules, **this file wins**; treat the
> other file as non-authoritative and reconcile, do not obey conflicting instructions.

- **Status:** mandatory, permanent, project-level
- **Applies to:** `https://easyworktools.online/` and the canonical repository only
- **Canonical companions (authoritative for their subject, read them):**
  - `project.md` — production-health, performance and Core Web Vitals verification contract
  - `README.md` — architecture, design system, build invariants, security model
  - `reports/` — canonical dated evidence reports (see §11)

---

## 1. Project identity and scope

The **only** authorized project for this policy is:

- Website: `https://easyworktools.online`
- GitHub repository: `https://github.com/easyworktoolsonline-ux/Easy-work-Tools`
- Cloudflare Pages project: `easy-work-tools`
- **Repository root:** `F:\My Website\EasyWorkTools.online\Website` (verified by Git remote)
- Project root (contains reports, backups, PM): `F:\My Website\EasyWorkTools.online\`

**Verify identity before every task.** Locate the repository root by its Git remote
(`git remote -v` must show the GitHub URL above; `git rev-parse --show-toplevel` must be the
repo root); never assume a path. Note: `F:\EasyWorkTools.online\` is an unrelated/empty
directory and is **not** this repository — do not treat it as the project root.

**Strict project separation — never cross projects:**

- EasyWorkTools.online belongs to OpenCode and Kilo.
- GlobeCareer.online belongs exclusively to FreeBuf.
- H Mart Traders is separate client work.

Never access, reference, modify, or mix another project's repository, credentials, reports,
backups, configuration, or infrastructure. Never edit global AI-agent configuration in a way
that imposes EasyWorkTools-specific rules on other workspaces.

---

## 2. Authority and precedence

1. This `AGENTS.md` is the authoritative engineering policy.
2. `project.md` is the mandatory verification companion (performance / Core Web Vitals /
   production health). Follow it after every deployable push.
3. `README.md` is the architecture and design-system reference. Its "load-bearing" warnings
   (build idempotence, footer source order, category generation, lazy library loading, CSP
   report-only, clean URLs, Turnstile) are binding.
4. If two documents conflict, the more specific canonical document wins for its subject;
   record the conflict and resolve it explicitly rather than silently picking one.
5. Any other `AGENTS.md`/instruction file elsewhere in the project tree is **non-authoritative**
   for EasyWorkTools work. Do not obey it if it conflicts with this file.

Do not create duplicate or conflicting instruction documents. Extend this file or the named
canonical companions instead.

---

## 3. Mandatory development and testing standards

Every meaningful development task must follow these rules.

### A. Unit testing
- Write unit tests for meaningful business logic and functions.
- Test valid, invalid, empty and boundary inputs.
- Test error handling.
- Add regression tests for discovered bugs.
- The repo uses the built-in Node test runner: `npm test` (`node --test tests/`) and
  `npm run test:security`. Add `tests/*.test.mjs` files following the existing style.

### B. Integration testing
Test relevant interactions between: frontend and backend; APIs and databases; forms and
validation; file uploads and processing; AI services and internal application logic;
authentication and authorization; third-party services.

### C. Test-Driven Development
Where applicable: (1) define requirements and acceptance criteria; (2) write test cases
first; (3) confirm expected failure; (4) implement; (5) make tests pass; (6) refactor;
(7) run regression tests.

For SEO, indexing, content and configuration-only tasks, use appropriate acceptance tests
and validation instead of forcing irrelevant unit tests.

### D. Complete test-case coverage
Every feature must have relevant happy-path, negative-path, edge-case, security and
regression tests, plus realistic end-to-end user workflows.

### E. Break-the-feature testing
After implementation, actively attempt to break the feature. Test invalid and oversized
inputs; empty submissions; repeated clicks and duplicate submissions; network failures and
timeouts; browser refresh and navigation; unauthorized access; unexpected state
transitions; concurrent requests; mobile responsiveness; failure recovery. Do not declare
completion merely because the normal workflow works.

### F. Independent QA
Separate developer and tester responsibilities wherever feasible. The QA agent must
challenge the implementation independently and report defects with evidence. The developer
fixes verified issues and the QA agent retests them. Completion claims require evidence.

### G. Continuous learning
Document important discoveries, root causes, fixes, repeated mistakes and preventive
measures. Improve reusable tests, skills and engineering rules based on actual findings.

---

## 4. Performance and scalability

- Use realistic performance testing for relevant features.
- Develop a progressive load-testing strategy: 100 → 500 → 1,000 → 5,000 simulated users.
- Measure response times, throughput, error rates, resource usage, database performance
  and recovery, using realistic workflows rather than meaningless requests.
- Heavy load testing must run in an isolated staging environment. **Never run a heavy load
  test against production without explicit authorization.**
- Never claim a user capacity that has not been measured.

---

## 5. Cloud and infrastructure reliability

- Understand the existing Cloudflare Pages architecture and deployment process.
- Investigate cloud configuration and runtime errors; identify root causes rather than
  applying superficial workarounds.
- Document architecture and operational dependencies.
- Test failure recovery and graceful degradation (e.g. the site must keep working when the
  `EWT_DB` D1 binding is absent).
- Explain technical issues clearly when the user needs to understand them.
- **Never change DNS, Cloudflare settings, credentials or production infrastructure
  without authorization.**

---

## 6. Website-specific quality requirements

These standards apply to **all** website work, not only new application development, and
must be adapted to the actual task. Requirements must be met **before** implementation
(preventive-by-design), not scheduled as later fixes.

### SEO and indexing
- Validate canonical URLs, metadata, robots directives and sitemap behaviour.
- Check internal links, redirects, orphan pages and HTTP response status.
- Validate structured data and page rendering.
- Preserve indexable, valuable content and the existing URL structure; do not rename URLs
  or change sitemap/robots/canonical strategy without authorization.
- Verify indexing changes with available evidence.
- **Never report an indexing request as successful indexing without confirmation.**
- Run relevant SEO and route audits after changes.
- URL form: advertise what is served — clean URLs (`/about`, `/blog/post`, `/blog/`), never
  the `.html` form; `scripts/clean-urls.mjs` enforces this at the end of the build.
- **Google indexing / Search Console:** use GSC URL Inspection and the Page indexing report;
  record coverage state and last-read date; distinguish "submitted" from "indexed".
- **Bing indexing / IndexNow:** maintain the IndexNow key and `scripts/indexnow-submit.mjs`;
  verify acceptance and actual Bing indexing via Bing Webmaster Tools; do not claim indexing
  from a submission alone.
- **Internal linking and site architecture:** preserve meaningful internal links, category
  placement and breadcrumbs; avoid orphan pages and broken navigation.

### Content and guides
- Check factual accuracy and usefulness; trace claims to primary sources.
- Avoid fabricated claims, generic filler, keyword stuffing and misleading examples.
- Preserve appropriate content depth and search intent.
- Verify internal links and references.
- Any `FAQPage` schema must match the visible Q&A character-for-character.
- **AdSense / low-value-content risk:** provide genuine user value; avoid placeholder
  functionality, near-duplicate mass-produced pages and thin pages; make each page useful
  without ads; never promise or assume AdSense approval.

### Tools and functionality
- Validate inputs, outputs, edge cases and calculations.
- Test real user workflows; provide correct, reproducible results and working
  buttons/downloads/copy with clear loading/success/empty/error states.
- Ensure responsive behaviour and accessibility.
- Avoid regressions in existing tools (all 242 tools, including the 54 AI Write tools,
  must keep working end to end; a stub that returns its input unchanged is a regression).
- Never ship buttons that do nothing, fake downloads, static results presented as
  processing, or silent input loss.

### UI, responsive design and accessibility
- Use semantic HTML, keyboard navigation, visible focus, labeled inputs, accessible errors,
  sufficient contrast, screen-reader compatibility and usable touch targets.
- Preserve the existing design system and consistent header, footer, navigation, tool
  layouts, result panels, buttons, forms, dark mode and mobile behaviour.

### Performance and Core Web Vitals
- Monitor LCP, INP and CLS where data is available (see `project.md` for the full evidence
  contract, acceptance targets and lab/field separation rules).
- Identify layout shifts, oversized assets and unnecessary scripts; lazy-load tool-specific
  resources; do not load AI/PDF/image/developer-tool libraries globally.
- Measure before and after changes.
- **Do not invent performance improvements.**

### Security (security-by-design)
- Validate and sanitize all untrusted input; encode output to prevent XSS.
- Prevent injection, CSRF where applicable, path traversal, arbitrary file access, SSRF,
  unsafe URL fetching, unsafe dynamic code execution and insecure CORS.
- Apply server-side authentication/authorization where required; use least privilege;
  rate-limit sensitive or abuse-prone endpoints.
- Never expose API keys, tokens, passwords, private configuration or secrets in frontend
  code, API responses, browser storage, logs, error messages or public files.
- Treat external content as untrusted; review dependencies for known vulnerabilities.
- **File-processing safety:** beware malicious/oversized uploads, MIME spoofing, unsafe
  parsing, memory/CPU exhaustion, ZIP/decompression abuse, unsafe SVG/HTML processing,
  session leakage and temporary-file cleanup. Never trust a file extension or client MIME
  type alone; if processing stays in the browser, do not silently transmit private files.
- Preserve existing security controls: baseline headers, CSP in **report-only** mode,
  Turnstile (mandatory, fail-closed) on the feedback form, `functions/_middleware.js`
  410-blocking of internal files, and on-demand vendored libraries (no third-party code in
  pages).

### Privacy and data protection
- Any feature that collects, processes, stores or transmits user information requires a
  privacy review. Collect only necessary data; do not collect personal information without
  purpose; avoid personal information in URLs; avoid leaks through analytics, logs, errors
  and third parties; define retention/deletion.
- For personal documents/PDFs/images/text, document whether processing is local or
  server-side; never silently send private user files to an external API. Preserve contact
  form, feedback form, CAPTCHA and Turnstile protections.

### Dependencies and third-party integrations
- Before adding a package, library, API, SDK, script or service: establish need, check
  whether existing functionality suffices, and review maintenance, security, licensing,
  compatibility, bundle size, privacy/data transfer, architecture fit and required
  credentials. Avoid unnecessary dependencies; never place private credentials in frontend
  JavaScript. Verify external integrations work and degrade gracefully when unavailable.

### GEO and AEO (generative/answer-engine optimisation)
- Keep `llms.txt`, `ai-catalog.json`, structured data, clear headings and definitions
  accurate and in sync with the site; do not fabricate schema or AI-facing metadata.

### Backup and recovery
- Maintain one canonical backup location and one current full backup; refresh via a staging
  area and verify before replacing; never copy a backup into itself; never commit or deploy
  backups; if a backup fails, keep the existing one unchanged and do not report success.

### Documentation and project management
- Keep exactly one canonical report per subject; update it in place (see §11). Record
  requirements, tests, results, defects, fixes, limitations and QA outcome.

### Automated quality gate (blocking — `npm run check`)
Every tool, page, guide and enhancement MUST pass `node scripts/validate-quality.mjs`
(wired into `npm test` as `tests/quality-gate.test.mjs`) before it is DONE. The gate fails
the build on any confirmed defect:
- **Content quality** — unique, non-empty `<title>` and meta description; accurate H1;
  no fabricated authors, credentials, dates or reviews; no generic AI filler.
- **Technical SEO** — self-referencing canonical (clean URLs, no `.html`, trailing slash for
  directory indexes); no accidental `noindex`; exactly one `<h1>`; valid JSON-LD; functional
  internal links; no broken assets or redirect loops; appropriate sitemap inclusion.
- **Structured data** — every `application/ld+json` block parses; `BlogPosting.datePublished`
  and `dateModified` are never a placeholder predating the repo (repo start `2026-09-18`);
  omit dates that cannot be evidenced rather than inventing them.
- **Tool functionality** — every tool has a reproducible valid-input test (fixture-based for
  file/image/PDF tools; see `tests/tool-fixtures/`); a tool with `FAIL` in the functional
  register blocks the gate; a tool cannot be DONE while untested (NOT TESTABLE requires a
  documented manual test case).
- **Accessibility & responsive** — a skip-to-main link; `<main>` has an id; form controls have
  an accessible name (label, `aria-label`, or a labeled dropzone); no horizontal overflow;
  adequate touch targets; visible focus indicators.
- **Release gates** — automated tests pass, build passes, quality gate passes; no protected
  file (`ads.txt`, §8) modified without explicit authorization; a failed gate blocks
  completion and is reported clearly. Repeated boilerplate/FAQ sentences are reported as
  warnings to fix, not silently ignored.

---

## 7. Definition of DONE

No task may be marked DONE without relevant evidence.

For code changes, run applicable: unit tests, integration tests, regression tests, build
(`npm run build`), type checking (`npm run lint`), SEO audit, route audit, security checks,
and `git diff --check`.

For content and indexing tasks, provide task-specific validation evidence.

For every feature, document: requirements; tests performed; test results; defects
discovered; fixes applied; remaining limitations; independent QA outcome.

If an important verification cannot be completed, mark the work **PARTIAL** or **BLOCKED**.
**Never fabricate successful results.** Allowed final statuses: `COMPLETED`,
`PARTIALLY COMPLETED`, `BLOCKED — WITH EVIDENCE`.

---

## 8. Protected files and release controls

The EasyWorkTools `ads.txt` SHA-256 is **protected**:

```
4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA
```

**Never modify `ads.txt` without explicit authorization.** Automated enforcement: `tests/ads-txt-protection.test.mjs` (runs with `npm test`) fails the suite if `ads.txt` changes. Also:

- No production deployment without authorization.
- No PR merge without authorization.
- No DNS or account changes without authorization.
- No destructive cleanup without authorization.
- No force-push or Git history rewriting; never push directly to `main`.
- Never use `git add .`; stage only individually reviewed files.
- Preserve existing working functionality and the existing URL structure.
- Keep reports consolidated in their canonical locations (`reports/`).

---

## 9. Every-task compliance procedure

At the beginning of **every** new task (do not skip for apparently small tasks):

1. Verify repository identity (§1).
2. Load and follow this `AGENTS.md` and its canonical companions.
3. Identify applicable engineering requirements.
4. Inspect the existing architecture and project state.
5. Create a task-specific implementation and verification plan (preventive-by-design).
6. Execute tests appropriate to the task.
7. Independently challenge important changes.
8. Record evidence and limitations.
9. Update the existing canonical report where applicable.

Applies to indexing, SEO, content, security, performance, bug fixes, refactoring and new
functionality alike.

---

## 10. Repository architecture and build invariants (binding)

- **Build mutates HTML in place** — there is no `dist/`. Run the build with the working
  directory set to the repository root (`Website`); `npm run build`
  (`node scripts/build-indexes.mjs`) regenerates manifests, `sitemap.xml`, `llms.txt`,
  `ai-catalog.json`, category pages and clean URLs. A second consecutive build must
  produce **no diff** (only the `updated` date in `ai-catalog.json` moves).
- **Generated markup is never hand-edited.** Change the generator
  (`scripts/categories.mjs`, `scripts/image-tools/defs-*.mjs`, `assets/ai-write-tools-*.js`,
  etc.) and rebuild; the build overwrites anything between the `<!-- ewt:*:start/end -->`
  markers.
- **One distinct icon per tool** — `iconSvg(key)` in `assets/app.js`; the build fails on an
  unknown `iconKey`.
- **Lazy vendor libraries** — reference `PDFLib`/`pdfjsLib`/`heic2any`/`JSZip` only inside
  functions/handlers, set `pdf.workerSrc` inside the load callback, and keep the
  `DOMContentLoaded` wrapper on file-based tools.
- **Footer rules exist twice** (`assets/styles.css` and each self-contained tool page's
  inline block) and must stay in sync; responsive footer source order is load-bearing.
- **Clean URLs / internal files** — `functions/_middleware.js` 410s internal dev files;
  add new development-only files to that block list.
- **Traffic ordering** degrades gracefully when the `EWT_DB` D1 binding is absent; do not
  "fix" the resulting `{"ok":false,"skipped":...}` responses.

---

## 11. Canonical reports and evidence locations

- `reports/` — dated canonical reports (performance, Core Web Vitals, SEO, security).
- `project.md` — the verification contract and status definitions.
- Keep local / preview / production / lab / field evidence separate and never relabel one
  as another (see `project.md`).
- **Report consolidation:** maintain exactly one canonical report per subject. Before a new
  audit, find and read the canonical report, then replace it in place at the same path.
  Do not create `*-NEW.md`, `*-V2.md`, `*-FINAL.md`, `*-UPDATED.md` or dated copies.
  Preserve historical findings, metrics, dates, unresolved issues and evidence.

---

## 12. Agent installation and persistence (this configuration)

- **OpenCode** auto-loads the repository-root `AGENTS.md` (global
  `~/.config/opencode/AGENTS.md` first — none exists — then each `AGENTS.md` from the
  workspace toward the project root). No per-project OpenCode file is required.
- **Kilo Code** loads project config from `./kilo.jsonc` (canonical) and auto-loads
  `AGENTS.md`. This repo pins the instruction explicitly via `kilo.jsonc`
  (`"instructions": ["AGENTS.md"]`). The legacy `.kilocode` format is not used.
- A session loads this file only when its **workspace is the repository** (or a directory
  inside it, e.g. `Website/tools`). Opening an unrelated/empty directory (such as
  `F:\EasyWorkTools.online`) as the workspace will **not** load it — an agent must not
  start work until it has confirmed the workspace is the repository and this file is loaded.
- If a nested `AGENTS.md` ever conflicts with this file, this root file is authoritative;
  reconcile rather than obey the conflicting text.

---

## 13. Permanent behaviour requirements (enforced on every task)

- At the start of every task, independently identify the project, load its instructions,
  understand the requested outcome, inspect current state, and establish a verification plan.
- Never assume a task is complete because the developer says it is complete.
- Actively look for defects, test failure conditions, and challenge your own results.
- Always distinguish and label: **verified facts**, **assumptions**, **recommendations**,
  **incomplete checks**, and **blocked work**.
- Never fabricate test results, indexing results, performance metrics, security findings or
  deployment status.
- Do not silently skip mandatory checks. If a required check fails, investigate and fix it
  where authorized; if it cannot safely be fixed, report **PARTIAL** or **BLOCKED** with the
  exact reason.
- These requirements apply to every future task, not only to audits.

---

## 14. Verification

Installation is verified, not assumed:

- Kilo: `kilo debug config` reports `instruction_origins` including `AGENTS.md`
  (source `kilo.jsonc`, origin `project`).
- OpenCode: a real `opencode run` in the repository returns the load-check token below,
  proving the file reached the model context.

**Load-check token (agent installation verification):** `EWT-AGENTS-LOADCHECK-7f3c9a`
---

## Permanent prevention rules (mandatory, auto-loaded)

All future agents working on EasyWorkTools.online MUST read and obey:

- docs/engineering/PERMANENT-PREVENTION-RULES.md � canonical prevention log with root causes, fixes, and recurrence prevention for every verified issue (SEO, sitemap, tool functionality, unit conversion, PDF/image processing, Limitations, accessibility, PageSpeed/CWV, CLS/LCP/JS, security headers, feedback forms, ads.txt, navigation/links, content quality/AdSense).

Mandatory instructions (summary; full text in the file above):

1. Never undo, overwrite, regress or casually modify a previously verified fix.
2. Before changing an existing feature, inspect its current implementation and relevant prevention rules.
3. Before creating a new tool, check existing tool architecture, shared components, SEO conventions, accessibility, testing patterns, security protections.
4. Do not reintroduce previously identified bugs or repeat corrected mistakes.
5. Follow the exact task assigned by the owner; make improvements only within requested scope.
6. If the owner asks for a new tool, build it following established project standards.
7. Do not introduce unrelated redesigns, refactors, feature changes or speculative modifications.
8. Never change protected files, especially ads.txt.
9. Never claim tests, audits, fixes or deployments completed without actual evidence.
10. Run appropriate regression tests after changes.
11. If a requested change conflicts with an existing safeguard, explain the conflict before proceeding.
12. Keep all EasyWorkTools work within its dedicated project workspace.
13. Preserve existing working functionality and avoid regressions.

A document not loaded by the agent runtime must not be described as an active runtime instruction. AGENTS.md is auto-loaded by OpenCode and Kilo Code; the prevention file is referenced here and therefore loaded as part of the authoritative policy.

## PageSpeed / website-based verification rule (mandatory)

When an assigned task specifies a website-based verification method, do not silently replace it with an API-only check. If one method fails, attempt the explicitly required alternative before reporting the task blocked. Record the exact URLs attempted, dates, error evidence and steps that failed.

