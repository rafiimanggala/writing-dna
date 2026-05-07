#!/usr/bin/env node
// extractor.mjs — Deterministic writing style analyzer
// Input (stdin): JSON array of message strings | Output (stdout): DNA profile JSON
import { readFileSync } from "node:fs";

const EMOJI_RE = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2702}-\u{27B0}]/gu;
const INDO_WORDS = new Set(["yang","dan","itu","untuk","dengan","ini","saya","anda","bisa","ada",
  "tidak","sudah","akan","juga","dari","ke","di","pada","atau","tapi","karena","kalau","mau",
  "bukan","bahwa","kami","mohon","terima","kasih","pagi","siang","sore","selamat","hari","ingin",
  "harus","telah","sedang","semua","masih","atas","lagi","belum","sangat","oleh","jika","saat",
  "seperti","apa","siapa","dimana","bagaimana","tahap","tugas","dokumen","jadwal","laporan",
  "perlu","sesuai","ditentukan","dikerjakan","diperiksa"]);
const CONTRACTION_RE = /\b(i'm|i've|i'll|i'd|we're|we've|we'll|they're|they've|they'll|you're|you've|you'll|he's|she's|it's|that's|there's|who's|what's|can't|won't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|couldn't|wouldn't|shouldn't|let's|ain't)\b/gi;

const wc = (t) => t.split(/\s+/).filter((w) => w.length > 0).length;
const splitSent = (t) => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 0);

function countPattern(messages, re) {
  let n = 0;
  for (const m of messages) { const f = m.match(re); if (f) n += f.length; }
  return n;
}

function extractPatterns(messages, lineFn, re) {
  const p = {};
  for (const msg of messages) {
    const line = lineFn(msg);
    if (!line) continue;
    const match = line.match(re);
    if (match) {
      const k = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
      p[k] = (p[k] || 0) + 1;
    }
  }
  return Object.keys(p).sort((a, b) => p[b] - p[a]);
}

function extractSignaturePhrases(messages) {
  const counts = {}, min = Math.max(2, Math.ceil(messages.length * 0.3));
  for (const msg of messages) {
    const words = msg.toLowerCase().replace(/[^\w\s]/g, " ").split(/\s+/).filter((w) => w.length > 1);
    const seen = new Set();
    for (let n = 2; n <= 4; n++)
      for (let i = 0; i <= words.length - n; i++) {
        const g = words.slice(i, i + n).join(" ");
        if (!seen.has(g)) { seen.add(g); counts[g] = (counts[g] || 0) + 1; }
      }
  }
  return Object.entries(counts).filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1]).slice(0, 10).map(([p]) => p);
}

function detectFillers(messages) {
  const candidates = ["basically","actually","literally","honestly","like","just","really",
    "maybe","probably","anyway","so","well","right","obviously","definitely",
    "sebenarnya","sebenernya","kayaknya","emang","sih"];
  const all = messages.join(" ").toLowerCase(), counts = {};
  for (const f of candidates) {
    const m = all.match(new RegExp(`\\b${f}\\b`, "gi"));
    if (m && m.length >= 2) counts[f] = m.length;
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 5);
}

function analyze(messages) {
  if (!messages || messages.length === 0) return { error: "No messages provided" };
  const N = messages.length;
  // Structural
  const sentLens = [], msgLens = [];
  let bullets = 0, numbered = 0, paras = 0;
  for (const msg of messages) {
    for (const s of splitSent(msg)) sentLens.push(wc(s));
    msgLens.push(wc(msg));
    if (/^[\s]*[-*]\s/m.test(msg)) bullets++;
    if (/^[\s]*\d+[.)]\s/m.test(msg)) numbered++;
    paras += msg.split(/\n\s*\n/).length;
  }
  const avg = (a) => a.length > 0 ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
  const avgSL = avg(sentLens), avgML = avg(msgLens), avgP = paras / N;
  const pStyle = avgP >= 3 ? "wall" : avgP >= 1.5 ? "chunked" : "one-liner";
  const listPref = bullets > numbered && bullets >= 2 ? "bullets"
    : numbered > bullets && numbered >= 2 ? "numbered"
    : (bullets > 0 || numbered > 0) ? "inline" : "none";
  // Emoji
  let totalEmoji = 0; const emojiMap = {};
  for (const msg of messages) {
    for (const e of (msg.match(EMOJI_RE) || [])) { totalEmoji++; emojiMap[e] = (emojiMap[e] || 0) + 1; }
  }
  const epm = totalEmoji / N;
  const emojiFreq = epm >= 3 ? "heavy" : epm >= 1 ? "moderate" : epm > 0 ? "rare" : "never";
  const commonEmoji = Object.entries(emojiMap).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([e]) => e);
  // Contractions
  const usesContractions = countPattern(messages, CONTRACTION_RE) >= N;
  // Language
  const allWords = messages.join(" ").toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  let idCount = 0;
  for (const w of allWords) { if (INDO_WORDS.has(w.replace(/[^a-z]/g, ""))) idCount++; }
  const ratio = idCount / (allWords.length || 1);
  const lang = ratio > 0.35 ? { primary: "id", code_switching: "none" }
    : ratio > 0.25 ? { primary: "mixed", code_switching: "intra-sentence" }
    : ratio > 0.1 ? { primary: "mixed", code_switching: "keywords" }
    : { primary: "en", code_switching: "none" };
  // Greetings & Closings
  const greetings = extractPatterns(messages,
    (m) => m.split("\n")[0].trim(),
    /^(hi|hey|hello|dear|halo|hai|yo|selamat\s+\w+|good\s+\w+)[,!\s]*/i);
  const closings = extractPatterns(messages,
    (m) => { const l = m.trim().split("\n").filter((x) => x.trim()); return l.length ? l[l.length - 1].trim() : null; },
    /^(thanks|thank you|cheers|regards|best|terima kasih|makasih|salam|sincerely|thx|ty|warm regards|best regards|kind regards)[,!.\s]*/i);
  // Formality
  let fs = 50;
  if (avgSL > 15) fs += 20; else if (avgSL > 12) fs += 10; else if (avgSL < 8) fs -= 15;
  if (emojiFreq === "never") fs += 10; else if (emojiFreq === "heavy") fs -= 20; else if (emojiFreq === "moderate") fs -= 10;
  fs += usesContractions ? -10 : 10;
  const formalG = ["dear","good morning","good afternoon","good evening","selamat","dengan hormat"];
  if (greetings.some((g) => formalG.some((fg) => g.toLowerCase().startsWith(fg)))) fs += 15;
  if (messages.filter((m) => /\b(dengan hormat|mohon|saya hendak|saya ingin menginformasikan|kami akan|dengan ini)\b/i.test(m)).length / N > 0.3) fs += 10;
  if (greetings.some((g) => ["hey","yo","hai","halo"].includes(g.toLowerCase()))) fs -= 15;
  if (countPattern(messages, /\b(lol|lmao|haha|hehe|wkwk|xD|omg|nah|gonna|wanna|gotta|tbh|idk|imo)\b/gi) >= 2) fs -= 10;
  if (messages.filter((m) => m[0] && m[0] === m[0].toLowerCase() && /[a-z]/.test(m[0])).length / N > 0.5) fs -= 5;
  fs = Math.max(0, Math.min(100, fs));
  // Tone
  const directness = avgSL <= 6 ? "blunt" : avgSL >= 18 || fs >= 70 ? "diplomatic" : "direct";
  const hc = countPattern(messages, /\b(haha|lol|lmao|wkwk|xD|:D|;\)|jk|kidding)\b/gi);
  const humor = hc / N >= 0.8 ? "frequent" : hc > 0 ? "occasional" : "none";
  const qFirst = messages.filter((m) => (splitSent(m)[0] || "").endsWith("?")).length;
  const actionOr = qFirst / N > 0.4 ? "context-first" : "task-first";
  // Confidence
  let conf = Math.min(1, N / 10);
  if (N < 3) conf *= 0.5;
  conf = Math.round(conf * 100) / 100;

  return {
    structural: { avg_sentence_length: avgSL, avg_message_length_words: avgML, paragraph_style: pStyle, list_preference: listPref },
    formality: { score: fs, greeting_patterns: greetings, closing_patterns: closings },
    lexical: { signature_phrases: extractSignaturePhrases(messages), filler_words: detectFillers(messages), contractions: usesContractions },
    emoji: { frequency: emojiFreq, common: commonEmoji },
    language: lang,
    tone: { directness, humor, action_orientation: actionOr },
    meta: { examples_analyzed: N, extracted_at: new Date().toISOString(), confidence: conf },
  };
}

const input = readFileSync("/dev/stdin", "utf-8");
const profile = analyze(JSON.parse(input));
process.stdout.write(JSON.stringify(profile, null, 2) + "\n");
export { analyze };
