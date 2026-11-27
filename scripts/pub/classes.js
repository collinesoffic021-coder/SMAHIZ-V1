// Live class grid — reads real seeded class/student data instead of the
// old hardcoded placeholder array.
// TODO: replace localStorage reads with a Firestore query once wired up.

const CLASS_LABELS = {
    S1: "Senior 1", S2: "Senior 2", S3: "Senior 3", S4: "Senior 4",
    S5A: "Senior 5 Arts", S5S: "Senior 5 Science", S6A: "Senior 6 Arts", S6S: "Senior 6 Science",
};
const CLASS_ORDER = ["S1", "S2", "S3", "S4", "S5A", "S5S", "S6A", "S6S"];

window.SmahizAuth.ensureClassMetaSeeded();
window.SmahizAuth.ensureDemoDataSeeded();
window.SmahizAuth.ensureClassStudentsSeeded();

function loadClasses() {
    const studentData = JSON.parse(localStorage.getItem("smahiz_students_data") || "{}");
    const classMeta = JSON.parse(localStorage.getItem("smahiz_class_meta") || "{}");
    return CLASS_ORDER.map(id => {
        const roster = studentData[id] || {};
        const meta = classMeta[id] || {};
        return {
            id,
            name: CLASS_LABELS[id] || id,
            teacher: meta.teacherName || "Not yet assigned",
            students: Object.keys(roster).length,
        };
    });
}

const classesRoot = document.getElementById("classesRoot");
const PAGE_ROOT = document.body.dataset.root || "./";

function renderClasses(list) {
    classesRoot.innerHTML = "";

    if (!list.length) {
        const empty = document.createElement("p");
        empty.className = "emptyState";
        empty.textContent = "No classes found.";
        classesRoot.appendChild(empty);
        return;
    }

    list.forEach(cls => {
        const card = document.createElement("section");
        card.className = "classCard";
        card.innerHTML = `
            <div class="cInfo">
                <div class="cName">${cls.name} (${cls.id})</div>
                <div class="cMeta">Class teacher: ${cls.teacher}</div>
                <div class="cCounts"><span>${cls.students} students</span></div>
            </div>
            <div class="cArrow">→</div>
        `;
        card.addEventListener("click", () => {
            window.location.href = `${PAGE_ROOT}public_pages/class-detail.html?level=${cls.id}`;
        });
        classesRoot.appendChild(card);
    });
}

const allClasses = loadClasses();
renderClasses(allClasses);

// wire up the header search input to filter by class name or teacher
const searchInput = document.querySelector("header input[type='search']");
if (searchInput) {
    searchInput.addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase();
        const filtered = allClasses.filter(c =>
            c.name.toLowerCase().includes(q) || c.teacher.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)
        );
        renderClasses(filtered);
    });
}
