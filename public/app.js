(() => {
  const chat = document.getElementById("chat");
  const form = document.getElementById("form");
  const input = document.getElementById("input");
  const sendBtn = document.getElementById("sendBtn");
  const micBtn = document.getElementById("micBtn");
  const speakToggle = document.getElementById("speakToggle");
  const langSelect = document.getElementById("langSelect");
  const clearBtn = document.getElementById("clearBtn");

  const GREETING = "Namaste! Main Guruji hoon. Bolo, kya poochna hai?";
  const KEY = "guruji_history_v1";

  let history = load();
  let busy = false;
  let chatId = 0; // badalta hai jab chat clear hota hai

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(history.slice(-40))); } catch {}
  }
  function addMsg(role, text, extra) {
    const wrap = document.createElement("div");
    wrap.className = "msg " + role + (extra ? " " + extra : "");
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    wrap.appendChild(bubble);
    chat.appendChild(wrap);
    chat.scrollTop = chat.scrollHeight;
    return { wrap, bubble };
  }

  history.forEach((m) => addMsg(m.role === "user" ? "user" : "bot", m.content));

  // ---------- awaaz me jawab ----------
  const canSpeak = "speechSynthesis" in window;
  let voices = [];
  if (canSpeak) {
    voices = speechSynthesis.getVoices();
    speechSynthesis.onvoiceschanged = () => { voices = speechSynthesis.getVoices(); };
  }
  function speak(text) {
    if (!canSpeak || !speakToggle.checked) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const hindi = /[\u0900-\u097F]/.test(text);
    const lang = hindi ? "hi" : "en-IN";
    const v = voices.find((x) => x.lang.startsWith("hi") && /madhur|prabhat|male/i.test(x.name)) ||
              voices.find((x) => x.lang.startsWith("en-IN") && /prabhat|ravi|male/i.test(x.name)) ||
              voices.find((x) => x.lang.startsWith(lang) && /natural|online/i.test(x.name)) ||
              voices.find((x) => x.lang.startsWith(lang)) ||
              voices.find((x) => x.lang.startsWith("hi") && /natural|online/i.test(x.name)) ||
              voices.find((x) => x.lang.startsWith("hi")) ||
              voices.find((x) => x.lang.startsWith("en"));
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }
  speakToggle.addEventListener("change", () => {
    if (!speakToggle.checked && canSpeak) speechSynthesis.cancel();
  });

  // ---------- bol kar poochho ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recog = null;
  let listening = false;

  if (!SR) {
    micBtn.disabled = true;
    micBtn.title = "Is browser me mic kaam nahi karta, Chrome ya Edge try karo";
    micBtn.style.opacity = 0.4;
  } else {
    micBtn.addEventListener("click", () => {
      if (listening) { recog.stop(); return; }
      if (canSpeak) speechSynthesis.cancel();
      recog = new SR();
      recog.lang = langSelect.value;
      recog.interimResults = true;

      recog.onstart = () => { listening = true; micBtn.classList.add("active"); };
      recog.onresult = (e) => {
        let t = "";
        for (const r of e.results) t += r[0].transcript;
        input.value = t;
        if (e.results[e.results.length - 1].isFinal) setTimeout(() => form.requestSubmit(), 150);
      };
      recog.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          addMsg("bot", "Mic ki permission band hai. Address bar me mic ko Allow karo.", "error");
        }
      };
      recog.onend = () => { listening = false; micBtn.classList.remove("active"); };
      try { recog.start(); } catch {}
    });
  }

  // ---------- bhejna ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;

    busy = true;
    sendBtn.disabled = true;
    input.value = "";
    if (recog && listening) recog.stop();
    if (canSpeak) speechSynthesis.cancel();

    const myChat = chatId;
    addMsg("user", text);
    history.push({ role: "user", content: text });
    save();

    const pending = addMsg("bot", "", "typing");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request fail ho gayi (" + res.status + ")");

      // agar beech me chat clear ho gayi to purana jawab ignore karo
      if (myChat !== chatId) return;

      pending.wrap.classList.remove("typing");
      pending.bubble.textContent = data.reply;
      chat.scrollTop = chat.scrollHeight;
      history.push({ role: "assistant", content: data.reply });
      save();
      speak(data.reply);
    } catch (err) {
      if (myChat !== chatId) return;
      pending.wrap.classList.remove("typing");
      pending.wrap.classList.add("error");
      pending.bubble.textContent = "Maaf karna, " + err.message;
      history.pop(); // fail hua sawaal history se hatao
      save();
    } finally {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  });

  clearBtn.addEventListener("click", () => {
    chatId++;
    history = [];
    save();
    chat.innerHTML = "";
    addMsg("bot", GREETING);
    if (canSpeak) speechSynthesis.cancel();
    busy = false;
    sendBtn.disabled = false;
  });
})();
