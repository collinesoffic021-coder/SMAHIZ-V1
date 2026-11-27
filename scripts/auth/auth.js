// Smahiz auth wiring — tabbed trial login (parent / teacher / admin),
// backed by scripts/auth/core-auth.js (hashing, sessions, lockout).

function roleLandingPage(role) {
    switch (role) {
        case "teacher": return "../../admin/Teacher-admn/index.html";
        case "admin":   return "../../admin/main-adm/index.html";
        case "parent":  return "../../public_pages/student.html";
        default:        return "../../public_pages/home.html";
    }
}

function switchAuthTab(tab) {
    document.querySelectorAll(".authTabs").forEach((group) => {
        if (group.closest("#formClaim")) return; // inner staff/parent toggle is separate
        group.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
    });
    document.querySelectorAll("body > .authCard > .authForm").forEach((f) => f.classList.remove("active"));
    document.getElementById(`tab${tab}`).classList.add("active");
    document.getElementById(`form${tab}`).classList.add("active");
}

function shakeAndDisable(input, submitBtn, message, errorEl) {
    errorEl.textContent = message;
    input.classList.add("shake");
    setTimeout(() => input.classList.remove("shake"), 400);
}

async function handleLoginResult(result, { input, submitBtn, errorEl, redirectRole }) {
    if (result.ok) {
        window.location.href = roleLandingPage(result.session.role);
        return;
    }
    if (result.reason === "locked") {
        submitBtn.disabled = true;
        errorEl.textContent = `Too many failed attempts. Try again in ${result.secondsRemaining}s.`;
        const interval = setInterval(() => {
            const remaining = window.SmahizAuth.lockoutSecondsRemaining(redirectRole);
            if (remaining <= 0) {
                clearInterval(interval);
                submitBtn.disabled = false;
                errorEl.textContent = "";
            } else {
                errorEl.textContent = `Too many failed attempts. Try again in ${remaining}s.`;
            }
        }, 1000);
        return;
    }
    shakeAndDisable(input, submitBtn, "Invalid credentials. Contact your school admin.", errorEl);
}

function setupParentForm() {
    const form = document.getElementById("formParent");
    if (!form) return;
    const errorEl = document.getElementById("parentError");
    const submitBtn = form.querySelector("button");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        errorEl.textContent = "";
        const studentIdInput = document.getElementById("parentStudentId");
        const codeInput = document.getElementById("parentCode");
        const studentId = studentIdInput.value.trim();
        const code = codeInput.value.trim();
        if (!studentId || !code) {
            errorEl.textContent = "Enter both Student ID and Parent Code.";
            return;
        }
        const result = await window.SmahizAuth.attemptLogin("parent", studentId, code);
        await handleLoginResult(result, {
            input: codeInput,
            submitBtn,
            errorEl,
            redirectRole: `parent:${studentId}`,
        });
    });
}

function setupTeacherForm() {
    const form = document.getElementById("formTeacher");
    if (!form) return;
    const errorEl = document.getElementById("teacherError");
    const submitBtn = form.querySelector("button");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        errorEl.textContent = "";
        const codeInput = document.getElementById("teacherCode");
        const code = codeInput.value.trim().toUpperCase();
        if (!code) {
            errorEl.textContent = "Enter your teacher code.";
            return;
        }
        // Teacher accounts are identified by their own code (it IS the secret + identifier).
        const result = await window.SmahizAuth.attemptLogin("teacher", code, code);
        await handleLoginResult(result, {
            input: codeInput,
            submitBtn,
            errorEl,
            redirectRole: `teacher:${code}`,
        });
    });
}

function setupAdminForm() {
    const form = document.getElementById("formAdmin");
    if (!form) return;
    const errorEl = document.getElementById("adminError");
    const submitBtn = form.querySelector("button");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        errorEl.textContent = "";
        const passInput = document.getElementById("adminPassword");
        const password = passInput.value;
        if (!password) {
            errorEl.textContent = "Enter the admin password.";
            return;
        }
        const result = await window.SmahizAuth.attemptLogin("admin", "ADMIN", password);
        await handleLoginResult(result, {
            input: passInput,
            submitBtn,
            errorEl,
            redirectRole: "admin:ADMIN",
        });
    });
}

function setupClaimTabs() {
    const staffBtn = document.getElementById("claimKindStaff");
    const parentBtn = document.getElementById("claimKindParent");
    const staffForm = document.getElementById("claimStaffForm");
    const parentForm = document.getElementById("claimParentForm");
    if (!staffBtn) return;

    staffBtn.addEventListener("click", () => {
        staffBtn.classList.add("active");
        parentBtn.classList.remove("active");
        staffForm.style.display = "flex";
        parentForm.style.display = "none";
    });
    parentBtn.addEventListener("click", () => {
        parentBtn.classList.add("active");
        staffBtn.classList.remove("active");
        parentForm.style.display = "flex";
        staffForm.style.display = "none";
    });

    staffForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById("claimStaffError");
        errorEl.textContent = "";
        const email = document.getElementById("claimStaffEmail").value.trim();
        const phone = document.getElementById("claimStaffPhone").value.trim();
        if (!email || !phone) {
            errorEl.textContent = "Enter both email and phone.";
            return;
        }
        const result = await window.SmahizAuth.claimStaffIdentity(email, phone);
        if (!result.ok) {
            errorEl.textContent = "No matching staff record. Check with your admin.";
            return;
        }
        window.location.href = "../../public_pages/notifications.html";
    });

    parentForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById("claimParentError");
        errorEl.textContent = "";
        const stuCode = document.getElementById("claimParentStu").value.trim();
        const phone = document.getElementById("claimParentPhone").value.trim();
        if (!stuCode || !phone) {
            errorEl.textContent = "Enter both the student code and phone number.";
            return;
        }
        const result = await window.SmahizAuth.claimParentAccess(stuCode, phone);
        if (!result.ok) {
            errorEl.textContent = result.reason === "phone_mismatch"
                ? "That phone number doesn't match our records for this student."
                : "Student code not found. Check with the school.";
            return;
        }
        window.location.href = "../../public_pages/notifications.html";
    });
}

async function init() {
    await window.SmahizAuth.ensureTrialAccountsSeeded();

    document.getElementById("tabParent")?.addEventListener("click", () => switchAuthTab("Parent"));
    document.getElementById("tabTeacher")?.addEventListener("click", () => switchAuthTab("Teacher"));
    document.getElementById("tabAdmin")?.addEventListener("click", () => switchAuthTab("Admin"));
    document.getElementById("tabClaim")?.addEventListener("click", () => switchAuthTab("Claim"));

    setupParentForm();
    setupTeacherForm();
    setupAdminForm();
    setupClaimTabs();

    // If already signed in to a REAL role, skip straight to the right
    // dashboard. "claim-pending" is a limited, temporary session just for
    // viewing a freshly-issued code — don't redirect away from login for it.
    const session = window.SmahizAuth.getSession();
    if (session && session.role !== "claim-pending") {
        window.location.href = roleLandingPage(session.role);
    }
}

init();
