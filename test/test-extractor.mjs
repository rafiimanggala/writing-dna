import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTRACTOR = join(__dirname, "..", "extractor.mjs");

function run(messages) {
  const result = execFileSync("node", [EXTRACTOR], {
    input: JSON.stringify(messages),
    encoding: "utf-8",
  });
  return JSON.parse(result);
}

describe("extractor", () => {
  it("formal Indonesian messages: formality > 70, language id", () => {
    const messages = [
      "Selamat pagi Pak, saya ingin menginformasikan bahwa laporan sudah selesai dikerjakan. Mohon untuk diperiksa kembali. Terima kasih.",
      "Dengan hormat, saya hendak menyampaikan bahwa proyek yang diminta sudah dalam tahap finalisasi. Kami akan mengirimkan hasilnya pada hari Senin. Terima kasih atas perhatiannya.",
      "Selamat siang Bu, saya ingin mengonfirmasi jadwal pertemuan untuk hari Rabu. Apakah pukul 10 pagi masih sesuai? Terima kasih.",
      "Dengan ini saya sampaikan bahwa dokumen yang diminta sudah saya lampirkan. Mohon ditinjau dan diberikan tanggapan. Terima kasih.",
      "Selamat sore Pak, saya ingin menyampaikan progress terkini. Semua tugas sudah diselesaikan sesuai dengan jadwal yang telah ditentukan. Salam.",
    ];
    const profile = run(messages);
    assert.ok(profile.formality.score > 70, `formality ${profile.formality.score} should be > 70`);
    assert.equal(profile.language.primary, "id");
  });

  it("casual English messages: formality < 40, language en", () => {
    const messages = [
      "hey can you check this out? i think it's broken lol",
      "yo just pushed the fix, let me know if it works",
      "hey yeah that's cool, i'll get it done by tomorrow",
      "sure thing, i'll send it over. cheers",
      "hey no worries, it's all good. just ping me when ready",
      "yeah basically i just refactored the whole thing, should be cleaner now",
    ];
    const profile = run(messages);
    assert.ok(profile.formality.score < 40, `formality ${profile.formality.score} should be < 40`);
    assert.equal(profile.language.primary, "en");
  });

  it("mixed language messages: language mixed, code_switching detected", () => {
    const messages = [
      "Hey, bisa tolong review PR yang ini? I think the logic should work tapi belum test edge case.",
      "Ok jadi untuk deployment kita pakai Docker, then push to staging dulu ya.",
      "Ini sudah di-fix ya, basically the issue was dengan query-nya. Let me know kalau ada masalah lain.",
      "Gw udah push ke branch feature, check it out. Yang perlu di-review itu service layer-nya.",
      "Sure, I'll handle the backend. Untuk frontend, kamu bisa mulai dari component yang ini dulu.",
    ];
    const profile = run(messages);
    assert.equal(profile.language.primary, "mixed");
    assert.notEqual(profile.language.code_switching, "none");
  });

  it("messages with emoji: frequency moderate or heavy", () => {
    const messages = [
      "Great work on the project! \u{1F389}\u{1F44D}",
      "Thanks so much for the help \u{1F64F}\u{2764}️",
      "Looks awesome! \u{1F525}\u{1F525}\u{1F525} Keep it up",
      "Happy Friday everyone! \u{1F973}\u{1F389}",
      "Love this design \u{1F60D}\u{1F44C} really clean",
    ];
    const profile = run(messages);
    assert.ok(
      profile.emoji.frequency === "moderate" || profile.emoji.frequency === "heavy",
      `emoji frequency "${profile.emoji.frequency}" should be moderate or heavy`
    );
    assert.ok(profile.emoji.common.length > 0, "should have common emoji");
  });

  it("short direct messages: avg_sentence_length < 10, directness blunt", () => {
    const messages = [
      "Fix the bug. Push it.",
      "Done. Check staging.",
      "Ship it now.",
      "Looks wrong. Revert.",
      "Deploy to prod. Now.",
      "Merge it. Close the PR.",
    ];
    const profile = run(messages);
    assert.ok(
      profile.structural.avg_sentence_length < 10,
      `avg sentence length ${profile.structural.avg_sentence_length} should be < 10`
    );
    assert.equal(profile.tone.directness, "blunt");
  });

  it("messages with consistent greeting: greeting_patterns extracted", () => {
    const messages = [
      "Hi James, here is the update on the project.",
      "Hi team, just a quick note about the timeline.",
      "Hi Sarah, I wanted to follow up on our conversation.",
      "Hi everyone, please review the attached document.",
      "Hi Mike, can we schedule a call for tomorrow?",
    ];
    const profile = run(messages);
    assert.ok(profile.formality.greeting_patterns.length > 0, "should extract greeting patterns");
    assert.ok(
      profile.formality.greeting_patterns.some((g) => g.toLowerCase() === "hi"),
      "should detect 'Hi' as greeting"
    );
  });

  it("messages with closing patterns: closing_patterns extracted", () => {
    const messages = [
      "Please review and let me know.\nThanks",
      "I will send the report by EOD.\nThanks",
      "Looking forward to hearing from you.\nCheers",
      "Let me know if you need anything else.\nThanks",
      "I have attached the files.\nThanks",
    ];
    const profile = run(messages);
    assert.ok(profile.formality.closing_patterns.length > 0, "should extract closing patterns");
    assert.ok(
      profile.formality.closing_patterns.some((c) => c.toLowerCase() === "thanks"),
      "should detect 'Thanks' as closing"
    );
  });

  it("detects contractions usage", () => {
    const messages = [
      "I'm going to fix this. It's not that hard.",
      "We'll get it done. Don't worry about it.",
      "They're already working on it. I've seen the progress.",
      "Can't do it today, but I'll handle it tomorrow.",
      "That's exactly what I was thinking. Let's do it.",
    ];
    const profile = run(messages);
    assert.equal(profile.lexical.contractions, true);
  });

  it("no contractions in formal text", () => {
    const messages = [
      "I would like to inform you that the report is ready.",
      "We shall proceed with the implementation as planned.",
      "It is important to note that deadlines must be met.",
      "I have completed the review and it appears satisfactory.",
      "We are pleased to confirm your registration.",
    ];
    const profile = run(messages);
    assert.equal(profile.lexical.contractions, false);
  });

  it("meta fields populated correctly", () => {
    const messages = [
      "Test message one.",
      "Test message two.",
      "Test message three.",
    ];
    const profile = run(messages);
    assert.equal(profile.meta.examples_analyzed, 3);
    assert.ok(profile.meta.extracted_at, "should have timestamp");
    assert.ok(profile.meta.confidence > 0, "confidence should be > 0");
    assert.ok(profile.meta.confidence <= 1, "confidence should be <= 1");
  });

  it("detects bullet list preference", () => {
    const messages = [
      "Here is what we need:\n- Fix the login bug\n- Update the docs\n- Deploy to staging",
      "Tasks for today:\n- Review PRs\n- Write tests\n- Update dependencies",
      "Please handle:\n- Database migration\n- API endpoint update",
      "Done:\n- Refactored auth\n- Added error handling",
      "Next steps:\n- QA testing\n- Client demo prep",
    ];
    const profile = run(messages);
    assert.equal(profile.structural.list_preference, "bullets");
  });
});
