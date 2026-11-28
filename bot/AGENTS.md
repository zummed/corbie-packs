Bot: ready-made Corbie machines for a bot that answers people on Telegram, Slack, GitLab issues and Jira issues.

A person has asked you to set up or change a project made from these packs. `corbie add`
writes the packs into the project's `.packs/`, and the project's own files
say where each message goes, who someone is, and what each agent can do. The
person runs `corbie add`, and you do not.

The packs' pages are files under `.packs/bot/pages/`. Read a page of Corbie's
with the manual tool of corbie mcp, or in a shell with `corbie manual
<page>`. Run a command with the corbie tool, or in a shell. Either runs in
the project, so the project is `.`.

Before you change a project
---------------------------

1. Read `.packs/bot/pages/bot-project.txt` and
   `.packs/bot/pages/bot-design.txt`. They give the project's files, what to
   change for what the person wants, and what each machine takes and gives.
2. Read the project's files, and the notes in its `AGENTS.md`. Read
   `.packs/`, and change nothing there, since `corbie add` rewrites it.
3. Read `corbie manual definitions`, `corbie manual agent`, `corbie manual
   scripts` and `corbie manual permissions`, and the page of each machine
   type and plugin you use, before you write a machine. The manual gives
   every field and every call, so never guess one.

A new project
-------------

`corbie add` starts a project with no agent, so the bot answers nobody.
Before you write anything, ask the person:

- who the bot is for, and each person's email, or their ID on the service, and what they may do, for `people/scopes.yaml`
- what the bot should do first, which gives the agent's toolkits and the machines their tools call
- who says yes to a tool that changes something, and where the question is posted
- which model the agent uses, and the name of the secret that holds its key; an agent may be a machine with no model

A person on Telegram has no email: their row is `telegram:<their Telegram
ID>`. Then add the agent as
`.packs/bot/pages/bot-project.txt` says under Add an agent, and give the
person the commands that set each service's secrets and values, which that
page names under Start a project.

While you write
---------------

- Choose each change with the table under Common changes in `.packs/bot/pages/bot-project.txt`.
- Name scopes as `<toolkit>:<what>`, such as `orders:read` and `orders:approve`. Name a toolkit in the agent's `tools:` as `orders: { machine: toolkits/orders/toolkit.yaml, when: … }`, with a `when:` on the asker's scopes.
- Write each toolkit in its own directory, as `toolkits/orders/`, with its file `toolkit.yaml`, which starts `toolkit: orders`, its instructions and the machines written for its tools. The model is shown a toolkit's tool as `orders_read_file`.
- Write a tool that uses no secret in place in the toolkit's file, or as `call: <location>` of a call the project places. Write a tool that uses a secret as `call: <location>` of a machine in the toolkit's directory, since a tool written in place runs at the agent's location. A schedule, another machine or a client can run that machine without the agent.
- A tool inside a toolkit takes no `when:`. Write a tool that only some of the toolkit's people are offered as an entry of the agent's `tools:`, as `change_file: { call: <location>, input: …, when: … }`.
- Give a tool `approve: true` when it changes something, and a `call:` an `input:` fixing what the model must not choose.
- Give a tool with `approve: true` a `meta:` that says who approves it, as `meta: { channel: "#orders-team", approvers: "orders:approve", within: 1d }`. A tool written in place writes both in its `job:`.
- Give an agent with a held tool a hook, under `hooks:`, with `when: "${job.approve}"` and `before:` running `.packs/bot/approval.yaml`, as `.packs/bot/pages/bot-project.txt` shows. Its input gives `job: "${job}"`, in `ask:` each place to ask, as `{ at, in }`, with the channel from `job.meta`, the approvers and the wait from `job.meta`, `asker: "${input.asker.email}"`, or for people with no email `asker: "${input.asker.email || input.messages[0].service + ':' + input.messages[0].user}"`, so the approvers see who asked and nobody approves their own request, and a `request:` that marks a reminder's note as the bot's.
- Place a call of a pack's with a file of one line under `<bot>/<service>/`, as `include: .packs/gitlab/pipeline/create.yaml`.
- Add a location that calls the bot's `chat/ask` to the `receive:` of its placed file, or the call is refused.
- An agent that includes `.packs/bot/agent.yaml` takes calls only from `conversation`. When another conversation calls it, write `receive:` in the agent naming both.
- A router and the pack's listener write `receive: []`, so the router takes events only from its listener. Keep it: a machine sends nothing to a router.
- Give a statechart a router sends to `receive:` naming that router, and a statechart run as a child its own `receive:`: a child run is addressed by its ID at its parent's location.
- Write each script to do one thing, the job that names it, and never to choose its work from an input field such as `do`. Keep its lines to 100 characters and its functions to about 20 lines, each with a one-line comment, and put code that two scripts share in a library that both jobs list in `files:`. `.packs/telegram/` is the example: a script beside each machine, and the libraries its scripts share at the pack's top.
- Write a step that can fail or be tried again on its own, that a person would look for in the record, or that needs other permissions as a stage or a state, not as code in a script. An expression reads a value and picks one, and a script computes, so a long expression belongs in a script.
- Give each job only the permissions it needs, in its `allow:` list.
- Never ask for a secret's value or write one in a file. Give the person the command `corbie client secret set <NAME> --at /<project>/<location>`, where `<project>` is the project directory's name and `<location>` that of the machine that uses it, or its toolkit's directory. The command needs Corbie running: `corbie start controller runner ui &`.
- For Slack, give the person the steps and the manifest under The Slack app in `.packs/bot/pages/bot-project.txt`, with their name and description.
- Add a line under Notes in the project's `AGENTS.md` for what a later reader needs that the files do not say, such as what a toolkit is for.

After you change a project
--------------------------

1. Run each script you wrote that needs no secret with `corbie test`.
2. Run `corbie test .`, which reads every machine and starts nothing.
3. Tell the person each file you added or changed, by the packs' name for it
   (agent, toolkit, tool, scope, router, schedule), and why. Tell them what
   each job is allowed, and who each toolkit is offered to.
4. Give the person `corbie run submit .`, to run where the bot runs. Run it
   yourself only when the person asks: a second copy of a router takes the
   first one's messages.
5. Tell the person that `corbie ui`, started in the project, shows each run,
   and draws each machine, a toolkit with its tools and hooks.

After `corbie add` updates a project, it names the project's files that are
not as their pack starts them. A pack's starting files are under its
`starter/` directory in the packs' repository, where `BOT` is the bot's name.
When the person gives you those files, compare each with the project's, and
tell the person what differs and what each difference does. Change nothing
until they say which to take.

Reference
---------

  .packs/bot/pages/bot-project.txt    making a project, and the common changes
  .packs/bot/pages/bot-design.txt     the runs that answer a message, what each machine takes and gives, and who may do what
