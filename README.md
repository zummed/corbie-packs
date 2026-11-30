# Corbie packs

These packs are ready-made [Corbie](https://github.com/zummed/corbie) machines for a bot that answers people on Telegram, Slack, GitLab issues and Jira issues, with agents, toolkits and approvals. Each pack is a directory of this repository. `corbie add` writes a pack into a project's `.packs/`, Corbie runs its machines, and the project's own files say where each message goes, who someone is, and what each agent can do.

| Pack | What it holds |
|---|---|
| `bot` | the conversation, the lookup, the approval and the question it asks |
| `slack`, `telegram`, `gitlab`, `jira` | a service's listener and calls |
| `shared` | scripts the others use; `corbie add` writes it with them |
| `builder` | machines that list, read and change the files of a tree, and give a page of the manual |

## Start

Install [Corbie](https://github.com/zummed/corbie). Make a project with the pack `bot` and a service's pack, naming the bot, and read its page:

```sh
corbie init --ceiling all
mkdir my-bot && cd my-bot
corbie add github.com/zummed/corbie-packs/bot github.com/zummed/corbie-packs/slack --set BOT=grouse
less .packs/bot/pages/bot-project.txt
```

`corbie add` writes two pages into the project:

| Page | What it gives |
|---|---|
| `.packs/bot/pages/bot-project.txt` | making a project, what to run after a change, the common changes, and what a model does |
| `.packs/bot/pages/bot-design.txt` | the runs that answer a message, what each machine takes and gives, and who may do what |

## The builder

The pack `builder` lets a machine, such as an agent's tool, change a tree's files in the store and read its runs.

| Machine | Takes | Gives |
|---|---|---|
| `builder/list` | `at` | the tree's `version`, and the `paths` of its files |
| `builder/read` | `at`, `path` | the file's `text`, and the tree's `version` |
| `builder/change` | `at`, `from`, `edit`, `write`, `remove` | `submitted`, the `problems` of each edit that cannot be made and each file that is no machine, and the tree's `version` |
| `builder/runs` | `at`, `limit` | `runs`, the runs at the prefix or under it, the newest first |
| `builder/run` | `at`, `run`, `record` | the run, as `corbie run show --json` gives it, with its record when asked |
| `builder/manual` | `page` | a page of Corbie's manual; with no `page`, the list of pages |

1. A job with `client: export` reads the tree, a script changes its files and builds it with `trees.build`, and a job with `client: submit` submits it.
2. The jobs are allowed `at:` or `runs:` for the prefix, so the client that submits these machines owns the tree, with `at:` for it in its ceiling.
3. A change is taken only from the tree's version, so a file read before another change is read again.
4. An `edit` is `{ file, find, replace }`: the file's path, text it holds exactly once, and what is put in its place. A call's arguments are then the change itself, which is what an approval shows.
5. A tree with an edit that cannot be made, or a file that is no machine, is not submitted. `problems` gives each one's `path` and `text`.
6. After a change, the store holds files a directory lacks. `corbie run diff <prefix> <directory>` lists them, `corbie run export <prefix> <directory>` writes them there, and a submit from a directory that lacks them is refused without `--force`.

Whoever may call `builder/change` writes every machine of the tree, with each `allow:` there. Put it behind an approval.

A pack's starting files are under its `starter/` directory, and `corbie add` with no pack named adds a project's packs again from where they came.

`corbie run submit .` in the project records it in Corbie as one tree, `/my-bot`, and starts a router for each service. A router's listener hears a message, and the router sends it to the conversation for that person and thread, which looks the person up and calls the agent with the toolkits their scopes allow. Each run names the run whose send or call started it, so a message can be followed to its agent, tools and approvals.

A new project has no agent and no toolkit, and the packs need no model: an agent names its own, or is a machine with none. To have a model add them, connect it to Corbie as `corbie manual first-machine` says, start it in the project and say what the bot should do. The project's `AGENTS.md` tells it to read Corbie's manual and the packs' pages, and `bot-project.txt` says under With a model what it does.

## License

Copyright 2026 Paul Young. Licensed under the Apache License, Version 2.0: see `LICENSE` and `NOTICE`.

The packs were written with Claude Code, designed and directed by Paul Young.
