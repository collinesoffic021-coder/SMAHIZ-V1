// Secretary Admin — manages teachers/staff/academics.
// No billing or access-code management (Main Admin only) — shown locked
// here for clarity on the permission boundary.
// NOTE: no separate Sec Admin trial credential exists yet — gated under
// the same "admin" role as Main Admin until that tier gets its own
// trial account.

window.SmahizAuth.guard("admin", "../../auth/dev-ks/login.html");
document.getElementById("logoutBtn").addEventListener("click", () => {
    window.SmahizAuth.logout("../../auth/dev-ks/login.html");
});

const tiles = [
    { title: "Teachers",          desc: "Assign classes, view profiles",        locked: false },
    { title: "Staff",             desc: "Manage non-teaching staff",            locked: false },
    { title: "Academics",         desc: "Classes, subjects, timetables",        locked: false },
    { title: "Post an Update",    desc: "School-wide announcement",             locked: false },
    { title: "Access Codes",      desc: "Main Admin only",                      locked: true },
    { title: "Billing",           desc: "Main Admin only",                      locked: true },
];

const tileGrid = document.getElementById("tileGrid");
tiles.forEach(t => {
    const el = document.createElement("div");
    el.className = "tile" + (t.locked ? " locked" : "");
    el.innerHTML = `<div class="tTitle">${t.title}</div><div class="tDesc">${t.desc}</div>`;
    tileGrid.appendChild(el);
});
