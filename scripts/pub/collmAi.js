// Collm Ai — the friendly in-app assistant.
//
// PRODUCTION FLOW (superseded — see below):
//   client → fetch(BACKEND_URL) → your own Express backend (backend/index.js)
//   → calls whatever AI provider you choose, key held server-side → reply
//   returned to client.
//
// NOTE: this used to point at a Firebase Cloud Function calling Mistral —
// that approach is abandoned in favor of the self-hosted Express backend
// in backend/index.js. That file does NOT have a chat endpoint yet — add
// one (e.g. POST /api/collm-chat) when you're ready, following the same
// pattern as the existing /api/students routes: read req.body, call
// whatever AI API you choose with the key from an environment variable
// (never hardcoded), return JSON. Until that endpoint exists, this will
// keep falling back to the "not connected yet" message below.
const BACKEND_URL = "http://localhost:3000/api/collm-chat"; // TODO: build this endpoint, then update the URL for wherever it's actually hosted

const chatLog = document.getElementById("chatLog");
const chatInput = document.getElementById("chatInput");
const chatSendBtn = document.getElementById("chatSendBtn");

function addBubble(text, sender) {
    const bubble = document.createElement("div");
    bubble.className = `chatBubble ${sender}`;
    bubble.textContent = text;
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
    return bubble;
}

// Greet on load
addBubble("Hey! I'm Collm Ai 👋 Ask me about updates, fees, grades, or how things have been going lately.", "ai-msg");

// Short rolling history so replies stay on-topic without resending the
// whole conversation every time. Capped client-side too; the backend
// re-validates and caps it again since this array is untrusted input.
const conversationHistory = [];

async function askCollmAi(prompt) {
    try {
        const res = await fetch(BACKEND_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: prompt, history: conversationHistory }),
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            if (res.status === 429) {
                return "I'm getting a lot of questions right now — try again in a minute!";
            }
            console.warn("Collm Ai backend error:", res.status, errData.error);
            return "Sorry, I'm having trouble reaching my brain right now. Try again shortly.";
        }

        const data = await res.json();
        return data.reply || "Hmm, I didn't quite catch that — could you rephrase?";
    } catch (err) {
        console.warn("Collm Ai backend unreachable (has it been deployed yet?):", err);
        return "I'm not connected to my AI backend yet — this app is still in development, so this chat is a placeholder for now. 🙂";
    }
}

async function handleSend() {
    const text = chatInput.value.trim();
    if (!text) return;
    addBubble(text, "user");
    chatInput.value = "";

    const typingBubble = addBubble("typing...", "ai-msg typing");
    const reply = await askCollmAi(text);
    typingBubble.remove();
    addBubble(reply, "ai-msg");

    conversationHistory.push({ role: "user", content: text });
    conversationHistory.push({ role: "assistant", content: reply });
    if (conversationHistory.length > 12) conversationHistory.splice(0, conversationHistory.length - 12);
}

chatSendBtn.addEventListener("click", handleSend);
chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleSend();
});
