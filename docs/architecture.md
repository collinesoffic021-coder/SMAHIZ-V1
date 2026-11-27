# Smahiz — System Architecture Reference
_v3.0.1 planning doc — compiled from project Q&A_

---

## 1. Role Hierarchy

```
Collm Corp Super Admin   (you — cross-tenant: billing, all schools)
        │
    Main Admin            (per-school top: roles, access codes, billing status)
        │
    Sec Admin              (teachers, staff, academics — no billing/role-tier control)
        │
    Teacher Admin           (assigned class(es): content, grades, updates, parent messaging)
        │
   ┌────┴────┐
 Staff      Students → Parents (linked, separate login)
(scoped,
non-teaching:
security, bursar,
librarian etc.)
```

**Posting rights for school-wide Updates:** any admin tier + Teachers.
**Student permissions:** view grades/updates/timetable, submit homework, message teachers/admins.
**Parent permissions:** view fees, view performance/behavior info an admin/teacher has authorized, chat with AI, message the class teacher.

---

## 2. Access Codes

| Prefix | Role | Issued by | Scope |
|---|---|---|---|
| `TARxxxxx` | Teacher | Main Admin | Role only — class assigned after signup |
| `STUxxxxx` | Student | Main Admin | Role only — class assigned after signup |
| `SECxxxxx` | Secretary/Sec Admin | Main Admin | Role only |
| `PARxxxxx` | Parent | Main Admin (linked to a student record) | Read-scoped to that one student |

- Codes act as the login credential (paired with Firebase Auth).
- Reusable per person, not single-use batch — Main Admin can disable.
- Handed out via SMS, email, or in person by the admin.
- No class/subject auto-scoping in the code itself — admin assigns after registration.

---

## 3. Auth

- **Firebase Auth** underneath, custom access codes tied to school (tenant) as the sign-up/sign-in credential.
- Firestore security rules enforce role-scoped read/write (already overhauled recently for role gaps).
- Multi-tenant: each school is its own scoped tenant in Firestore.

---

## 4. AI Layer (Collm Ai)

**Principle:** full contextual awareness, but only ever surfaces what the requester is authorized to see.

- **Never** calls the AI API directly from the browser (would expose the key).
- **Never** gives the AI raw DB access — client assembles a **pre-scoped summary object** server-side/per-request, matching the caller's role, and only that object is sent to the AI.

**Parent's pre-scoped summary object — full picture, includes:**
- Updates/announcements (school-wide + class-relevant)
- Fees info (amounts, due dates, payment status)
- Grades / academic performance (historical + current, for statistical trend answers)
- Behavior notes
- Student's assigned class + teacher contact

**Tone:** friendly, proactive — can nudge parents about relevant Updates unprompted (e.g. "hey, did you see Senior 2 won interclass competitions? 😆").

### Backend: Cloudflare Workers (no card required)
- Free tier: 100K requests/day, 10ms CPU time/invocation, KV storage included, no credit card, commercial use allowed.
- Worker holds the Anthropic API key as a secret (`wrangler secret put`), never shipped to client.
- Flow: **Client → fetch(Worker URL) → Worker assembles/receives pre-scoped summary → calls Claude API → returns response → client renders in chat.**
- You'll need to get your own Anthropic API key from console.anthropic.com (separate from the Claude app) and set it as a Worker secret.
- Since Worker code is new to you: next step is a minimal `wrangler` walkthrough from Termux (install, login, `wrangler deploy`) before wiring the real endpoint.

---

## 5. Offline Strategy

- Service workers cache the app shell (HTML/CSS/JS, static assets) for offline use.
- AI chat **requires connectivity** — no offline queueing for v1.
- Rest of the app (viewing cached Updates, grades, etc. already fetched) should work offline where data was previously synced.

---

## 6. Build Order (agreed)

1. ~~Public-facing pages~~ → **in progress**: Classes, Updates, About (following existing `pads` card / GSAP+ScrollTrigger/IntersectionObserver reveal pattern from `home.html` + `script.js`)
2. Auth + access-code flow (signup/login screens, code validation)
3. Admin dashboards (`main-adm`, `sec-adm`, `Teacher-admn`)
4. Parent-specific views (fees, performance, messaging)
5. Cloudflare Worker + AI chat integration

---

_Keep this file in your project root (e.g. `docs/architecture.md`) as the source of truth as we build._
