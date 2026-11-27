/* gsap.registerPlugin(ScrollTrigger)
const homePads= document.querySelectorAll('.pads')
gsap.set(".pads",{
    x: 100,
    y: 12,
    rotation: 30,
    opacity: 0.5,
    scale: 0.8
})
gsap.to(".pads",{
    x: 0,
    y: 0,
    rotation: 0,
    opacity: 1,
    scale: 1,
    stagger: true,
    scrollTrigger:{
        trigger: "main",
        scrub: true,
        start: "top center",
        end: "bottom bottom"
    }
}) */
const homePads= document.querySelectorAll('.pads')
/* const observer= new IntersectionObserver((entries)=>{
    entries.forEach((entry)=>{
      if(entry.isIntersecting){
          entry.target.classList.add('show');       
      }else{
          entry.target.classList.remove('show');
      }
    })
},{
    threshold: 0.56,
    rootMargin: '0px'
})
homePads.forEach(pad=>{
    observer.observe(pad)
}) */
if (typeof gsap !== "undefined" && homePads.length) {
    gsap.set(".pads",{
        x: 50,
        rotation: 30,
        scale: 0.8,
        opacity: 0.4,
        y: 100
    })
    const observer= new IntersectionObserver(entries=>{
        entries.forEach(entry=>{
            if(entry.isIntersecting){
                gsap.to(entry.target,{
                    x:0,
                    rotation:0,
                    y:0,
                    scale:1,
                    opacity: 1,
                    ease: "bounce.out(1, 0.7)",
                    duration: 1
                })
            }
        })
    },{
        threshold: 0.5,
        rootMargin: "0px"
    })
    homePads.forEach(pad=>{
        observer.observe(pad);
    })
}

// --- Notification badge (shared across every page's footer) ---
// A notification with no targetClass is a whole-school broadcast (visible to
// everyone). One with a targetClass only counts for a signed-in parent whose
// student is in that class — so a parent isn't pinged for every class's news.
// TODO: replace localStorage with a live Firestore listener on the
// signed-in user's notifications subcollection.
function relevantNotifications(list) {
    const session = window.SmahizAuth ? window.SmahizAuth.getSession() : null;
    if (session && session.role === "parent") {
        const myClass = session.claims.class;
        return list.filter(n => !n.targetClass && !n.targetRef || n.targetClass === myClass);
    }
    if (session && session.role === "claim-pending") {
        // A brand-new staff member or parent, viewing ONLY to retrieve their
        // own access code — never see anyone else's targeted notification.
        return list.filter(n => n.targetRef === session.claims.refId);
    }
    return list; // guests / teachers / admin see everything for now
}

function refreshNotificationBadge() {
    const list = JSON.parse(localStorage.getItem("smahiz_notifications") || "[]");
    const unread = relevantNotifications(list).filter(n => !n.read).length;
    document.querySelectorAll(".msgNot").forEach(badge => {
        badge.textContent = unread > 9 ? "9+" : String(unread);
        badge.style.display = unread > 0 ? "flex" : "none";
    });
}
window.refreshNotificationBadge = refreshNotificationBadge;
refreshNotificationBadge();

// --- Footer nav icons: home / notifications / AI shortcut ---
// ROOT is how many levels up from the current page to the project root,
// set per-page via <body data-root="../"> (public_pages) or "../../" (admin).
const ROOT = document.body.dataset.root || "./";

document.querySelectorAll("footer .svg:not(.msg)").forEach(homeIcon => {
    homeIcon.style.cursor = "pointer";
    homeIcon.addEventListener("click", () => {
        window.location.href = `${ROOT}public_pages/home.html`;
    });
});

document.querySelectorAll(".msg").forEach(msgIcon => {
    msgIcon.style.cursor = "pointer";
    msgIcon.addEventListener("click", () => {
        const list = JSON.parse(localStorage.getItem("smahiz_notifications") || "[]");
        const relevant = relevantNotifications(list);
        relevant.forEach(n => n.read = true); // mutates in place — same objects as in `list`
        localStorage.setItem("smahiz_notifications", JSON.stringify(list));
        refreshNotificationBadge();
        window.location.href = `${ROOT}public_pages/notifications.html`;
    });
});

document.querySelectorAll("footer .ai").forEach(aiIcon => {
    aiIcon.style.cursor = "pointer";
    aiIcon.addEventListener("click", () => {
        window.location.href = `${ROOT}public_pages/collm.html`;
    });
});

// --- Keyboard-aware floating bars ---
// The main bottom nav footer (plain <footer>) is meant to stay pinned to the
// true bottom of the device screen even when the on-screen keyboard opens —
// that's handled by CSS (position:fixed) plus the
// `interactive-widget=overlays-content` viewport meta tag, which stops the
// keyboard from resizing the layout viewport at all.
// Elements that SHOULD float above the keyboard (chat input, comment bar,
// compose modal) opt in with the `kbFloat` class, and this tracks the
// keyboard's height via the VisualViewport API to translate them up.
function trackKeyboardFloaters() {
    const floaters = document.querySelectorAll(".kbFloat");
    if (!floaters.length || !window.visualViewport) return;

    function update() {
        const vv = window.visualViewport;
        const keyboardOverlap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        floaters.forEach(el => {
            // The comments drawer hides itself off-screen via a CSS transform
            // when closed — don't fight that transform for a drawer that isn't open.
            if (el.classList.contains("commentsDrawer") && !el.classList.contains("open")) {
                return;
            }
            el.style.transform = keyboardOverlap > 0 ? `translateY(-${keyboardOverlap}px)` : "";
        });
    }

    window.visualViewport.addEventListener("resize", update);
    window.visualViewport.addEventListener("scroll", update);
    // Also re-check when a floater is opened/closed (class toggle), so a
    // drawer/modal that opens while the keyboard is already up positions correctly.
    const observer = new MutationObserver(update);
    floaters.forEach(el => observer.observe(el, { attributes: true, attributeFilter: ["class"] }));
    update();
}
trackKeyboardFloaters();

// --- Service worker registration (app-shell offline caching) ---
if ("serviceWorker" in navigator) {
    // path is relative to site root — adjust if Smahiz isn't hosted at root
    navigator.serviceWorker.register("/assets/service-workers/sw.js").catch(err => {
        console.warn("Service worker registration failed:", err);
    });
}
//