// Smahiz Updates — the school "feed". Admins & teachers post text, photo,
// video, or audio; everyone can like/comment. Newest first, vertical
// snap-scroll, TikTok-style.
//
// TODO: replace the placeholder `posts` array + localStorage comments with
// Firestore: schools/{schoolId}/updates (+ subcollection /comments).
// This same collection is what feeds the AI's pre-scoped summary object
// for parents (see docs/architecture.md) — keep the shape consistent.

const posts = [
    {
        id: "u1",
        author: "Mr. Ssebunya",
        role: "teacher",
        type: "text",
        mediaUrl: "",
        caption: "Senior 2 East wins the interclass debate competition! Proud of the team. 🏆",
        timestamp: "2026-08-24T15:10:00",
        likes: 24,
    },
    {
        id: "u2",
        author: "Main Admin",
        role: "admin",
        type: "photo",
        mediaUrl: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800",
        caption: "Term 3 fees deadline extended to September 5th.",
        timestamp: "2026-08-23T09:00:00",
        likes: 12,
    },
    {
        id: "u3",
        author: "Ms. Namutebi",
        role: "teacher",
        type: "audio",
        mediaUrl: "",
        caption: "Voice note: Biology homework instructions for Senior 1 West.",
        timestamp: "2026-08-22T18:45:00",
        likes: 8,
    },
    {
        id: "u4",
        author: "Sec Admin",
        role: "admin",
        type: "text",
        mediaUrl: "",
        caption: "Parent-teacher meeting scheduled for next Saturday, 9AM–1PM.",
        timestamp: "2026-08-21T12:00:00",
        likes: 19,
    },
];

// --- Comments (localStorage placeholder, keyed by post id) ---
function loadComments(postId) {
    const all = JSON.parse(localStorage.getItem("smahiz_comments") || "{}");
    return all[postId] || [];
}
function saveComment(postId, comment) {
    const all = JSON.parse(localStorage.getItem("smahiz_comments") || "{}");
    if (!all[postId]) all[postId] = [];
    all[postId].push(comment);
    localStorage.setItem("smahiz_comments", JSON.stringify(all));
}

// --- Notification badge (shared logic lives in script.js, this just bumps it) ---
// targetClass: null/undefined = broadcast to everyone (admin-style announcement).
// A class code (e.g. "S1") = only relevant to parents with a student in that class.
function pushNotification(message, targetClass = null) {
    const list = JSON.parse(localStorage.getItem("smahiz_notifications") || "[]");
    list.push({ message, timestamp: Date.now(), read: false, targetClass });
    localStorage.setItem("smahiz_notifications", JSON.stringify(list));
    if (window.refreshNotificationBadge) window.refreshNotificationBadge();
}

function timeAgo(isoString) {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

function mediaBlock(post) {
    if (post.type === "photo" && post.mediaUrl) {
        return `<img src="${post.mediaUrl}" alt="post media">`;
    }
    if (post.type === "video" && post.mediaUrl) {
        return `<video src="${post.mediaUrl}" playsinline loop muted autoplay></video>`;
    }
    if (post.type === "audio") {
        return `<div class="postMedia audioOnly">🎧</div>`;
    }
    return `<div class="postMedia textOnly">${post.caption}</div>`;
}

const updatesRoot = document.getElementById("updatesRoot");

function renderPosts() {
    updatesRoot.innerHTML = "";
    const sorted = [...posts].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    sorted.forEach(post => {
        const card = document.createElement("section");
        card.className = "postCard";
        card.dataset.postId = post.id;

        const mediaHtml = (post.type === "photo" || post.type === "video")
            ? `<div class="postMedia">${mediaBlock(post)}</div>`
            : mediaBlock(post);

        card.innerHTML = `
            ${mediaHtml}
            <div class="postOverlay">
                <div class="postInfo">
                    <div class="postAuthor">
                        ${post.author}
                        <span class="uRole ${post.role}">${post.role}</span>
                    </div>
                    ${post.type !== "text" ? `<div class="postCaption">${post.caption}</div>` : ""}
                    <div class="postTime">${timeAgo(post.timestamp)}</div>
                </div>
                <div class="postActions">
                    <div class="actBtn likeBtn">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>
                        <span class="likeCount">${post.likes}</span>
                    </div>
                    <div class="actBtn commentBtn">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                        <span>Comment</span>
                    </div>
                </div>
            </div>
        `;

        card.querySelector(".likeBtn").addEventListener("click", (e) => {
            const btn = e.currentTarget;
            const countEl = btn.querySelector(".likeCount");
            const liked = btn.classList.toggle("liked");
            post.likes += liked ? 1 : -1;
            countEl.textContent = post.likes;
        });

        card.querySelector(".commentBtn").addEventListener("click", () => openComments(post));

        updatesRoot.appendChild(card);
    });
}

// --- Comments drawer ---
const drawer = document.getElementById("commentsDrawer");
const commentsList = document.getElementById("commentsList");
const commentInput = document.getElementById("commentInput");
let activePostId = null;

function openComments(post) {
    activePostId = post.id;
    renderComments();
    drawer.classList.add("open");
}
document.getElementById("closeComments").addEventListener("click", () => {
    drawer.classList.remove("open");
});

function renderComments() {
    const comments = loadComments(activePostId);
    commentsList.innerHTML = comments.length
        ? ""
        : `<div style="opacity:0.6;font-size:0.85rem;">No comments yet — be the first.</div>`;
    comments.forEach(c => {
        const item = document.createElement("div");
        item.className = "commentItem";
        item.innerHTML = `<div class="cAuthor">${c.author}</div><div class="cText">${c.text}</div>`;
        commentsList.appendChild(item);
    });
}

document.getElementById("commentSendBtn").addEventListener("click", () => {
    const text = commentInput.value.trim();
    if (!text || !activePostId) return;
    // TODO: pull real author name from the signed-in session
    const comment = { author: "You", text, timestamp: Date.now() };
    saveComment(activePostId, comment);
    commentInput.value = "";
    renderComments();
    // Comments intentionally do NOT push a notification — only admin/teacher
    // posts do, so parents aren't pinged for every reply on the feed.
});

// --- Compose (admin/teacher) ---
const composeModal = document.getElementById("composeModal");
document.getElementById("composeOpenBtn").addEventListener("click", () => composeModal.classList.add("open"));
document.getElementById("composeCancelBtn").addEventListener("click", () => composeModal.classList.remove("open"));

document.getElementById("composeSubmitBtn").addEventListener("click", () => {
    const type = document.getElementById("composeType").value;
    const caption = document.getElementById("composeCaption").value.trim();
    const mediaUrl = document.getElementById("composeMediaUrl").value.trim();
    const audience = document.getElementById("composeAudience").value; // "" = whole school
    if (!caption && !mediaUrl) return;

    // TODO: author/role should come from the signed-in session, not hardcoded
    posts.push({
        id: "u" + Date.now(),
        author: "You",
        role: audience ? "teacher" : "admin",
        type,
        mediaUrl,
        caption,
        timestamp: new Date().toISOString(),
        likes: 0,
        targetClass: audience || null,
    });

    document.getElementById("composeCaption").value = "";
    document.getElementById("composeMediaUrl").value = "";
    composeModal.classList.remove("open");
    renderPosts();
    pushNotification(
        audience ? `New update posted for ${audience}` : "New school-wide update posted",
        audience || null
    );
});

renderPosts();
