// Main Admin — full control tier.
// TODO: replace localStorage-backed placeholders with Firestore
// (schools/{schoolId}/accessCodes, schools/{schoolId}/users).

window.SmahizAuth.guard("admin", "../../auth/dev-ks/login.html");
document.getElementById("logoutBtn").addEventListener("click", () => {
    window.SmahizAuth.logout("../../auth/dev-ks/login.html");
});

const tiles = [
    { title: "Roles & Staff",     desc: "Promote/demote Sec Admins & Teachers",     locked: false },
    { title: "Billing",           desc: "Subscription status & payment history",    locked: false },
    { title: "School Settings",   desc: "Name, branding, term dates",               locked: false },
    { title: "Academics (view)",  desc: "Read-only view across all classes",        locked: false },
    { title: "Collm Corp Support",desc: "Contact your Collm Corp account manager",  locked: false },
];

const tileGrid = document.getElementById("tileGrid");
tiles.forEach(t => {
    const el = document.createElement("div");
    el.className = "tile";
    el.innerHTML = `<div class="tTitle">${t.title}</div><div class="tDesc">${t.desc}</div>`;
    tileGrid.appendChild(el);
});

// --- Staff registration: admin enters identity, system mints the code ---
const roleSelect = document.getElementById("staffRole");
const classSelect = document.getElementById("staffClass");
roleSelect.addEventListener("change", () => {
    classSelect.style.display = roleSelect.value === "CTR" ? "block" : "none";
});

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

function renderStaffDirectory() {
    const directory = JSON.parse(localStorage.getItem("smahiz_staff_directory") || "{}");
    const listEl = document.getElementById("staffDirectoryList");
    const entries = Object.values(directory);
    if (!entries.length) {
        listEl.innerHTML = `<div class="tDesc">No staff registered yet.</div>`;
        return;
    }
    listEl.innerHTML = entries.slice().reverse().map(s => `
        <div class="codeRow">
            <span>${escapeHtml(s.name)} — ${s.role}${s.assignedClass ? " (" + s.assignedClass + ")" : ""}</span>
            <span class="status active">Registered</span>
        </div>
    `).join("");
}

document.getElementById("registerStaffBtn").addEventListener("click", async () => {
    const name = document.getElementById("staffName").value.trim();
    const email = document.getElementById("staffEmail").value.trim();
    const phone = document.getElementById("staffPhone").value.trim();
    const role = roleSelect.value;
    const assignedClass = classSelect.value;
    const resultEl = document.getElementById("staffRegisterResult");

    if (!name || !email || !phone) {
        resultEl.textContent = "Fill in name, email, and phone.";
        return;
    }

    await window.SmahizAuth.registerStaffMember({ name, email, phone, role, assignedClass });
    resultEl.textContent = `${name} registered. They'll retrieve their access code by signing in with their email + phone on the login screen.`;
    document.getElementById("staffName").value = "";
    document.getElementById("staffEmail").value = "";
    document.getElementById("staffPhone").value = "";
    renderStaffDirectory();
});

renderStaffDirectory();

// --- Admin password change ---
document.getElementById("changePasswordBtn").addEventListener("click", async () => {
    const currentPassword = document.getElementById("currentAdminPassword").value;
    const newPassword = document.getElementById("newAdminPassword").value;
    const resultEl = document.getElementById("passwordChangeResult");

    const result = await window.SmahizAuth.changeAdminPassword(currentPassword, newPassword);
    if (!result.ok) {
        resultEl.style.color = "#ff9a9a";
        resultEl.textContent = result.reason === "bad_current_password"
            ? "Current password is incorrect."
            : result.reason === "new_password_too_short"
            ? "New password must be at least 6 characters."
            : "Something went wrong.";
        return;
    }
    resultEl.style.color = "#8fffb0";
    resultEl.textContent = "Password updated.";
    document.getElementById("currentAdminPassword").value = "";
    document.getElementById("newAdminPassword").value = "";
});
