---
name: writing-dna
description: Learn and apply your personal writing style per recipient/context. Generates messages that sound like you, not a template.
trigger: /write
---

# Writing DNA

Learn the user's writing style from real messages and generate new messages that match their voice per recipient/context. All style data stays local.

## Directory Layout

```
~/.claude/skills/writing-dna/
  SKILL.md           — this file
  extractor.mjs      — deterministic style analyzer (no LLM)
  contacts.json      — recipient registry
  profiles/          — DNA profiles per context (JSON)
  examples/          — raw message examples per context
  corrections/       — correction log (JSONL)
  test/              — tests
```

## Commands

### `/write <recipient> <topic>` — Generate a message

Steps:
1. Read `~/.claude/skills/writing-dna/contacts.json`.
2. Look up `<recipient>` (case-insensitive key match). If not found, ask the user which context to use: `formal`, `client-professional`, `casual`, or another existing profile name.
3. Determine the context name from the contact's `context` field (or user selection).
4. Read the DNA profile from `~/.claude/skills/writing-dna/profiles/<context>.json`. If the profile does not exist, tell the user to run `/dna analyze <context>` first and stop.
5. Read up to 5 most recent example files from `~/.claude/skills/writing-dna/examples/<context>/` (sorted by filename descending).
6. Read up to 5 most recent entries from `~/.claude/skills/writing-dna/corrections/log.jsonl` where `context` matches.
7. Assemble a generation prompt using:
   - The DNA profile fields as hard constraints (sentence length, formality, greeting/closing patterns, emoji usage, language, tone).
   - The example messages as few-shot references (prefix each with "Example of my style:").
   - The correction entries as "Do NOT / Instead" rules (e.g., "I changed 'Dear X' to 'Hey X' -- always use casual greetings").
   - The contact's language preference (if set).
   - The user's topic/intent.
8. Generate the message using Claude (yourself). Match the DNA constraints strictly.
9. Present the draft to the user. Ask: "Edit this or approve?"
10. If the user provides an edited version, compute the diff and append a correction entry to `~/.claude/skills/writing-dna/corrections/log.jsonl` with format:
    ```json
    {"context":"<context>","timestamp":"<ISO>","draft":"<original>","corrected":"<user version>","diff_summary":"<what changed>"}
    ```

### `/write reply <paste-thread>` — Generate a reply

Steps:
1. The user pastes or provides a conversation thread.
2. Analyze the thread to identify: the other party's name, the topic, and the tone of the conversation.
3. Look up the other party in `contacts.json`. If not found, ask the user which context to use.
4. Follow steps 4-10 from the `/write` flow above, but additionally:
   - Include the thread as context in the generation prompt.
   - Match the conversational flow (reply to their points, maintain topic continuity).
   - Keep the user's style, NOT the other party's style.

### `/dna analyze <context-name>` — Build a style profile

Steps:
1. Ask the user to paste 5 or more example messages that represent their style in the given context. Messages should be separated by `---` on its own line.
2. Split the input on `---` lines to get individual messages. Trim whitespace. Filter out empty entries.
3. If fewer than 5 messages, warn the user that accuracy improves with more examples but proceed.
4. Save each message as a separate file in `~/.claude/skills/writing-dna/examples/<context-name>/` with filenames like `001.txt`, `002.txt`, etc. (zero-padded, appending after any existing files).
5. Write ALL messages as a JSON array to a temporary file, then run:
   ```
   node ~/.claude/skills/writing-dna/extractor.mjs < temp_file.json
   ```
6. Parse the JSON output and save it to `~/.claude/skills/writing-dna/profiles/<context-name>.json`.
7. Report a summary to the user:
   - Formality score
   - Language detected
   - Tone (directness, humor)
   - Emoji frequency
   - Signature phrases found
   - Number of examples analyzed
   - Confidence score

### `/dna profile [context-name]` — Show DNA profile(s)

Steps:
1. If `context-name` is provided, read and display `~/.claude/skills/writing-dna/profiles/<context-name>.json`.
2. If no argument, list all `.json` files in `~/.claude/skills/writing-dna/profiles/` and display a summary table:
   | Context | Formality | Language | Directness | Emoji | Examples | Confidence |
3. If no profiles exist, tell the user to run `/dna analyze` first.

### `/dna add-contact <name> <context> [language]` — Register a contact

Steps:
1. Read `~/.claude/skills/writing-dna/contacts.json`.
2. Add or update the contact:
   ```json
   {
     "<name-lowercase>": {
       "name": "<Name>",
       "context": "<context>",
       "language": "<language or 'auto'>",
       "notes": ""
     }
   }
   ```
3. Write back to `contacts.json`.
4. Confirm: "Contact <Name> registered with context <context>."
5. If the profile for `<context>` does not exist yet, suggest running `/dna analyze <context>`.

### `/dna contacts` — List all contacts

Steps:
1. Read `~/.claude/skills/writing-dna/contacts.json`.
2. If empty, say "No contacts registered. Use `/dna add-contact` to add one."
3. Otherwise display a table:
   | Name | Context | Language | Notes |

### `/dna correct` — Log a correction

Steps:
1. Ask the user to paste two things:
   - The AI-generated draft (label: "DRAFT:")
   - Their corrected version (label: "CORRECTED:")
2. Identify which context this belongs to (ask if ambiguous).
3. Compare the two versions. Summarize the differences:
   - What was removed?
   - What was added?
   - What was rephrased?
4. Append to `~/.claude/skills/writing-dna/corrections/log.jsonl`:
   ```json
   {"context":"<context>","timestamp":"<ISO>","draft":"<draft>","corrected":"<corrected>","diff_summary":"<summary>"}
   ```
5. Report what was learned: "Logged: you prefer X over Y in <context> context."

## Profile Schema Reference

The DNA profile JSON structure (output of `extractor.mjs`):

```json
{
  "structural": {
    "avg_sentence_length": 8,
    "avg_message_length_words": 45,
    "paragraph_style": "chunked",
    "list_preference": "none"
  },
  "formality": {
    "score": 35,
    "greeting_patterns": ["Hey", "Hi"],
    "closing_patterns": ["Thanks", "Cheers"]
  },
  "lexical": {
    "signature_phrases": ["let me know", "sounds good"],
    "filler_words": ["basically", "actually"],
    "contractions": true
  },
  "emoji": {
    "frequency": "rare",
    "common": []
  },
  "language": {
    "primary": "en",
    "code_switching": "none"
  },
  "tone": {
    "directness": "direct",
    "humor": "occasional",
    "action_orientation": "task-first"
  },
  "meta": {
    "examples_analyzed": 7,
    "extracted_at": "2026-05-08T10:00:00.000Z",
    "confidence": 0.75
  }
}
```

## Generation Guidelines

When generating a message using a DNA profile:

1. **Sentence length**: Match `avg_sentence_length` within +/- 3 words.
2. **Formality**: If score < 30, be very casual. 30-60 is neutral. > 60 is formal.
3. **Greetings/Closings**: Use one of the extracted patterns. Do not invent new ones.
4. **Contractions**: If `contractions: true`, always use contractions. If false, never.
5. **Emoji**: Match the frequency. If "never", do not use any emoji.
6. **Language**: Write in the detected primary language. If "mixed", use code-switching at the detected level.
7. **Directness**: "blunt" = no hedging, short. "diplomatic" = soften requests.
8. **Signature phrases**: Naturally incorporate 1-2 of the user's signature phrases.
9. **Corrections override everything**: If a correction says "don't use X", that takes priority over the profile.
10. **Do NOT add your own style**: No "I hope this email finds you well", no corporate filler unless the profile explicitly shows it.
