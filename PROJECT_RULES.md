# Project Rules

## 1. File Freshness
- If we are doing a surgical edit on a file, check the conversation context.
- If the file state is unknown or stale, ask for a fresh `cat` of the file before providing an edit.

## 2. Edit Method

Choose method by change type:

| Change type | Method |
|---|---|
| New file, any size | Terminal heredoc: `cat > file << 'EOF' ... EOF` |
| Single-line change, unique match | Terminal `sed -i 's/old/new/' file` |
| Single-line change, multiple intended | Terminal `sed -i 's/old/new/g' file` |
| Multi-line block change | Editor (Find/Replace anchors, §3) |
| Full file replace, >100 lines | Editor |
| Full file replace, ≤100 lines | Terminal heredoc |

**Terminal `sed` escaping rules:**
- `/` → `\/` (delimiter)
- `.` → `\.` (literal, when needed)
- `&` → `\&` (matched-text placeholder)
- `[` `]` → `\[` `\]`
- Never use `sed` for multi-line blocks — use editor

**Paste artifact note:** Two distinct failure modes when pasting:
- **Display-only** (`EOFccent`, reversed lines in scrollback) — file on disk is fine. Verify with `cat` or `wc -l`.
- **Content corruption** (truncated heredoc, cut multi-line `printf`, mangled `git commit -m`) — file on disk is wrong. Session evidence: 4+ corruptions.

**Rule:** Never trust paste for multi-line command strings. Use single-line `sed -i` for edits, `printf '%s\n' 'line' ... > /tmp/file` for message files (verify with `cat /tmp/file`), and always verify the result — file content or `git log -1 --format=%B`.

## 3. Surgical Edit Format

When instructing the user to edit directly in the editor, always provide:
- **Find (Exact Code)**: The exact string/block to search for.
- **Replace With (Exact Code)**: The new code, including the "Find" code so the user can do a single Ctrl+V.

## 4. Collaboration Loop

Every step follows:

1. **Assistant** provides copy-pasteable terminal code block
2. **User** pastes into Codespaces terminal, runs it
3. **User** pastes terminal output back
4. **Assistant** verifies against expected, then moves to next step

Assistant **never** assumes prior commands succeeded — always waits for pasted output.

## 5. Verification Convention

After any edit (terminal or editor):
- `cat <file>` (or `head`/`tail`) to confirm content
- `npm run build` if TS changed
- `npm run test:run` if logic changed
- `git status --short` to confirm expected files touched

Assistant waits for verification output before proceeding.

## 6. Milestone Updates

- Every completed milestone → update `README.md` (§7)
- Commit once per milestone with a descriptive message, not per-step

## 7. README State

- `README.md` must always reflect: What is done, where we are right now, and what is upcoming.

## 8. Verification Gate

Every milestone passes all three before "done":

| Check | Command | Catches |
|---|---|---|
| Types | `npx tsc -b 2>&1 \| head -20` | Type errors, missing imports |
| Lint | `npm run lint 2>&1 \| head -20` | TDZ, unused vars, hooks rules (`react-hooks/immutability` catches setState-before-declare that tsc misses) |
| Manual | curl + browser (§9) | Logic, integration, UX |

`tsc` alone is insufficient — session evidence: `loadContacts` referencing `setContacts` before its `useState` declaration passed tsc, failed lint.

## 9. Smoke Test Pattern

| Scope | Test |
|---|---|
| Backend only | `curl` with cookie jar `/tmp/c.txt` — one login, reuse jar |
| Frontend only | Browser test with named sample data |
| Full-stack | Both, backend first |

- Provide concrete sample data in test instructions (names, values, expected results) — no "type something" steps.
- Every curl block is self-contained: login + action + verification in one paste.
- No `<id>` placeholders — bash treats `<` as redirection. Use `JID=$(...)`, then `"$JID"`.
- Extract JSON ids with `grep -o '"id":[0-9]*' | head -1 | cut -d: -f2` — not greedy `sed 's/.*"id":\([0-9]*\).*/\1/'` (matches last id, not first).

## 10. Commit Sequence

Per milestone:

1. `sed -i '/<anchor>/a - [x] **Phase N:** ...' README.md`
2. `grep -n "Phase N" README.md` — confirm one match
3. `printf '%s\n' 'subject' '' 'body line 1' 'body line 2' > /tmp/msg.txt`
4. `cat /tmp/msg.txt` — verify not truncated
5. `git add <files>`
6. `git commit -F /tmp/msg.txt`
7. `git log -1 --format=%B` — verify body if it matters
8. `git status` — confirm clean tree

**Never** `git commit -m "multi\nline"` — multi-line strings truncate on paste.

### 10.1 Push Cadence

Commits accumulate **locally** — never auto-push.

Push when **any** of these is true:
- **4–6 commits** since last push (whichever is sooner), OR
- A **logical milestone closes** (feature set complete, ready for review/deploy), OR
- Explicit user request.

**Never** bundle `git push` into a commit block. It is always a separate, explicitly-confirmed step:

```bash
# after 4-6 commits or milestone close
git status            # confirm how many ahead
git log --oneline origin/main..HEAD   # show what will push
git push origin main

Before every edit — even "unchanged" files — verify anchors:
- `grep -n "pattern" file` — exact match count
- `sed -n 'START,ENDp' file` — view block
- `wc -l file` — confirm size

Session evidence: anchors drifted 3+ times (new state blocks, function reorders to fix lint). If grep returns zero matches, ask for fresh `cat` — do not proceed.
