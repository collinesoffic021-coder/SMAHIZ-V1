// Parent view of their linked student — fees + academic records.
// Deliberately reads WHICH student from the session, never from the URL,
// so a parent can't view another family's data by editing query params.

const session = window.SmahizAuth.guard("parent", "../auth/dev-ks/login.html");
const { studentId, class: studentClass } = session.claims;
window.SmahizAuth.ensureDemoDataSeeded();

document.getElementById("logoutBtn").addEventListener("click", () => {
    window.SmahizAuth.logout("../auth/dev-ks/login.html");
});

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

function loadStudent() {
    const data = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    return (data[studentClass] || {})[studentId] || null;
}

function render() {
    const student = loadStudent();
    if (!student) {
        document.querySelector("main").innerHTML = `<div class="panel">Student record not found.</div>`;
        return;
    }

    document.getElementById("classLabel").textContent = studentClass;
    document.getElementById("studentName").textContent = student.name;
    document.getElementById("statusLine").textContent =
        student.status === "suspended" ? "⚠️ Suspended" : "🟢 Active";

    const fees = student.fees || { totalFees: 0, totalPaid: 0, balance: 0, percentPaid: 0, history: [] };
    document.getElementById("totalFees").textContent = fees.totalFees.toLocaleString();
    document.getElementById("totalPaid").textContent = fees.totalPaid.toLocaleString();
    document.getElementById("balance").textContent = fees.balance.toLocaleString();
    document.getElementById("percentPaid").textContent = fees.percentPaid;

    document.getElementById("paymentHistory").innerHTML = (fees.history || []).map((p) => `
        <div class="codeRow"><span>${escapeHtml(p.date)}</span><span>UGX ${p.amount.toLocaleString()} — ${escapeHtml(p.status)}</span></div>
    `).join("") || `<div style="font-size:0.8rem;opacity:0.7;">No payment history.</div>`;

    const records = student.academicRecords || {};
    const years = Object.keys(records).sort((a, b) => b - a);
    document.getElementById("academicRecords").innerHTML = years.length
        ? years.map((year) => `
            <div class="yearBlock">
                <strong>${escapeHtml(year)}</strong>
                ${Object.entries(records[year]).map(([term, t]) => `
                    <div style="margin-top:0.3rem;">
                        <em>${escapeHtml(term)}</em> — avg ${escapeHtml(t.average || "")}
                        ${Object.entries(t.subjects || {}).map(([subj, score]) => `
                            <div class="subjRow"><span>${escapeHtml(subj)}</span><span>${escapeHtml(score)}</span></div>
                        `).join("")}
                    </div>
                `).join("")}
            </div>
        `).join("")
        : `<div style="font-size:0.8rem;opacity:0.7;">No academic records yet.</div>`;
}

render();
