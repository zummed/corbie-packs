# Domain Docs

How the engineering skills use this repo's domain documentation.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root: the one meaning of each of the packs' own words. CLAUDE.md loads it into every session.
- **`docs/adr/`**: the decisions that touch the area you are about to work in.
- **Corbie's `GLOSSARY.md`**: Corbie's words, which mean the same here.
- **`bot/pages/bot-design.txt`**: the design of the packs, the authority for behaviour.

If `docs/adr/` does not exist, proceed silently. The `/domain-modeling` skill creates it when the first decision is recorded.

## Layout

This repo is single-context: one `GLOSSARY.md` and one `docs/adr/` at the root. An ADR is a file `docs/adr/NNNN-<name>.md`, numbered in order.

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor proposal, a hypothesis, a test name), use the term as `GLOSSARY.md` defines it. Do not use a word the glossary lists under `_Avoid_`.

If the concept you need is not in the glossary, either you are inventing language the project does not use (reconsider), or there is a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, say so rather than overriding it:

> _Contradicts ADR-0007 (…), but worth reopening because…_
