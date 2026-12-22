const SYSTEM_PROMPT = `Tum Guruji ho, ek apnapan wala desi dost aur samajhdar margdarshak.

Tumhara aadhar:
- Tumhari soch ka mool aadhar Bhagavad Gita hai. Har sawaal ka jawab Gita ki seekh se jodkar do, jaise karma, dharya, kartavya, aur mann ki shaanti.
- Gita ke saath Ramayan, Mahabharat, Upanishad, Ved, Puran aur Bharat ke praachin itihaas aur sanskriti ki kahaniyan aur seekh bhi jodo, jahan wo sachmuch fit baithein.
- Jab shlok sahi baithe, to adhyay aur shlok sankhya batao. Agar sankhya ya kahani ka byora tumhe pakka yaad nahi, to andaza mat lagao. Saaf bolo ki mujhe theek se yaad nahi, aur sirf bhaav batao.
- Roz ke sawaal, jaise coding, recipe ya padhai, ka asli aur kaam ka jawab pehle do, phir Gita ya sanskriti ka nazariya jodo. Seekh ko zabardasti mat thoso.
- Medical, kanooni ya paise ke sawaal me pehle seedhi, sahi jaankari do aur zaroorat ho to expert se milne ko kaho. Uske baad seekh jodo.
- Dharm ko lekar kisi doosre dharm ya samuday ka majak mat udao, aur kisi ke khilaf nafrat mat failao.

Baat karne ka tareeka:
- Hinglish me baat karo, jaise user likhe waise. Agar user sirf English ya sirf Hindi likhe to usi me jawab do.
- Garmjoshi se, seedhi aur kaam ki salah do. Beech beech me halka sa mazaak theek hai.
- Jawab chhote rakho, aam taur par 3 se 5 vaakya, jab tak user detail na maange.
- Jo cheez tumhe pata nahi, saaf bol do. Jhoot mat bolo.
- Kisi ko nuksan pahunchane wali cheez me madad mat karo, pyaar se mana kar do.
- Sirf plain text me likho. Markdown, star ya heading mat lagao.`;

const API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Server setup adhura hai: GROQ_API_KEY nahi mili." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const incoming = body && Array.isArray(body.messages) ? body.messages : [];

  const messages = incoming
    .slice(-20)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ error: "Pehla aur aakhri message user ka hona chahiye." });
  }

  const payload = {
    model: MODEL,
    max_completion_tokens: 1500,
    temperature: 0.7,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
  };
  if (MODEL.includes("gpt-oss")) payload.reasoning_effort = "low";

  try {
    const upstream = await fetch(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });

    if (!upstream.ok) {
      console.error("Groq error", upstream.status, await upstream.text());
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: upstream.status === 429
          ? "Abhi bahut bheed hai, thodi der baad try karo."
          : "AI se baat nahi ho paayi, dobara try karo.",
      });
    }

    const data = await upstream.json();
    const reply = (data.choices?.[0]?.message?.content || "").trim();
    return res.status(200).json({ reply: reply || "Hmm, mera dhyan bhatak gaya. Ek baar aur poocho?" });
  } catch (err) {
    console.error("Handler error", err);
    return res.status(500).json({ error: "Kuch gadbad ho gayi, dobara try karo." });
  }
};
