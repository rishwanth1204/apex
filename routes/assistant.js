const express = require("express");
const router = express.Router();

const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");
const { isNonEmptyString, badRequest } = require("../middleware/validation");

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2:3b";

function truncateList(list, max = 8) {
  return list.slice(0, max).map((item) => `${item.name} (${item.mastery}%)`);
}

function isStudyRelatedMessage(message) {
  const msg = String(message || "").toLowerCase();
  return /\bstudy|plan|schedule|routine|quiz|test|exam|revision|concept|subject|chapter|topic|session|score|mastery|learning|practice|syllabus|homework|assignment\b/.test(msg);
}

function buildLearnerPrompt({ message, subjects, concepts, weakConcepts, strongConcepts, stats, avgMastery }) {
  if (!isStudyRelatedMessage(message)) {
    return [
      `User question: ${message}`,
      "",
      "Instruction:",
      "- Answer the user directly as a general assistant.",
      "- Do not force study advice when the question is not about studying.",
      "- Keep the response concise and factual.",
      "",
      "Return plain text only.",
    ].join("\n");
  }

  const weakList = truncateList(weakConcepts).join(", ") || "none";
  const strongList = truncateList(strongConcepts).join(", ") || "none";

  return [
    `User message: ${message}`,
    "",
    "Learner context:",
    `- Subjects: ${subjects.length}`,
    `- Concepts: ${concepts.length}`,
    `- Avg mastery: ${avgMastery}%`,
    `- Total sessions: ${Number(stats?.total_sessions || 0)}`,
    `- Weak concepts: ${weakList}`,
    `- Strong concepts: ${strongList}`,
    "",
    "Reply with practical study guidance in plain text.",
  ].join("\n");
}

function buildSystemPrompt() {
  return [
    "You are a helpful assistant inside APEX Mastery Tracker.",
    "If the user asks a study-related question, act as a study coach using the provided learner context.",
    "If the user asks a general question, answer it directly and do not force study advice.",
    "Do not invent user progress data.",
    "Return plain text only.",
  ].join(" ");
}

function extractGeminiChunkText(eventJson) {
  const candidates = eventJson?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return "";
  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
}

async function streamGeminiText({ userPrompt, signal, onChunk }) {
  if (!GEMINI_API_KEY || typeof fetch !== "function") return false;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`;
  const body = {
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: { temperature: 0.4 },
  };

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    console.warn("Gemini stream request failed:", err.message);
    return false;
  }

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    console.warn("Gemini stream error:", response.status, errText.slice(0, 300));
    return false;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sentAny = false;
  let emittedText = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;

      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const eventJson = JSON.parse(payload);
        const text = extractGeminiChunkText(eventJson);
        if (text) {
          // Gemini stream chunks can be cumulative; emit only the new delta.
          let delta = text;
          if (text.startsWith(emittedText)) {
            delta = text.slice(emittedText.length);
            emittedText = text;
          } else {
            emittedText += text;
          }
          if (delta) {
            onChunk(delta);
            sentAny = true;
          }
        }
      } catch (_) {
        // Ignore non-JSON / partial event lines.
      }
    }
  }

  return sentAny;
}

async function streamOpenAICompatibleText({ userPrompt, signal, onChunk }) {
  if (!OPENAI_API_KEY || typeof fetch !== "function") return false;

  let response;
  try {
    response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        stream: true,
        temperature: 0.4,
        messages: [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: userPrompt },
        ],
      }),
      signal,
    });
  } catch (err) {
    console.warn("OpenAI-compatible stream request failed:", err.message);
    return false;
  }

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    console.warn("OpenAI-compatible stream error:", response.status, errText.slice(0, 300));
    return false;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sentAny = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const eventJson = JSON.parse(payload);
        const delta = eventJson?.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          onChunk(delta);
          sentAny = true;
        }
      } catch (_) {
        // Ignore non-JSON / partial event lines.
      }
    }
  }

  return sentAny;
}

async function streamOllamaText({ userPrompt, signal, onChunk }) {
  if (typeof fetch !== "function") return false;

  let response;
  try {
    response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt: `${buildSystemPrompt()}\n\n${userPrompt}`,
        stream: true,
        options: { temperature: 0.4 },
      }),
      signal,
    });
  } catch (err) {
    console.warn("Ollama stream request failed:", err.message);
    return false;
  }

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    console.warn("Ollama stream error:", response.status, errText.slice(0, 300));
    return false;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sentAny = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const eventJson = JSON.parse(trimmed);
        const text = eventJson?.response;
        if (typeof text === "string" && text) {
          onChunk(text);
          sentAny = true;
        }
      } catch (_) {
        // Ignore non-JSON / partial lines.
      }
    }
  }

  return sentAny;
}

async function streamLocalText({ text, signal, onChunk }) {
  const pieces = String(text || "").split(/(\s+)/).filter(Boolean);
  for (const piece of pieces) {
    if (signal?.aborted) break;
    onChunk(piece);
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
}

async function callExternalAssistant({ message, subjects, concepts, weakConcepts, strongConcepts, stats, avgMastery }) {
  if (!OPENAI_API_KEY || typeof fetch !== "function") return null;

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildLearnerPrompt({
    message,
    subjects,
    concepts,
    weakConcepts,
    strongConcepts,
    stats,
    avgMastery,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.4,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn("Assistant provider error:", response.status, errText.slice(0, 300));
      return null;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) return null;
    return content.trim();
  } catch (err) {
    console.warn("Assistant provider request failed:", err.message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildQuickPlan(weakConcepts, strongConcepts) {
  const weakNames = weakConcepts.slice(0, 3).map((c) => c.name);
  const strongNames = strongConcepts.slice(0, 2).map((c) => c.name);

  const weakLine = weakNames.length
    ? `Focus first on: ${weakNames.join(", ")}.`
    : "Focus first on one concept you feel least confident about.";

  const strongLine = strongNames.length
    ? `Use strengths (${strongNames.join(", ")}) for warm-up confidence.`
    : "Start with a quick warm-up concept, then move to your hard topic.";

  return [
    "Here is a simple 45-minute study plan:",
    "1. 5 min: Review last notes and set one goal.",
    `2. 20 min: Deep practice on weakest concept. ${weakLine}`,
    "3. 15 min: Solve mixed problems without notes.",
    `4. 5 min: Summarize mistakes and next step. ${strongLine}`,
  ].join("\n");
}

function buildQuiz(concepts) {
  const picks = concepts.slice(0, 5);
  if (!picks.length) {
    return [
      "I cannot generate a targeted quiz yet because you have no concepts.",
      "Create one subject and a few concepts first, then ask again.",
    ].join("\n");
  }

  const lines = ["Quick self-quiz (answer without looking at notes):"];
  picks.forEach((c, i) => {
    lines.push(`${i + 1}. Explain ${c.name} in your own words.`);
  });
  lines.push("Score yourself 0-100 after each answer and log one study session.");
  return lines.join("\n");
}

function buildLocalReply({ message, subjects, concepts, weakConcepts, strongConcepts, stats, avgMastery }) {
  const msg = message.toLowerCase();
  let reply;
  let suggestions;

  if (!isStudyRelatedMessage(message)) {
    reply = "I could not reach the AI model right now, so I cannot reliably answer this general question yet. Please try again in a moment.";
    suggestions = [
      "Try the same question again",
      "Ask a study-plan question",
      "Ask for a concept quiz",
    ];
    return { reply, suggestions };
  }

  if (/plan|schedule|routine|study/.test(msg)) {
    reply = buildQuickPlan(weakConcepts, strongConcepts);
    suggestions = [
      "Create a plan for this week",
      "What should I study today?",
      "How do I improve weak concepts fast?",
    ];
  } else if (/weak|struggl|improv|low|mastery/.test(msg)) {
    const weakest = weakConcepts.slice(0, 4);
    if (!weakest.length) {
      reply = "Great progress. You currently have no low-mastery concepts below 60%. Keep consistency and practice application questions.";
    } else {
      const names = weakest.map((c) => `${c.name} (${c.mastery}%)`).join(", ");
      reply = [
        `Your current weak concepts are: ${names}.`,
        "Recommendation:",
        "1. Do one focused session per weak concept.",
        "2. Use active recall first, then problem practice.",
        "3. Re-test within 24 hours to improve retention.",
      ].join("\n");
    }
    suggestions = [
      "Give me a 30-minute rescue session",
      "Generate a quiz for weak concepts",
      "How can I raise mastery to 80%?",
    ];
  } else if (/quiz|question|test/.test(msg)) {
    reply = buildQuiz(weakConcepts.length ? weakConcepts : concepts);
    suggestions = [
      "Create harder quiz questions",
      "Turn this into multiple choice",
      "How should I grade myself?",
    ];
  } else {
    reply = weakConcepts.length
      ? `Priority now: improve ${weakConcepts[0].name} (${weakConcepts[0].mastery}%).`
      : "Priority now: keep momentum by adding a new concept and logging one session.";
    suggestions = [
      "Make a study plan for me",
      "Generate a short quiz",
      "What should I do next?",
    ];
  }

  return { reply, suggestions };
}

router.post("/stream", requireAuth, async (req, res) => {
  try {
    const { message } = req.body || {};
    if (!isNonEmptyString(message, { min: 2, max: 2000 })) {
      return badRequest(res, "message must be 2-2000 characters");
    }

    const userId = req.user.id;
    const [subjects, stats] = await Promise.all([
      db.getSubjectsByUser(userId),
      db.getStats(userId),
    ]);
    const conceptsBySubject = await Promise.all(
      subjects.map((sub) => db.getConceptsBySubject(sub.id))
    );
    const concepts = conceptsBySubject.flat();
    const weakConcepts = [...concepts]
      .filter((c) => Number(c.mastery) < 60)
      .sort((a, b) => Number(a.mastery) - Number(b.mastery));
    const strongConcepts = [...concepts]
      .filter((c) => Number(c.mastery) >= 80)
      .sort((a, b) => Number(b.mastery) - Number(a.mastery));
    const avgMastery = concepts.length
      ? Math.round(concepts.reduce((sum, c) => sum + Number(c.mastery || 0), 0) / concepts.length)
      : 0;

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const controller = new AbortController();
    req.on("close", () => controller.abort());

    const prompt = buildLearnerPrompt({
      message,
      subjects,
      concepts,
      weakConcepts,
      strongConcepts,
      stats,
      avgMastery,
    });

    let streamed = await streamGeminiText({
      userPrompt: prompt,
      signal: controller.signal,
      onChunk: (chunk) => {
        res.write(chunk);
      },
    });

    if (!streamed) {
      streamed = await streamOpenAICompatibleText({
        userPrompt: prompt,
        signal: controller.signal,
        onChunk: (chunk) => {
          res.write(chunk);
        },
      });
    }

    if (!streamed) {
      streamed = await streamOllamaText({
        userPrompt: prompt,
        signal: controller.signal,
        onChunk: (chunk) => {
          res.write(chunk);
        },
      });
    }

    if (!streamed) {
      const local = buildLocalReply({ message, subjects, concepts, weakConcepts, strongConcepts, stats, avgMastery });
      await streamLocalText({
        text: local.reply,
        signal: controller.signal,
        onChunk: (chunk) => res.write(chunk),
      });
    }

    return res.end();
  } catch (err) {
    console.error("POST /assistant/stream error:", err);
    if (!res.headersSent) {
      return res.status(500).json({ error: "Failed to stream assistant response" });
    }
    res.end();
  }
});

router.post("/chat", requireAuth, async (req, res) => {
  try {
    const { message } = req.body || {};
    if (!isNonEmptyString(message, { min: 2, max: 2000 })) {
      return badRequest(res, "message must be 2-2000 characters");
    }

    const userId = req.user.id;
    const [subjects, stats] = await Promise.all([
      db.getSubjectsByUser(userId),
      db.getStats(userId),
    ]);

    const conceptsBySubject = await Promise.all(
      subjects.map((sub) => db.getConceptsBySubject(sub.id))
    );
    const concepts = conceptsBySubject.flat();

    const weakConcepts = [...concepts]
      .filter((c) => Number(c.mastery) < 60)
      .sort((a, b) => Number(a.mastery) - Number(b.mastery));

    const strongConcepts = [...concepts]
      .filter((c) => Number(c.mastery) >= 80)
      .sort((a, b) => Number(b.mastery) - Number(a.mastery));

    const totalConcepts = concepts.length;
    const avgMastery = totalConcepts
      ? Math.round(concepts.reduce((sum, c) => sum + Number(c.mastery || 0), 0) / totalConcepts)
      : 0;

    const providerReply = await callExternalAssistant({
      message,
      subjects,
      concepts,
      weakConcepts,
      strongConcepts,
      stats,
      avgMastery,
    });

    if (providerReply) {
      return res.json({
        reply: providerReply,
        suggestions: [
          "Make a study plan for this week",
          "Generate a quiz from weak concepts",
          "Give me a 30-minute focused session",
        ],
        summary: {
          subjects: subjects.length,
          concepts: totalConcepts,
          avgMastery,
          weakConcepts: weakConcepts.length,
        },
        provider: "openai",
      });
    }

    const local = buildLocalReply({ message, subjects, concepts, weakConcepts, strongConcepts, stats, avgMastery });
    const reply = local.reply;
    const suggestions = local.suggestions;

    res.json({
      reply,
      suggestions,
      summary: {
        subjects: subjects.length,
        concepts: totalConcepts,
        avgMastery,
        weakConcepts: weakConcepts.length,
      },
      provider: "local",
    });
  } catch (err) {
    console.error("POST /assistant/chat error:", err);
    res.status(500).json({ error: "Failed to generate assistant response" });
  }
});

module.exports = router;
module.exports.callExternalAssistant = callExternalAssistant;
