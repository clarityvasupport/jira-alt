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

**Paste artifact note:** When pasting large heredocs into terminal, scrollback sometimes *displays* lines out of order (`EOFccent`, etc.). This is a **display artifact** — the file on disk is fine. Verify with `cat` or `wc -l` if uncertain. Do not assume corruption from scrollback alone.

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
