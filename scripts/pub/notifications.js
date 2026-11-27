// Notifications list — reads the same smahiz_notifications localStorage
// list that updates.js writes to and script.js's footer badge reads from.
// TODO: replace with a live Firestore listener scoped to the signed-in user.

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

function timeAgo(ts) {
    const diffMs = Date.now() - ts;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

function renderNotifications() {
    const list = JSON.parse(localStorage.getItem("smahiz_notifications") || "[]");
    const session = window.SmahizAuth ? window.SmahizAuth.getSession() : null;
    let visible = list;
    if (session && session.role === "parent") {
        visible = list.filter(n => (!n.targetClass && !n.targetRef) || n.targetClass === session.claims.class);
    } else if (session && session.role === "claim-pending") {
        visible = list.filter(n => n.targetRef === session.claims.refId);
    }
    const el = document.getElementById("notifList");
    if (!visible.length) {
        el.innerHTML = `<div style="font-size:0.85rem;opacity:0.7;">No notifications yet.</div>`;
        return;
    }
    el.innerHTML = visible.slice().reverse().map(n => `
        <div class="codeRow">
            <span>${escapeHtml(n.message)}</span>
            <span style="opacity:0.7;font-size:0.75rem;">${timeAgo(n.timestamp)}</span>
        </div>
    `).join("");
}

document.addEventListener("DOMContentLoaded", renderNotifications);
