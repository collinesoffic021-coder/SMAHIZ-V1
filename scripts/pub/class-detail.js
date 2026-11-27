// Class detail — spreadsheet-style roster (name | average) with an
// expandable per-student subject grid on click. Read-only here for
// everyone (parents/guests); editing happens in the Teacher dashboard.

const COMPULSORY = ["Mathematics", "Physics", "Chemistry", "Biology", "Geography", "History", "English"];

const CLASS_LABELS = {
    S1: "Senior 1", S2: "Senior 2", S3: "Senior 3", S4: "Senior 4",
    S5A: "Senior 5 Arts", S5S: "Senior 5 Science", S6A: "Senior 6 Arts", S6S: "Senior 6 Science",
};

window.SmahizAuth.ensureClassMetaSeeded();
window.SmahizAuth.ensureDemoDataSeeded();
window.SmahizAuth.ensureClassStudentsSeeded();

const params = new URLSearchParams(window.location.search);
const classId = params.get("level") || "S1";

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

function latestTerm(student) {
    const records = student.academicRecords || {};
    const years = Object.keys(records).sort((a, b) => b - a);
    if (!years.length) return null;
    const terms = Object.keys(records[years[0]]);
    if (!terms.length) return null;
    return records[years[0]][terms[terms.length - 1]];
}

function buildRoster() {
    const studentData = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    const roster = studentData[classId] || {};
    return Object.entries(roster).map(([id, s]) => {
        const term = latestTerm(s);
        const avgNum = term ? parseFloat(term.average) || 0 : 0;
        return { id, name: s.name, status: s.status, average: term ? term.average : "—", avgNum, term };
    });
}

function render(students) {
    const classMeta = JSON.parse(localStorage.getItem("smahiz_class_meta") || "{}")[classId] || {};
    document.getElementById("pageTitle").textContent = `${CLASS_LABELS[classId] || classId} (${classId})`;
    document.getElementById("classLabel").textContent = `${CLASS_LABELS[classId] || classId} (${classId})`;
    document.getElementById("teacherName").textContent = classMeta.teacherName || "No class teacher assigned";
    document.getElementById("teacherPhone").textContent = classMeta.teacherPhone || "";
    document.getElementById("teacherPhoto").src = classMeta.teacherPhoto || "";
    document.getElementById("sheetTitle").textContent = `${CLASS_LABELS[classId] || classId} — Performance Sheet`;

    const tbody = document.getElementById("studentTableBody");
    if (!students.length) {
        tbody.innerHTML = `<tr><td colspan="2" style="text-align:center;color:#777;">No students in this class yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = students.map(s => `
        <tr class="studentRow" data-id="${s.id}">
            <td style="color:#107c41;font-weight:600;">${escapeHtml(s.name)} ${s.status === "suspended" ? "⚠️" : "👤"}</td>
            <td class="excel-num-cell">${escapeHtml(s.average)}</td>
        </tr>
    `).join("");

    tbody.querySelectorAll(".studentRow").forEach(row => {
        row.addEventListener("click", () => toggleSubjectGrid(row, students.find(s => s.id === row.dataset.id)));
    });
}

function toggleSubjectGrid(row, student) {
    const next = row.nextElementSibling;
    if (next && next.classList.contains("subjectGridRow")) {
        next.remove();
        return;
    }
    // close any other open grid first
    document.querySelectorAll(".subjectGridRow").forEach(el => el.remove());

    const term = student.term;
    const subjects = term ? term.subjects || {} : {};
    const compulsoryCells = COMPULSORY.map(subj => `
        <div class="sgCell"><div class="sgSubj">${subj}</div><div class="sgScore">${escapeHtml(subjects[subj] || "—")}</div></div>
    `).join("");
    const optionalKeys = Object.keys(subjects).filter(k => !COMPULSORY.includes(k));
    const optionalCells = optionalKeys.map(subj => `
        <div class="sgCell"><div class="sgSubj">${subj} (opt)</div><div class="sgScore">${escapeHtml(subjects[subj])}</div></div>
    `).join("");

    const tr = document.createElement("tr");
    tr.className = "subjectGridRow";
    tr.innerHTML = `<td colspan="2"><div class="subjectGrid">${compulsoryCells}${optionalCells || `<div class="sgCell"><div class="sgSubj">Optional</div><div class="sgScore">—</div></div>`}</div></td>`;
    row.after(tr);
}

let currentStudents = buildRoster();

function sortByName() {
    currentStudents = [...currentStudents].sort((a, b) => a.name.localeCompare(b.name));
    document.getElementById("sortNameBtn").classList.add("active");
    document.getElementById("sortAvgBtn").classList.remove("active");
    render(currentStudents);
}
function sortByAverage() {
    currentStudents = [...currentStudents].sort((a, b) => b.avgNum - a.avgNum);
    document.getElementById("sortAvgBtn").classList.add("active");
    document.getElementById("sortNameBtn").classList.remove("active");
    render(currentStudents);
}

document.getElementById("sortNameBtn").addEventListener("click", sortByName);
document.getElementById("sortAvgBtn").addEventListener("click", sortByAverage);

sortByName();
