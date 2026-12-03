# Corbie packs

The packs are ready-made Corbie machines that a project adds with `corbie add`. This file gives the packs' own words; Corbie's words are in Corbie's `GLOSSARY.md` and mean the same here.

## Language

**Pack**:
One directory of this repository, which `corbie add` writes into a project's `.packs/`.

**Service**:
Telegram, Slack, GitLab or Jira, and its directory `<bot>/<service>/` in a project.
_Avoid_: bridge

**Message**:
The one mapping a **listener** gives for anything said in a **service**, the same from every service.

**Listener**:
The statechart of a **pack** that translates between one **service** and the **message** mapping.

**Router**:
A singleton statechart of the project's that runs a **listener** as a child and says where each **message** goes.

**Conversation**:
The project's own keyed statechart `conversation.yaml`: one run for each person in each thread.

**Lookup**:
The machine `people/find`, which gives a person's **scopes** from `people/scopes.yaml`.

**Scope**:
A name `people/scopes.yaml` gives a person.

**Question**:
A run of the bot's placed `chat/ask`, which asks a person in a **service** and waits for the answer.

**Approval**:
The **pack**'s machine that holds a job until a person answers a **question** about it.
