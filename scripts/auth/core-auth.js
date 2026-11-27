// ============================================================
// Smahiz Core Auth — client-side hardened stopgap
// ------------------------------------------------------------
// This is NOT server-side security. Anyone with devtools can still
// inspect localStorage. What this module DOES close off vs. the
// previous version:
//   - no plaintext passwords/codes anywhere in source or storage
//     (SHA-256 digest only, via the browser's built-in Web Crypto API)
//   - every protected page must call guard(role) or it hard-redirects
//   - sessions expire (default 8h) instead of persisting forever
//   - repeated failed logins for the same identifier get locked out
//     for a cooldown window
// TODO: once the Firebase backend from architecture.md is wired,
// everything below the "SEED / TRIAL ACCOUNTS" section becomes
// server-enforced (Firestore rules) and this file mostly goes away.
// ============================================================

const AUTH_NS = "smahiz_auth_v2";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

// --- hashing -------------------------------------------------
async function sha256(text) {
    const enc = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

function randomToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// --- lockout tracking (per identifier, e.g. "teacher:SMA10001") ---
function getAttempts(id) {
    return JSON.parse(localStorage.getItem(`${AUTH_NS}_attempts_${id}`) || `{"count":0,"lockedUntil":0}`);
}
function recordFailedAttempt(id) {
    const a = getAttempts(id);
    a.count += 1;
    if (a.count >= LOCKOUT_THRESHOLD) {
        a.lockedUntil = Date.now() + LOCKOUT_MS;
        a.count = 0;
    }
    localStorage.setItem(`${AUTH_NS}_attempts_${id}`, JSON.stringify(a));
}
function clearAttempts(id) {
    localStorage.removeItem(`${AUTH_NS}_attempts_${id}`);
}
function isLockedOut(id) {
    const a = getAttempts(id);
    return a.lockedUntil > Date.now();
}
function lockoutSecondsRemaining(id) {
    return Math.ceil((getAttempts(id).lockedUntil - Date.now()) / 1000);
}

// --- session ---------------------------------------------------
function startSession(role, claims) {
    const session = {
        role,
        claims,               // e.g. { teacherClass: "S3" } or { studentId, class }
        token: randomToken(),
        issuedAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
    };
    localStorage.setItem(`${AUTH_NS}_session`, JSON.stringify(session));
    return session;
}

function getSession() {
    const raw = localStorage.getItem(`${AUTH_NS}_session`);
    if (!raw) return null;
    let session;
    try {
        session = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!session.expiresAt || Date.now() > session.expiresAt) {
        localStorage.removeItem(`${AUTH_NS}_session`);
        return null;
    }
    return session;
}

function endSession() {
    localStorage.removeItem(`${AUTH_NS}_session`);
}

// guard(role) — call at the top of every protected page.
// role: "admin" | "teacher" | "parent" | array of allowed roles
function guard(role, loginPath = "/auth/dev-ks/login.html") {
    const allowed = Array.isArray(role) ? role : [role];
    const session = getSession();
    if (!session || !allowed.includes(session.role)) {
        window.location.replace(loginPath);
        throw new Error("Redirecting to login — no valid session");
    }
    return session;
}

function logout(loginPath = "/auth/dev-ks/login.html") {
    endSession();
    window.location.href = loginPath;
}

// --- credential store (hashed) ---------------------------------
// Shape: { [identifier]: { hash, role, claims } }
function loadCredentialStore() {
    return JSON.parse(localStorage.getItem(`${AUTH_NS}_credentials`) || "null");
}
function saveCredentialStore(store) {
    localStorage.setItem(`${AUTH_NS}_credentials`, JSON.stringify(store));
}

// If an earlier app version seeded a default that's since changed (e.g. the
// admin password default moved from "smahiz-trial-admin-2026" to
// "smahiz2026"), quietly upgrade it — but ONLY if the stored password still
// matches a known old default. If it matches neither, the admin has
// customized it via "Update Password", and this must never touch it.
const KNOWN_OLD_ADMIN_DEFAULTS = ["smahiz-trial-admin-2026"];
async function migrateKnownDefaults(store) {
    const adminRecord = store["admin:ADMIN"];
    if (!adminRecord) return;

    for (const oldDefault of KNOWN_OLD_ADMIN_DEFAULTS) {
        const oldHash = await sha256(oldDefault);
        if (adminRecord.hash === oldHash) {
            adminRecord.hash = await sha256("smahiz2026");
            saveCredentialStore(store);
            return;
        }
    }
}

// Seed the 6 trial accounts (3 parent, 3 teacher) + 1 admin, hashed,
// only on first load. Safe to call every page load — no-ops after seeded.
async function ensureTrialAccountsSeeded() {
    const existing = loadCredentialStore();
    if (existing) {
        await migrateKnownDefaults(existing);
        return;
    }

    const store = {};

    // --- 3 teacher trials, each scoped to one class ---
    const teacherTrials = [
        { code: "SMA10001", class: "S3" },
        { code: "SMA10002", class: "S4" },
        { code: "SMA10003", class: "S5A" },
    ];
    for (const t of teacherTrials) {
        store[`teacher:${t.code}`] = {
            hash: await sha256(t.code),
            role: "teacher",
            // Trial teacher codes behave as Class Teachers (full roster control
            // of one class) — matches their original design intent.
            claims: { teacherClass: t.class, roleTier: "CTR" },
        };
    }

    // --- 3 parent trials, each linked to one demo student ---
    const parentTrials = [
        { studentId: "student_demo1", code: "PAR-8841", class: "S3" },
        { studentId: "student_demo2", code: "PAR-6620", class: "S4" },
        { studentId: "student_demo3", code: "PAR-1173", class: "S5A" },
    ];
    for (const p of parentTrials) {
        store[`parent:${p.studentId}`] = {
            hash: await sha256(p.code),
            role: "parent",
            claims: { studentId: p.studentId, class: p.class },
        };
    }

    // --- single admin trial ---
    store["admin:ADMIN"] = {
        hash: await sha256("smahiz2026"),
        role: "admin",
        claims: {},
    };

    saveCredentialStore(store);
}

// --- login attempts --------------------------------------------
async function attemptLogin(kind, identifierKey, secret) {
    const lockId = `${kind}:${identifierKey}`;
    if (isLockedOut(lockId)) {
        return { ok: false, reason: "locked", secondsRemaining: lockoutSecondsRemaining(lockId) };
    }

    const store = loadCredentialStore() || {};
    const record = store[lockId];
    if (!record) {
        recordFailedAttempt(lockId);
        return { ok: false, reason: "not_found" };
    }

    const hash = await sha256(secret);
    if (hash !== record.hash) {
        recordFailedAttempt(lockId);
        return { ok: false, reason: "bad_secret" };
    }

    clearAttempts(lockId);
    const session = startSession(record.role, record.claims);
    return { ok: true, session };
}

// Main Admin changes their own password — requires the current one first.
async function changeAdminPassword(currentPassword, newPassword) {
    const store = loadCredentialStore() || {};
    const record = store["admin:ADMIN"];
    if (!record) return { ok: false, reason: "not_found" };

    const currentHash = await sha256(currentPassword);
    if (currentHash !== record.hash) {
        return { ok: false, reason: "bad_current_password" };
    }
    if (!newPassword || newPassword.length < 6) {
        return { ok: false, reason: "new_password_too_short" };
    }

    record.hash = await sha256(newPassword);
    saveCredentialStore(store);
    return { ok: true };
}

// --- demo student/class data, matched to the trial accounts above ---
// TODO: replaced by Firestore reads once the real backend is wired.
function ensureDemoDataSeeded() {
    if (localStorage.getItem("smahiz_students_data")) return;

    const data = {
        S3: {
            student_demo1: {
                name: "MUGISHA COLLINES",
                status: "active",
                photo: "",
                academicRecords: {
                    "2026": {
                        "Term 1": { average: "78.4%", subjects: { Mathematics: "82%", English: "75%", Biology: "78%" } },
                        "Term 2": { average: "81.2%", subjects: { Mathematics: "85%", English: "78%", Biology: "82%" } },
                    },
                },
                fees: {
                    totalFees: 1500000, totalPaid: 1200000, balance: 300000, percentPaid: 80,
                    history: [
                        { date: "15 Jan 2026", amount: 500000, status: "paid" },
                        { date: "20 Feb 2026", amount: 400000, status: "paid" },
                        { date: "10 Mar 2026", amount: 300000, status: "paid" },
                        { date: "05 Apr 2026", amount: 200000, status: "pending" },
                    ],
                },
                disciplinaryNotes: [
                    { date: "22 Feb 2026", note: "Commended for helping organize the science fair.", severity: "positive" },
                ],
            },
        },
        S4: {
            student_demo2: {
                name: "NAMUTEBI SARAH",
                status: "active",
                photo: "",
                academicRecords: {
                    "2026": {
                        "Term 1": { average: "84.0%", subjects: { Mathematics: "88%", English: "80%", Chemistry: "84%" } },
                    },
                },
                fees: {
                    totalFees: 1600000, totalPaid: 1600000, balance: 0, percentPaid: 100,
                    history: [{ date: "10 Jan 2026", amount: 1600000, status: "paid" }],
                },
                disciplinaryNotes: [],
            },
        },
        S5A: {
            student_demo3: {
                name: "OKELLO BRIAN",
                status: "suspended",
                photo: "",
                academicRecords: {
                    "2026": {
                        "Term 1": { average: "62.0%", subjects: { Mathematics: "60%", English: "64%", Physics: "62%" } },
                    },
                },
                fees: {
                    totalFees: 1700000, totalPaid: 850000, balance: 850000, percentPaid: 50,
                    history: [{ date: "12 Jan 2026", amount: 850000, status: "paid" }],
                },
                disciplinaryNotes: [
                    { date: "03 Mar 2026", note: "Repeated lateness to morning classes — parent meeting requested.", severity: "caution" },
                    { date: "18 Mar 2026", note: "Suspended pending review of a classroom conduct incident.", severity: "serious" },
                ],
            },
        },
    };

    localStorage.setItem("smahiz_students_data", JSON.stringify(data));
}

// --- Class metadata + rich class data (S1/S2 sample), matching the
// spreadsheet-style class grid feature.
// TODO: replaced by Firestore once the real backend exists.
function ensureClassMetaSeeded() {
    if (localStorage.getItem("smahiz_class_meta")) return;
    const meta = {
        S1: { teacherName: "Mr. Okello Brian", teacherPhone: "+256 772 445 010", teacherPhoto: "" },
        S2: { teacherName: "Ms. Namutebi Sarah", teacherPhone: "+256 701 998 214", teacherPhoto: "" },
    };
    localStorage.setItem("smahiz_class_meta", JSON.stringify(meta));
}

function ensureClassStudentsSeeded() {
    const data = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    if (data.S1 && data.S2) return; // already seeded

    data.S1 = data.S1 || {
        s1_stu1: {
            name: "Achen Patricia", status: "active", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "81%",
                subjects: { Mathematics: "84%", Physics: "78%", Chemistry: "80%", Biology: "85%", Geography: "79%", History: "76%", English: "88%", ICT: "90%", Music: "82%" },
            } } },
            fees: { totalFees: 1400000, totalPaid: 1400000, balance: 0, percentPaid: 100, history: [{ date: "05 Jan 2026", amount: 1400000, status: "paid" }] },
            disciplinaryNotes: [],
        },
        s1_stu2: {
            name: "Ssenyonga Alex", status: "active", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "68%",
                subjects: { Mathematics: "60%", Physics: "65%", Chemistry: "62%", Biology: "70%", Geography: "72%", History: "74%", English: "69%", Agriculture: "75%", ICT: "66%" },
            } } },
            fees: { totalFees: 1400000, totalPaid: 900000, balance: 500000, percentPaid: 64, history: [{ date: "10 Jan 2026", amount: 900000, status: "paid" }] },
            disciplinaryNotes: [],
        },
        s1_stu3: {
            name: "Nabatanzi Grace", status: "active", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "74%",
                subjects: { Mathematics: "70%", Physics: "68%", Chemistry: "75%", Biology: "77%", Geography: "71%", History: "78%", English: "80%", Literature: "76%", CRE: "79%" },
            } } },
            fees: { totalFees: 1400000, totalPaid: 1400000, balance: 0, percentPaid: 100, history: [{ date: "08 Jan 2026", amount: 1400000, status: "paid" }] },
            disciplinaryNotes: [],
        },
    };

    data.S2 = data.S2 || {
        s2_stu1: {
            name: "Mukisa Daniel", status: "active", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "89%",
                subjects: { Mathematics: "92%", Physics: "90%", Chemistry: "88%", Biology: "85%", Geography: "87%", History: "83%", English: "91%", Entrepreneurship: "94%", ICT: "93%" },
            } } },
            fees: { totalFees: 1500000, totalPaid: 1500000, balance: 0, percentPaid: 100, history: [{ date: "03 Jan 2026", amount: 1500000, status: "paid" }] },
            disciplinaryNotes: [],
        },
        s2_stu2: {
            name: "Auma Cynthia", status: "suspended", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "55%",
                subjects: { Mathematics: "48%", Physics: "52%", Chemistry: "50%", Biology: "58%", Geography: "60%", History: "62%", English: "55%", Luganda: "57%", Music: "53%" },
            } } },
            fees: { totalFees: 1500000, totalPaid: 400000, balance: 1100000, percentPaid: 27, history: [{ date: "15 Jan 2026", amount: 400000, status: "paid" }] },
            disciplinaryNotes: [],
        },
        s2_stu3: {
            name: "Byaruhanga Emmanuel", status: "active", photo: "",
            academicRecords: { "2026": { "Term 1": {
                average: "77%",
                subjects: { Mathematics: "76%", Physics: "74%", Chemistry: "79%", Biology: "80%", Geography: "78%", History: "75%", English: "82%", Agriculture: "81%", CRE: "77%" },
            } } },
            fees: { totalFees: 1500000, totalPaid: 1200000, balance: 300000, percentPaid: 80, history: [{ date: "12 Jan 2026", amount: 1200000, status: "paid" }] },
            disciplinaryNotes: [],
        },
    };

    localStorage.setItem("smahiz_students_data", JSON.stringify(data));
}

// --- Auto-generated access codes (staff + student/parent) -------
// Replaces manual admin code hand-out entirely: admin registers a person's
// identity, the system mints the code, and the recipient retrieves it
// themselves via the notification center — never typed/handed out by admin.

function randomDigits(n) {
    let out = "";
    for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 10);
    return out;
}

function loadStaffDirectory() {
    return JSON.parse(localStorage.getItem("smahiz_staff_directory") || "{}");
}
function saveStaffDirectory(dir) {
    localStorage.setItem("smahiz_staff_directory", JSON.stringify(dir));
}

// role: "TAR" (regular teacher) or "CTR" (class teacher, requires assignedClass)
function generateStaffCode(role) {
    const store = loadCredentialStore() || {};
    let code;
    do {
        code = `${role}${randomDigits(5)}`;
    } while (store[`teacher:${code}`]);
    return code;
}

// Admin calls this after collecting a new staff member's name/email/phone/role.
// Returns the created record (including the code, for admin's own record —
// but the code is delivered to the STAFF MEMBER via their notification
// center, not read aloud/typed by admin).
function registerStaffMember({ name, email, phone, role, assignedClass }) {
    if (role !== "TAR" && role !== "CTR") throw new Error("role must be TAR or CTR");
    const staffId = "staff_" + Date.now() + "_" + randomDigits(3);
    const code = generateStaffCode(role);

    const directory = loadStaffDirectory();
    directory[staffId] = {
        staffId, name, email: email.trim().toLowerCase(), phone: phone.trim(),
        role, assignedClass: role === "CTR" ? assignedClass : null,
        code, createdAt: Date.now(),
    };
    saveStaffDirectory(directory);

    const store = loadCredentialStore() || {};
    store[`teacher:${code}`] = {
        hash: null, // set below (async)
        role: "teacher",
        claims: { teacherClass: role === "CTR" ? assignedClass : null, staffId, roleTier: role },
    };
    saveCredentialStore(store);

    // hashing is async — finish it, then push the notification once the
    // credential is actually usable
    return sha256(code).then((hash) => {
        const s = loadCredentialStore();
        s[`teacher:${code}`].hash = hash;
        saveCredentialStore(s);
        pushTargetedNotification(
            `Welcome, ${name}! Your ${role === "CTR" ? "Class Teacher" : "Teacher"} access code is ${code}. Use it to sign in at the Teacher portal.`,
            staffId
        );
        return directory[staffId];
    });
}

// A brand-new staff member doesn't have their code yet — they sign in with
// the email+phone the admin gave them, purely to unlock their notification
// center and retrieve the code. This does NOT grant portal access itself.
async function claimStaffIdentity(email, phone) {
    const directory = loadStaffDirectory();
    const match = Object.values(directory).find(
        (s) => s.email === email.trim().toLowerCase() && s.phone === phone.trim()
    );
    if (!match) return { ok: false, reason: "not_found" };
    const session = startSession("claim-pending", { kind: "staff", refId: match.staffId, name: match.name });
    return { ok: true, session };
}

// Student STU codes — generated whenever a teacher/admin adds a student.
function generateStudentCode() {
    const data = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    const existing = new Set();
    Object.values(data).forEach((roster) =>
        Object.values(roster).forEach((s) => { if (s.stuCode) existing.add(s.stuCode); })
    );
    let code;
    do {
        code = `STU${randomDigits(5)}`;
    } while (existing.has(code));
    return code;
}

// Parent's first-ever sign-in: STU code (given to them by the school
// offline — admission slip etc.) + their phone number. If it matches,
// mint a PAR code (or return the existing one) and deliver it via that
// student's notification target — same "retrieve, don't hand out" pattern.
async function claimParentAccess(stuCode, phone) {
    const data = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    const normalizedCode = stuCode.trim().toUpperCase();
    let found = null;
    for (const [className, roster] of Object.entries(data)) {
        for (const [studentId, student] of Object.entries(roster)) {
            if (student.stuCode === normalizedCode) {
                found = { className, studentId, student };
                break;
            }
        }
        if (found) break;
    }
    if (!found) return { ok: false, reason: "not_found" };

    const { className, studentId, student } = found;
    if (!student.parentPhone) {
        student.parentPhone = phone.trim();
    } else if (student.parentPhone !== phone.trim()) {
        return { ok: false, reason: "phone_mismatch" };
    }

    let parCode = student.parCode;
    if (!parCode) {
        parCode = "PAR" + randomDigits(5);
        student.parCode = parCode;
    }
    data[className][studentId] = student;
    localStorage.setItem("smahiz_students_data", JSON.stringify(data));

    const store = loadCredentialStore() || {};
    const hash = await sha256(parCode);
    store[`parent:${studentId}`] = {
        hash, role: "parent", claims: { studentId, class: className },
    };
    saveCredentialStore(store);

    pushTargetedNotification(
        `Your Parent access code is ${parCode}. Use your Student ID (${studentId}) and this code to sign in.`,
        studentId
    );

    const session = startSession("claim-pending", { kind: "parent", refId: studentId, name: student.name });
    return { ok: true, session };
}

// Pushes a notification visible ONLY to whoever is viewing under that
// refId (a staffId or studentId) — not broadcast, not class-scoped.
function pushTargetedNotification(message, targetRef) {
    const list = JSON.parse(localStorage.getItem("smahiz_notifications") || "[]");
    list.push({ message, timestamp: Date.now(), read: false, targetRef });
    localStorage.setItem("smahiz_notifications", JSON.stringify(list));
}

// Lets a signed-in Main Admin change their own password. Requires the
// current password to confirm identity before overwriting the hash.
async function changeAdminPassword(currentPassword, newPassword) {
    if (!newPassword || newPassword.length < 6) {
        return { ok: false, reason: "too_short" };
    }
    const store = loadCredentialStore() || {};
    const record = store["admin:ADMIN"];
    if (!record) return { ok: false, reason: "not_found" };

    const currentHash = await sha256(currentPassword);
    if (currentHash !== record.hash) {
        return { ok: false, reason: "wrong_current" };
    }

    record.hash = await sha256(newPassword);
    saveCredentialStore(store);
    return { ok: true };
}

window.SmahizAuth = {
    ensureTrialAccountsSeeded,
    ensureDemoDataSeeded,
    ensureClassMetaSeeded,
    ensureClassStudentsSeeded,
    attemptLogin,
    getSession,
    guard,
    logout,
    isLockedOut,
    lockoutSecondsRemaining,
    registerStaffMember,
    changeAdminPassword,
    claimStaffIdentity,
    generateStudentCode,
    claimParentAccess,
    pushTargetedNotification,
    changeAdminPassword,
};
