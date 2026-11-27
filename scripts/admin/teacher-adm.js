// Teacher Admin — roster + academic records for the teacher's ONE assigned class.
// Class scope comes from the signed-in session (session.claims.teacherClass),
// never from anything the page/URL can be tricked into passing.

const session = window.SmahizAuth.guard("teacher", "../../auth/dev-ks/login.html");
const teacherClass = session.claims.teacherClass;
// roleTier: "CTR" (Class Teacher) manages the whole class roster.
// "TAR" (Regular Teacher) is scoped to subjects they teach — full roster
// management (add/remove students) isn't theirs to do. Subject-level grade
// editing for TAR is still pending the teacher-subject assignment feature;
// for now TAR gets read-only roster access rather than full class control.
const roleTier = session.claims.roleTier || "CTR";
window.SmahizAuth.ensureDemoDataSeeded();

document.getElementById("classLabel").textContent = `${teacherClass} (${roleTier === "CTR" ? "Class Teacher" : "Regular Teacher"})`;
document.getElementById("logoutBtn").addEventListener("click", () => {
    window.SmahizAuth.logout("../../auth/dev-ks/login.html");
});

if (roleTier !== "CTR") {
    document.getElementById("addStudentPanel").style.display = "none";
}

let currentStudentId = null;
let academicDraft = {};

function loadAllData() {
    return JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
}
function saveAllData(data) {
    localStorage.setItem("smahiz_students_data", JSON.stringify(data));
}
function classRoster() {
    const data = loadAllData();
    return data[teacherClass] || {};
}

function renderRoster() {
    const roster = classRoster();
    const el = document.getElementById("rosterList");
    const ids = Object.keys(roster);
    if (!ids.length) {
        el.innerHTML = `<div style="font-size:0.85rem;opacity:0.7;">No students yet.</div>`;
        return;
    }
    el.innerHTML = ids.map((id) => {
        const s = roster[id];
        return `<div class="rosterRow" data-id="${id}">
            <span class="rName">${escapeHtml(s.name)} <small style="opacity:0.6;">(${s.stuCode || "no code"})</small></span>
            <span class="rStatus ${s.status}">${s.status === "suspended" ? "🔴 Suspended" : "🟢 Active"}</span>
        </div>`;
    }).join("");
    el.querySelectorAll(".rosterRow").forEach((row) => {
        row.addEventListener("click", () => openEditor(row.dataset.id));
    });
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

document.getElementById("addStudentBtn").addEventListener("click", () => {
    const nameInput = document.getElementById("newStudentName");
    const name = nameInput.value.trim();
    if (!name) return;
    const status = document.getElementById("newStudentStatus").value;

    const data = loadAllData();
    if (!data[teacherClass]) data[teacherClass] = {};
    const id = "student_" + Date.now();
    const stuCode = window.SmahizAuth.generateStudentCode();
    data[teacherClass][id] = {
        name, status, photo: "",
        stuCode,          // given to the parent offline (admission slip etc.) to claim access
        parentPhone: null,
        parCode: null,     // generated once the parent claims access with phone + this STU code
        academicRecords: {},
        disciplinaryNotes: [],
        fees: { totalFees: 0, totalPaid: 0, balance: 0, percentPaid: 0, history: [] },
    };
    saveAllData(data);
    nameInput.value = "";
    renderRoster();
    alert(`Student added. Confirmation code: ${stuCode}\nGive this to the parent — they'll use it with their phone number to get access.`);
});

function openEditor(id) {
    const roster = classRoster();
    const student = roster[id];
    if (!student) return;
    currentStudentId = id;
    academicDraft = JSON.parse(JSON.stringify(student.academicRecords || {}));

    document.getElementById("editorPanel").style.display = "flex";
    document.getElementById("editorName").textContent = student.name;
    document.getElementById("editName").value = student.name;
    document.getElementById("editStatus").value = student.status || "active";
    document.getElementById("deleteStudentBtn").style.display = roleTier === "CTR" ? "block" : "none";
    renderAcademicEditor();
}

function renderAcademicEditor() {
    const el = document.getElementById("academicEditor");
    const years = Object.keys(academicDraft);
    if (!years.length) {
        el.innerHTML = `<div style="font-size:0.8rem;opacity:0.7;">No records yet.</div>`;
        return;
    }
    el.innerHTML = years.map((year) => `
        <div class="yearBlock">
            <strong>${year}</strong>
            ${Object.entries(academicDraft[year]).map(([term, t]) => `
                <div style="margin-top:0.3rem;">
                    <em>${term}</em> — avg ${escapeHtml(t.average || "")}
                    ${Object.entries(t.subjects || {}).map(([subj, score]) => `
                        <div class="subjRow"><span>${escapeHtml(subj)}</span><span>${escapeHtml(score)}</span></div>
                    `).join("")}
                </div>
            `).join("")}
        </div>
    `).join("");
}

document.getElementById("addYearBtn").addEventListener("click", () => {
    const year = prompt("Enter year (e.g. 2026):");
    if (!year) return;
    if (!academicDraft[year]) {
        academicDraft[year] = { "Term 1": { average: "", subjects: {} } };
    }
    renderAcademicEditor();
});

document.getElementById("saveStudentBtn").addEventListener("click", () => {
    if (!currentStudentId) return;
    const data = loadAllData();
    const student = data[teacherClass][currentStudentId];
    student.name = document.getElementById("editName").value.trim() || student.name;
    student.status = document.getElementById("editStatus").value;
    student.academicRecords = academicDraft;
    saveAllData(data);
    renderRoster();
    document.getElementById("editorPanel").style.display = "none";
});

document.getElementById("deleteStudentBtn").addEventListener("click", () => {
    if (!currentStudentId || !confirm("Remove this student?")) return;
    const data = loadAllData();
    delete data[teacherClass][currentStudentId];
    saveAllData(data);
    document.getElementById("editorPanel").style.display = "none";
    renderRoster();
});

renderRoster();
