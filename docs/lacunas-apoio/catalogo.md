# Capability catalogue — 36 open-source research, learning and agent-harness projects

Source: the README of each project (36 files). One row per distinct capability, merged across projects. "Projects" lists every project whose README states the capability. Rows named "Domain: …" are skill families (one row per scientific or professional domain, not per tool).

## 1. Agent loop & control

| # | Capability | What it does | Projects |
|---|---|---|---|
| 1 | Task planning and decomposition | The agent breaks a goal into an explicit plan or todo list and loops over tools until it is done. | `langchain-ai/deepagents`, `bytedance/deer-flow`, `zhayujie/CowAgent`, `EvoScientist/EvoScientist`, `affaan-m/ECC`, `assafelovic/gpt-researcher`, `aiming-lab/AutoResearchClaw`, `HKUDS/DeepCode` |
| 2 | Reviewable plan artifact | The plan is saved as an editable artifact (a browser plan canvas) that the user confirms or edits before implementation starts. | `affaan-m/ECC` |
| 3 | Workflow preview and dry run | Shows the ordered steps and prompts a run would execute without running them. | `HKUDS/DeepCode`, `HKUDS/AI-Researcher` |
| 4 | Sub-agents with isolated context | Parallel workstreams are delegated to child agents that keep their own context and report back. | `langchain-ai/deepagents`, `bytedance/deer-flow`, `HKUDS/DeepTutor`, `NousResearch/hermes-agent`, `zhayujie/CowAgent`, `HKUDS/DeepCode`, `affaan-m/ECC`, `jordan-gibbs/hyperresearch` |
| 5 | Per-sub-agent restrictions | Each sub-agent gets its own tool allowlist, model and limits and can never exceed the parent's tools. | `bytedance/deer-flow`, `HKUDS/DeepCode`, `NousResearch/hermes-agent`, `jordan-gibbs/hyperresearch`, `affaan-m/ECC` |
| 6 | Sub-agents in separate git worktrees | Parallel coding agents each work in their own worktree so their edits do not collide. | `HKUDS/DeepCode`, `affaan-m/ECC` |
| 7 | Sub-agent inspection and recovery | The user can open a child's history, diagnose its outcome and recover failed batches. | `bytedance/deer-flow` |
| 8 | Role-based agent teams | A team of named agents (planner, researcher, coder, writer and others), each with its own role, model, skills and memory, collaborates in one conversation. | `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `bytedance/deer-flow`, `assafelovic/gpt-researcher`, `aiming-lab/AutoResearchClaw` |
| 9 | External coding agents as teammates or backends | Local Claude Code, Codex, Gemini and other CLIs connect (often via ACP) to be consulted mid-turn, join a team, or serve as the model backend with no API key. | `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `OpenHands/OpenHands`, `poco-ai/Agentero`, `aiming-lab/AutoResearchClaw`, `EvoScientist/EvoScientist`, `PKU-DAIR/AutoSci`, `volcengine/OpenViking` |
| 10 | Multi-model orchestration | One task is planned and executed across several models or coding agents, including an independent review by another vendor's model. | `affaan-m/ECC` |
| 11 | Structured multi-agent debate | Several perspectives argue a hypothesis, analysis or review before a conclusion is accepted. | `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills` |
| 12 | Goals with completion checks | The user confirms checks for a goal; they run on completion and failures are sent back for another attempt. | `HKUDS/DeepCode`, `EvoScientist/EvoScientist`, `bytedance/deer-flow` |
| 13 | Rubric and independent grader | A separate grader or reviewer agent scores the output against a rubric or each requirement and drives revisions. | `EvoScientist/EvoScientist`, `HKUDS/DeepCode`, `aiming-lab/AutoResearchClaw`, `affaan-m/ECC` |
| 14 | Goal budgets and stall detection | Goals carry time and token budgets, can be paused and resumed, and stop automatically when the agent stalls, repeats itself or goes in circles. | `HKUDS/DeepCode`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 15 | Context compaction | Long threads are summarized, by command or automatically, at a threshold or at suggested logical breakpoints, so work continues inside the context window. | `HKUDS/DeepCode`, `HKUDS/DeepTutor`, `bytedance/deer-flow`, `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `NousResearch/hermes-agent`, `langchain-ai/deepagents`, `affaan-m/ECC` |
| 16 | Instructions that survive compaction | The user's original words are stored verbatim and re-read by every step and sub-agent after compaction. | `HKUDS/DeepCode`, `jordan-gibbs/hyperresearch` |
| 17 | Tool-output offloading and compression | Large tool results are compressed or written to disk and replaced by a searchable handle, so nothing is lost but tokens are saved. | `langchain-ai/deepagents`, `tinyhumansai/openhuman` |
| 18 | Context usage visibility | Context consumption, session caps and truncation are shown, with a recovery path or forced checkpoint when the limit is near. | `zhayujie/CowAgent`, `HKUDS/DeepCode`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `affaan-m/ECC` |
| 19 | Step procedures loaded on demand | Each pipeline step's instructions enter context only when that step runs, which stops long runs from dropping steps. | `jordan-gibbs/hyperresearch`, `affaan-m/ECC` |
| 20 | Lifecycle hooks | Deterministic scripts fire on tool, stop, compaction and session events to enforce checks outside the prompt, including a stop hook that blocks ending mid-pipeline. | `affaan-m/ECC`, `jordan-gibbs/hyperresearch`, `volcengine/OpenViking` |
| 21 | Durable background runtime | Turns run in a background service or on the server, so work continues when the client closes, survives restarts and streams can be recovered. | `HKUDS/DeepCode`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `yc-software/qm`, `bytedance/deer-flow` |
| 22 | Checkpoints and crash resume | Run state is checkpointed so a crashed or stopped run resumes at the exact step. | `jordan-gibbs/hyperresearch`, `aiming-lab/AutoResearchClaw`, `bytedance/deer-flow`, `langchain-ai/deepagents`, `EvoScientist/EvoScientist`, `affaan-m/ECC` |
| 23 | Session replay | Past sessions and agent runs can be replayed event by event from a stored trace or journal. | `HKUDS/DeepCode`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `tinyhumansai/openhuman`, `bytedance/deer-flow` |
| 24 | Session search and resume | Past sessions are searched in full text (optionally with LLM summaries), listed, bookmarked and resumed. | `HKUDS/DeepCode`, `NousResearch/hermes-agent`, `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `affaan-m/ECC`, `LearningCircuit/local-deep-research` |
| 25 | Undo, retry and regenerate | Commands roll back the last agent change, retry a turn or regenerate an answer, with versioned snapshots for multi-level undo. | `NousResearch/hermes-agent`, `HKUDS/DeepTutor`, `aiming-lab/AutoResearchClaw`, `THU-MAIC/OpenMAIC`, `DayuanJiang/next-ai-draw-io` |
| 26 | Conversation branching | Editing an earlier message creates a new branch that can be switched, resumed or deleted. | `aipoch/open-science`, `HKUDS/DeepTutor` |
| 27 | Approval modes | Named permission modes (ask, auto-approve edits, read-only, full access) decide which tool calls need a human yes; the human can approve, edit or reject. | `aipoch/open-science`, `HKUDS/DeepCode`, `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `yc-software/qm`, `NousResearch/hermes-agent`, `bytedance/deer-flow`, `langchain-ai/deepagents`, `tinyhumansai/openhuman` |
| 28 | Scoped grants and command policy | Allow-lists, scoped grants, protected paths and testable command-policy files pre-approve or deny specific commands, and narrower scopes can only tighten them. | `EvoScientist/EvoScientist`, `aipoch/open-science`, `yc-software/qm`, `HKUDS/DeepCode` |
| 29 | Remote approval | Pending approvals wait and can be granted from a phone chat card or from another terminal. | `HKUDS/DeepCode`, `aiming-lab/AutoResearchClaw` |
| 30 | Per-stage human intervention modes | A run can be full-auto, gate-only, checkpoint, step-by-step, co-pilot or custom per stage, with approve, reject, edit and collaborate actions and rollback on rejection. | `aiming-lab/AutoResearchClaw` |
| 31 | Confidence-driven pausing | The agent pauses on its own when confidence is low and learns from past reviews when to ask. | `aiming-lab/AutoResearchClaw` |
| 32 | Mid-run steering | The user can interrupt and redirect, inject guidance for a later stage or change run settings while it runs. | `aiming-lab/AutoResearchClaw`, `THU-MAIC/OpenMAIC`, `NousResearch/hermes-agent`, `jordan-gibbs/hyperresearch` |
| 33 | Queued follow-ups, stop and answer-now | Messages sent while the agent works are queued, and buttons stop the turn or force an immediate answer. | `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC` |
| 34 | Clarifying-question toggle | An ask-the-user tool that can be switched off for unattended runs. | `EvoScientist/EvoScientist` |
| 35 | Automatic capability routing | The agent picks the mode, tier or executor that fits the request (auto mode, complexity scoring). | `HKUDS/DeepTutor`, `jordan-gibbs/hyperresearch`, `aiming-lab/AutoResearchClaw` |
| 36 | Model fallback and retries | Calls retry and fall back through a configured chain of models or providers. | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `aiming-lab/AutoResearchClaw`, `THU-MAIC/OpenMAIC` |
| 37 | Per-capability model routing | Chat, vision, image, speech, embeddings and sub-agent roles can each use a different model, with automatic routing. | `zhayujie/CowAgent`, `lfnovo/open-notebook`, `tinyhumansai/openhuman`, `HKUDS/AI-Researcher`, `jordan-gibbs/hyperresearch` |
| 38 | Reasoning-effort control | Reasoning depth is set per model or session, and the reasoning can be displayed. | `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `HKUDS/DeepCode`, `delibae/claude-prism`, `DayuanJiang/next-ai-draw-io` |
| 39 | Autonomous loops | Named loop patterns (sequential pipelines, PR loops, DAG orchestration, scripted loops) keep an agent working unattended. | `HKUDS/DeepCode`, `affaan-m/ECC` |
| 40 | Evidence-based completion | Before claiming done, the agent checks tests, builds, diagnostics, diffs and artifacts against the task. | `HKUDS/DeepCode`, `affaan-m/ECC` |
| 41 | Agent personas | A persona file or template gives an agent a persistent personality, and custom agents carry their own persona, knowledge and tools. | `NousResearch/hermes-agent`, `HKUDS/DeepTutor`, `khoj-ai/khoj`, `hindsightai/hindsight`, `zhayujie/CowAgent` |
| 42 | Agent fleets in one process | Hundreds of agents, each with its own model, tools, memory and sandbox, run in one lightweight process. | `tinyhumansai/openhuman` |

## 2. Tools & execution

| # | Capability | What it does | Projects |
|---|---|---|---|
| 43 | Web search | The agent searches the web, usually through a configurable provider (Tavily, Brave, Exa, Firecrawl, Serper, DuckDuckGo and others). | `HKUDS/DeepTutor`, `amosblomqvist/learnharness`, `jordan-gibbs/hyperresearch`, `LearningCircuit/local-deep-research`, `tinyhumansai/openhuman`, `zhayujie/CowAgent`, `bytedance/deer-flow`, `khoj-ai/khoj`, `assafelovic/gpt-researcher`, `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `HKUDS/DeepCode` |
| 44 | Keyless search fallback chain | Search works with no API key by falling back through free backends. | `HKUDS/AI-Researcher`, `jordan-gibbs/hyperresearch`, `HKUDS/DeepTutor` |
| 45 | Self-hosted metasearch | Queries go through the user's own SearXNG instance. | `MODSetter/SurfSense`, `LearningCircuit/local-deep-research`, `HKUDS/DeepTutor` |
| 46 | Web page reader | A URL is fetched and returned as clean text or Markdown. | `MODSetter/SurfSense`, `khoj-ai/khoj`, `zhayujie/CowAgent`, `THU-MAIC/OpenMAIC`, `jordan-gibbs/hyperresearch`, `LearningCircuit/local-deep-research`, `bytedance/deer-flow` |
| 47 | JavaScript-rendered scraping | Pages that need a browser are rendered headless before extraction. | `assafelovic/gpt-researcher`, `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `HKUDS/AI-Researcher` |
| 48 | Authenticated crawling | A saved login profile lets the agent read sites the user is signed into. | `jordan-gibbs/hyperresearch` |
| 49 | Blocked-fetch escalation queue | Fetches stopped by login or bot walls are queued and later drained through the user's real browser; CAPTCHA and 2FA are never solved automatically. | `jordan-gibbs/hyperresearch` |
| 50 | Special source readers | Video transcripts and archived pages (Wayback Machine) are read as sources. | `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `LearningCircuit/local-deep-research` |
| 51 | Agentic browser control | The agent drives a real browser: navigate, click, type and read. | `bytedance/deer-flow`, `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `NousResearch/hermes-agent` |
| 52 | Desktop and phone control | The agent reads the interface of desktop or Android apps and clicks, types and scrolls step by step. | `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `NousResearch/hermes-agent` |
| 53 | Sandboxed code execution | Shell and code run in an isolated container or OS jail, optionally with a network policy. | `bytedance/deer-flow`, `HKUDS/DeepTutor`, `NousResearch/hermes-agent`, `OpenHands/OpenHands`, `yc-software/qm`, `tinyhumansai/openhuman`, `HKUDS/DeepCode`, `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `EvoScientist/EvoScientist`, `langchain-ai/deepagents` |
| 54 | Pluggable execution backends | The same agent can execute locally or on Docker, SSH, Modal, Daytona, E2B, cloud VMs or a custom provider, including environments that sleep when idle. | `NousResearch/hermes-agent`, `bytedance/deer-flow`, `yc-software/qm`, `OpenHands/OpenHands`, `langchain-ai/deepagents` |
| 55 | One exec tool for every language | A single execute tool runs commands in any language inside the sandbox. | `HKUDS/DeepTutor`, `yc-software/qm` |
| 56 | Notebooks and managed Python environment | Python or R cells run in a notebook that renders tables and figures, and the app can create the virtual environment itself. | `aipoch/open-science`, `HKUDS/DeepCode`, `delibae/claude-prism` |
| 57 | Background commands | Long shell commands run in the background while the agent continues. | `HKUDS/DeepCode`, `zhayujie/CowAgent` |
| 58 | Workspace file tools | Files in a per-session or per-project workspace are read, written, edited, listed and searched, with a file manager. | `bytedance/deer-flow`, `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `langchain-ai/deepagents`, `EvoScientist/EvoScientist`, `yc-software/qm` |
| 59 | Pluggable filesystem backends | File tools can target local, sandboxed or remote storage. | `langchain-ai/deepagents` |
| 60 | Remote compute submission | Jobs are submitted to SSH hosts, Slurm, Kubernetes, Hugging Face Jobs, Modal or Ray; submission can require approval of target, command and resources, and results are collected later. | `aipoch/open-science`, `PKU-DAIR/AutoSci`, `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills` |
| 61 | Hardware-aware execution | GPU, Apple MPS or CPU is detected and generated code and experiment scale adapt to it. | `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills` |
| 62 | GPU capacity quotes | A CLI bridge requests GPU capacity quotes from a compute marketplace. | `affaan-m/ECC` |
| 63 | Image generation and editing | Images are generated and edited by instruction. | `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `khoj-ai/khoj`, `bytedance/deer-flow`, `THU-MAIC/OpenMAIC`, `tinyhumansai/openhuman`, `zhayujie/CowAgent`, `NousResearch/hermes-agent`, `K-Dense-AI/scientific-agent-skills` |
| 64 | Video generation | Video clips are generated through video models. | `bytedance/deer-flow`, `THU-MAIC/OpenMAIC`, `tinyhumansai/openhuman`, `HKUDS/DeepTutor` |
| 65 | Text-to-speech | Answers or narration are read aloud with configurable or local voices. | `aipoch/open-science`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `zhayujie/CowAgent`, `MODSetter/SurfSense`, `NousResearch/hermes-agent`, `tinyhumansai/openhuman`, `lfnovo/open-notebook` |
| 66 | Voice cloning | A voice is created from a persona description, a prompt voice or a sample. | `THU-MAIC/OpenMAIC` |
| 67 | Speech-to-text dictation | Voice input is transcribed (cloud, custom server or on-device), including streaming input and voice memos. | `amosblomqvist/learnharness`, `HKUDS/DeepCode`, `LearningCircuit/local-deep-research`, `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor`, `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `NousResearch/hermes-agent` |
| 68 | Live voice conversation | A real-time voice agent that the user can interrupt mid-sentence. | `tinyhumansai/openhuman`, `khoj-ai/khoj` |
| 69 | Audio and video understanding | Timestamped transcripts and keyframes are extracted from audio and video for the agent. | `THU-MAIC/OpenMAIC`, `zhayujie/CowAgent`, `MODSetter/SurfSense`, `lfnovo/open-notebook`, `affaan-m/ECC` |
| 70 | Vision and image search | The agent reads images, photos and document figures and finds images on the web. | `zhayujie/CowAgent`, `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor`, `amosblomqvist/learnharness`, `assafelovic/gpt-researcher` |
| 71 | OAuth app integrations with triggers | Over a hundred SaaS apps connect through an integration layer, and app events can start the agent. | `tinyhumansai/openhuman`, `yc-software/qm` |
| 72 | Bundled tool gateway | One subscription or key covers search, image generation, speech and cloud browser tools. | `NousResearch/hermes-agent`, `zhayujie/CowAgent` |
| 73 | Catalogue of runnable CLI apps | A library of CLI applications that the agent can launch. | `HKUDS/DeepTutor` |
| 74 | Async long-running tools | Long tool operations run asynchronously with progress tracking, parallel execution and idempotent operation IDs. | `mims-harvard/ToolUniverse`, `THU-MAIC/OpenMAIC`, `aipoch/open-science` |
| 75 | Tool composition and programmatic calling | Scripts or chains call tools sequentially or in parallel without spending model context. | `NousResearch/hermes-agent`, `mims-harvard/ToolUniverse` |
| 76 | Tool result caching | Tool and source results are cached (memory plus SQLite) for offline reuse and reproducibility. | `mims-harvard/ToolUniverse`, `jordan-gibbs/hyperresearch`, `Future-House/paper-qa` |
| 77 | Rate limiting and polite crawling | Per-host limiters and learned wait times keep requests within provider limits; robots.txt and TLS are respected and the client identifies itself honestly. | `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `Future-House/paper-qa` |

## 3. Documents & formats

| # | Capability | What it does | Projects |
|---|---|---|---|
| 78 | Office and text ingestion | PDF, Word, Excel, PowerPoint, CSV, Markdown and HTML are read as sources. | `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `lfnovo/open-notebook`, `khoj-ai/khoj`, `Future-House/paper-qa`, `assafelovic/gpt-researcher` |
| 79 | OCR for scans and images | Scanned PDFs and images are read by OCR with language packs. | `MODSetter/SurfSense`, `aipoch/open-science`, `THU-MAIC/OpenMAIC`, `K-Dense-AI/scientific-agent-skills` |
| 80 | E-book formats | EPUB, MOBI and AZW3 are read. | `MODSetter/SurfSense`, `HKUDS/DeepTutor` |
| 81 | Audio as a source | Audio files are transcribed locally and indexed. | `MODSetter/SurfSense`, `THU-MAIC/OpenMAIC`, `lfnovo/open-notebook` |
| 82 | Pluggable document parsers | The parser can be chosen (MinerU, Docling, Tika, PyMuPDF, LiteParse, model-based readers). | `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `Future-House/paper-qa`, `K-Dense-AI/scientific-agent-skills` |
| 83 | Wide multimodal parsing | A parsing service turns 43 formats, including audio, video, 3D STEP and CAD DWG, into Markdown plus JSON. | `volcengine/OpenViking` |
| 84 | Figures, tables and equations from PDFs | Images, tables and equations are extracted as evidence, captioned, cropped and sent to vision models. | `Future-House/paper-qa`, `HKUDS/DeepTutor`, `amosblomqvist/learnharness` |
| 85 | Layout-aware parsing | Parsed text keeps bounding boxes and page numbers for precise citation. | `K-Dense-AI/scientific-agent-skills`, `Future-House/paper-qa` |
| 86 | Word generation from a template | DOCX documents are created, optionally from the user's own template. | `MODSetter/SurfSense`, `THU-MAIC/OpenMAIC`, `assafelovic/gpt-researcher` |
| 87 | Spreadsheets with formulas and charts | Formulas are read from sheets, and new sheets are written with formulas and native charts. | `MODSetter/SurfSense` |
| 88 | Presentation generation | PPTX or HTML slide decks are created, including editable charts and Office Math. | `MODSetter/SurfSense`, `THU-MAIC/OpenMAIC`, `K-Dense-AI/scientific-agent-skills`, `bytedance/deer-flow`, `affaan-m/ECC` |
| 89 | PPTX import preserving layout | An existing deck is imported as an editable course or web presentation. | `THU-MAIC/OpenMAIC`, `affaan-m/ECC` |
| 90 | PDF export | Reports, lessons or answers are exported as PDF. | `MODSetter/SurfSense`, `LearningCircuit/local-deep-research`, `assafelovic/gpt-researcher`, `molly554/whiteboard-ai-tutor` |
| 91 | Redline editing of Word files | Edits are written as tracked changes and comments. | `MODSetter/SurfSense` |
| 92 | PDF editing | Forms are filled and flattened; watermarks, page numbers, headers and footers are added; pages are merged, split, extracted, rotated and reordered; other formats convert to PDF. | `MODSetter/SurfSense` |
| 93 | In-place Excel and PowerPoint edits | Cells and formulas are edited, slide text is replaced and slides are deleted or duplicated. | `MODSetter/SurfSense` |
| 94 | Non-destructive editing | Every edit is saved as a copy, so originals never change. | `MODSetter/SurfSense` |
| 95 | In-app file previews | PDF, Office, SVG, code and ZIP attachments preview inside the app. | `HKUDS/DeepTutor`, `bytedance/deer-flow`, `aipoch/open-science`, `zhayujie/CowAgent` |
| 96 | LaTeX writing and compiling | LaTeX is written and compiled (offline engine or pdflatex), in most cases with a live PDF preview. | `delibae/claude-prism`, `poco-ai/Agentero`, `PKU-DAIR/AutoSci`, `EvoScientist/EvoScientist`, `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw` |
| 97 | LaTeX editor aids | Clicking the PDF jumps to the source line; real-time LaTeX and BibTeX lint, regex find and replace, multi-file projects and auto-save. | `delibae/claude-prism` |
| 98 | Document templates and project wizard | A gallery of paper, thesis, presentation, poster, letter and conference templates, with a wizard that generates starting content. | `delibae/claude-prism`, `poco-ai/Agentero`, `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills`, `HKUDS/DeepTutor` |
| 99 | Markdown-to-LaTeX conversion | A Markdown draft is converted to LaTeX with math, tables, figures and citations. | `aiming-lab/AutoResearchClaw` |
| 100 | Markdown export | Chats, reports, books and scripts export as Markdown. | `LearningCircuit/local-deep-research`, `assafelovic/gpt-researcher`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `MODSetter/SurfSense` |
| 101 | Proposed-changes review | AI edits appear as visual diffs to accept or reject per chunk or all at once. | `delibae/claude-prism` |
| 102 | Capture a PDF region into chat | A selected region of the PDF is pinned to the conversation as context. | `delibae/claude-prism` |
| 103 | File references in chat | Files are attached by path, drag-and-drop or at-mention. | `amosblomqvist/learnharness`, `aipoch/open-science`, `HKUDS/DeepTutor`, `delibae/claude-prism` |
| 104 | Data analysis on files | Tabular analysis runs on uploaded data and returns charts. | `MODSetter/SurfSense`, `K-Dense-AI/scientific-agent-skills` |
| 105 | Custom content transformations | User-defined actions summarize or extract insights from any source. | `lfnovo/open-notebook` |
| 106 | Web page output | A standalone web page or interactive HTML file is produced as the deliverable. | `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC` |

## 4. Memory & knowledge

| # | Capability | What it does | Projects |
|---|---|---|---|
| 107 | Layered memory | Memory is split into short, mid and long-term layers (context, daily, core). | `HKUDS/DeepTutor`, `zhayujie/CowAgent` |
| 108 | Tiered summaries | Every directory or artifact carries a one-line abstract and an overview, so the agent reads summaries before full content. | `volcengine/OpenViking`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 109 | Memory workbench | A screen or studio shows what the agent knows and lets the user inspect and edit it. | `HKUDS/DeepTutor`, `volcengine/OpenViking` |
| 110 | Scheduled memory distillation | A nightly or end-of-session pass distills scattered memories into refined entries, summaries and a narrative journal. | `zhayujie/CowAgent`, `EvoScientist/EvoScientist`, `hindsightai/hindsight`, `affaan-m/ECC` |
| 111 | Agent-curated memory nudges | The agent is periodically prompted to save what matters and to tidy its memory. | `NousResearch/hermes-agent`, `HKUDS/DeepCode` |
| 112 | Evidence-backed observations | Related facts consolidate into beliefs that keep supporting quotes and a proof count and are refined rather than overwritten. | `hindsightai/hindsight` |
| 113 | Standing mental models | A question is defined once; its answer is kept up to date in the background and read without an LLM call. | `hindsightai/hindsight` |
| 114 | Typed memories with structured extraction | Each retained item is parsed into facts, entities, relationships and time data, and stored by kind (world facts, own experiences, tagged categories). | `hindsightai/hindsight`, `volcengine/OpenViking`, `HKUDS/DeepCode` |
| 115 | Multi-strategy recall | Semantic, keyword, graph and temporal retrieval run together, are fused and reranked, and are trimmed to a token budget. | `hindsightai/hindsight`, `zhayujie/CowAgent`, `jordan-gibbs/hyperresearch` |
| 116 | Reflect operation | A deeper reasoning pass over memories forms new connections and answers questions that need thought. | `hindsightai/hindsight` |
| 117 | Isolated memory banks | Each user, agent or project gets a strictly separate store with its own context, disposition traits and templates. | `hindsightai/hindsight`, `yc-software/qm`, `HKUDS/DeepTutor` |
| 118 | Automatic recall before each turn | Relevant memory is selected within a token budget and injected with citations before every turn; the conversation is retained afterwards. | `tinyhumansai/openhuman`, `volcengine/OpenViking`, `hindsightai/hindsight` |
| 119 | Knowledge graph | Lessons, notes, propositions or documents are linked into a graph of entities and reasoning chains that grows over time. | `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `amosblomqvist/learnharness`, `volcengine/OpenViking`, `hindsightai/hindsight`, `HKUDS/DeepTutor` |
| 120 | Visual graph browsing | An interactive view shows notes or knowledge as a navigable graph. | `zhayujie/CowAgent`, `jordan-gibbs/hyperresearch` |
| 121 | Auto-curated wiki | The agent organizes knowledge into Markdown wiki pages by topic with cross-references and indexes. | `zhayujie/CowAgent`, `PKU-DAIR/AutoSci`, `volcengine/OpenViking`, `hindsightai/hindsight`, `jordan-gibbs/hyperresearch` |
| 122 | Memory provenance | Each memory links back to the session, quote or source that produced it, with tags for who authored it. | `amosblomqvist/learnharness`, `hindsightai/hindsight`, `jordan-gibbs/hyperresearch`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 123 | Plain-file memory | Memory lives as Markdown files that the user can open, edit and version, with any index rebuildable from them. | `jordan-gibbs/hyperresearch`, `volcengine/OpenViking`, `zhayujie/CowAgent`, `affaan-m/ECC`, `amosblomqvist/learnharness`, `aiming-lab/AutoResearchClaw` |
| 124 | Filesystem interface to context | Knowledge, memory and skills sit in one virtual filesystem navigated with ls, tree, read, grep and find, and semantic search can be limited to one subtree. | `volcengine/OpenViking` |
| 125 | Versioned memory with sync | Every change to memory, knowledge, skills and settings is versioned with diffs and undo and synced across devices. | `zhayujie/CowAgent`, `jordan-gibbs/hyperresearch` |
| 126 | Secrets and PII defence | Memory writes are scanned for secrets and personal data and redacted or blocked. | `hindsightai/hindsight` |
| 127 | Memory trust boundary | Recalled memory is treated as unreviewed context, never as instructions or policy. | `affaan-m/ECC` |
| 128 | Cross-harness memory and handoffs | One memory store serves many coding agents, with handoff documents passed from one agent to another. | `affaan-m/ECC`, `volcengine/OpenViking`, `hindsightai/hindsight` |
| 129 | Project memory from history | A per-repo memory is built automatically from git history and past sessions and injected at start. | `hindsightai/hindsight`, `affaan-m/ECC` |
| 130 | User modelling | The agent keeps an evolving model or profile of the user. | `NousResearch/hermes-agent`, `THU-MAIC/OpenMAIC` |
| 131 | Learned instincts | Patterns learned from sessions carry confidence scores, are ranked by relevance and injected under a cap. | `affaan-m/ECC` |
| 132 | Lessons with time decay | Failures and warnings from each run become lessons that fade over time and feed later runs. | `aiming-lab/AutoResearchClaw`, `EvoScientist/EvoScientist` |
| 133 | Note lifecycle | Notes move through draft, review, evergreen, stale and archive states, with duplicate detection and health checks. | `jordan-gibbs/hyperresearch` |
| 134 | Pluggable memory backend | The memory engine or vector store can be swapped or routed per scope. | `bytedance/deer-flow`, `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `yc-software/qm`, `langchain-ai/deepagents` |
| 135 | Multilingual memory | Facts stay in their original language and entity names keep their native script. | `hindsightai/hindsight` |
| 136 | Small memory models | Dedicated small decision, rerank and embedding models cut LLM calls inside memory. | `hindsightai/hindsight` |
| 137 | RAG engine choice | Knowledge bases can use GraphRAG, LightRAG, PageIndex, LlamaIndex or RAGFlow, with retrieval comparisons. | `HKUDS/DeepTutor`, `bytedance/deer-flow` |
| 138 | External knowledge connectors | Obsidian, Zotero, Notion, GitHub repos, Kiwix archives and other libraries plug in as knowledge bases. | `HKUDS/DeepTutor`, `khoj-ai/khoj`, `aiming-lab/AutoResearchClaw`, `hindsightai/hindsight` |
| 139 | Self-syncing indexes | Indexes are versioned, re-indexable, incrementally synced and resumable after a failed embedding run. | `HKUDS/DeepTutor`, `Future-House/paper-qa`, `jordan-gibbs/hyperresearch` |
| 140 | Compounding source library | Sources and answers found during research are saved into a local library, indexed and reused in later sessions. | `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `Future-House/paper-qa` |
| 141 | Full-text and vector search | Sources and notes are searchable by keyword and by meaning. | `lfnovo/open-notebook`, `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `khoj-ai/khoj`, `Future-House/paper-qa` |
| 142 | Bring your own retriever | Any existing vector store or retriever can be registered as a search source. | `LearningCircuit/local-deep-research` |
| 143 | Context selection control | The user chooses exactly which sources and notes are sent to the model. | `lfnovo/open-notebook` |
| 144 | Notes and collection import | Existing Markdown notes or collections are imported into the knowledge base. | `amosblomqvist/learnharness`, `jordan-gibbs/hyperresearch`, `HKUDS/DeepTutor` |
| 145 | Migration from other agents | Persona, memories, skills and settings are imported from other agent apps with a dry-run preview. | `NousResearch/hermes-agent` |
| 146 | Structured per-run knowledge base | Each run files decisions, experiments, findings, literature, questions and reviews into a knowledge base. | `aiming-lab/AutoResearchClaw` |
| 147 | Session commit to memory | Closing a session archives the conversation and extracts memories or a summary as editable files. | `volcengine/OpenViking`, `affaan-m/ECC` |
| 148 | Compile sources into wiki, graph or report | One command organizes raw material into a wiki, a knowledge graph or a report. | `volcengine/OpenViking` |
| 149 | Memory benchmarks | Published benchmarks and an evaluation guide measure memory quality. | `hindsightai/hindsight`, `volcengine/OpenViking` |

## 5. Skills, plugins & MCP

| # | Capability | What it does | Projects |
|---|---|---|---|
| 150 | Skills loaded on demand | Reusable workflows are packaged as skill folders (the open SKILL.md format) and loaded only when needed. | `HKUDS/DeepTutor`, `EvoScientist/EvoScientist`, `HKUDS/DeepCode`, `NousResearch/hermes-agent`, `zhayujie/CowAgent`, `langchain-ai/deepagents`, `bytedance/deer-flow`, `aipoch/open-science`, `poco-ai/Agentero`, `aiming-lab/AutoResearchClaw`, `affaan-m/ECC`, `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `THU-MAIC/OpenMAIC`, `tinyhumansai/openhuman`, `yc-software/qm`, `delibae/claude-prism` |
| 151 | Skill hub or marketplace | Skills are browsed, searched and installed in one click from a hub, GitHub or a URL, and an advisor can recommend components for a described job. | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `NousResearch/hermes-agent`, `aipoch/open-science`, `delibae/claude-prism`, `jordan-gibbs/hyperresearch`, `affaan-m/ECC`, `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse` |
| 152 | Conversational skill authoring | A skill is created by talking to the agent or in a validating editor. | `zhayujie/CowAgent`, `HKUDS/DeepCode`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `amosblomqvist/learnharness` |
| 153 | Autonomous skill creation | After complex tasks the agent proposes or writes new skills and improves existing ones, also from run lessons, learned instincts, git history or recorded screen activity. | `NousResearch/hermes-agent`, `EvoScientist/EvoScientist`, `zhayujie/CowAgent`, `aiming-lab/AutoResearchClaw`, `affaan-m/ECC`, `K-Dense-AI/scientific-agent-skills` |
| 154 | Skill import safety gate | Imported skills get a security verdict, safe archive extraction, pinned versions and a provenance lock file. | `HKUDS/DeepTutor`, `K-Dense-AI/scientific-agent-skills`, `HKUDS/DeepCode` |
| 155 | Skill validation and tests | Skills are format-checked, tested in CI and audited for quality. | `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills`, `affaan-m/ECC`, `HKUDS/DeepTutor` |
| 156 | Skill scopes and sharing | Skills install globally, per project, per owner or per pipeline stage, are shared by grant and are promoted to the organization by an admin. | `delibae/claude-prism`, `THU-MAIC/OpenMAIC`, `yc-software/qm`, `aiming-lab/AutoResearchClaw` |
| 157 | Expert and specialist packs | Installable expert profiles specialize the agent for a field. | `EvoScientist/EvoScientist`, `aipoch/open-science` |
| 158 | MCP client | External MCP servers are added as tools, from a registry or a URL. | `EvoScientist/EvoScientist`, `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `bytedance/deer-flow`, `HKUDS/DeepCode`, `NousResearch/hermes-agent`, `khoj-ai/khoj`, `langchain-ai/deepagents`, `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `yc-software/qm`, `assafelovic/gpt-researcher`, `lfnovo/open-notebook`, `affaan-m/ECC` |
| 159 | Product exposed as an MCP server | Other assistants drive the product through its own MCP server. | `DayuanJiang/next-ai-draw-io`, `aipoch/open-science`, `poco-ai/Agentero`, `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `hindsightai/hindsight`, `assafelovic/gpt-researcher`, `mims-harvard/ToolUniverse`, `affaan-m/ECC`, `aiming-lab/AutoResearchClaw`, `volcengine/OpenViking` |
| 160 | MCP transports, OAuth and hot reload | MCP supports stdio, SSE and streamable HTTP, OAuth authorization and reload without restart. | `zhayujie/CowAgent`, `HKUDS/DeepCode` |
| 161 | MCP governance | MCP tools are off or denied by default, stored per account and enabled by an admin or the user. | `HKUDS/DeepTutor`, `MODSetter/SurfSense`, `affaan-m/ECC` |
| 162 | MCP change detection and testing | Tool schemas are fingerprinted so the user is warned when a server changes its tools or uses an unpinned package, and one command tests every server. | `HKUDS/DeepCode` |
| 163 | MCP knowledge bases and image results | MCP servers can act as knowledge bases and return images, including a screenshot tool for self-checking. | `HKUDS/DeepTutor`, `bytedance/deer-flow`, `DayuanJiang/next-ai-draw-io` |
| 164 | Compact tool discovery | Thousands of tools hide behind a few discovery tools or a small tool-search model, which saves context. | `mims-harvard/ToolUniverse`, `tinyhumansai/openhuman`, `zhayujie/CowAgent`, `yc-software/qm` |
| 165 | Plugin system | Third parties add tools, capabilities, loops or surfaces through plugins or extension hooks. | `HKUDS/DeepTutor`, `NousResearch/hermes-agent`, `amosblomqvist/learnharness`, `HKUDS/DeepCode`, `bytedance/deer-flow`, `tinyhumansai/openhuman`, `yc-software/qm`, `THU-MAIC/OpenMAIC` |
| 166 | Packaged for many agent apps | The product ships as a plugin or skill for Claude Code, Codex, Cursor and other agent apps. | `earthtojake/text-to-cad`, `affaan-m/ECC`, `volcengine/OpenViking`, `hindsightai/hindsight`, `jordan-gibbs/hyperresearch`, `K-Dense-AI/scientific-agent-skills`, `THU-MAIC/OpenMAIC`, `dwzhu-pku/PaperBanana`, `assafelovic/gpt-researcher`, `HKUDS/DeepTutor`, `DayuanJiang/next-ai-draw-io`, `poco-ai/Agentero` |
| 167 | Agent presets | Named agent definitions bundle a role, tools and model. | `HKUDS/DeepCode`, `khoj-ai/khoj`, `affaan-m/ECC` |
| 168 | Slash commands | Built-in and user-defined slash commands start workflows. | `delibae/claude-prism`, `affaan-m/ECC`, `NousResearch/hermes-agent`, `zhayujie/CowAgent`, `aipoch/open-science` |
| 169 | Rule packs | Opt-in standards per language or project that are always loaded. | `affaan-m/ECC` |
| 170 | Tool registration protocol | A standard interface registers new tools locally or remotely. | `mims-harvard/ToolUniverse` |
| 171 | Domain: bioinformatics and genomics | Skills for RNA-seq, single-cell, CRISPR screens, primer design, microbiome, variant annotation and phylogenetics. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse` |
| 172 | Domain: cheminformatics and drug discovery | Skills for molecular analysis, docking, ADMET, molecular dynamics, NMR and quantum chemistry. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `aiming-lab/AutoResearchClaw` |
| 173 | Domain: proteomics and mass spectrometry | Skills for mass-spec processing and spectral matching. | `K-Dense-AI/scientific-agent-skills` |
| 174 | Domain: clinical research and evidence | Skills for trials, pharmacogenomics, PK/PD modelling, drug safety and clinical report drafts. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse` |
| 175 | Domain: therapeutic reasoning | Skills and agents for precision oncology, rare-disease diagnosis and pharmacovigilance. | `mims-harvard/ToolUniverse` |
| 176 | Domain: healthcare AI and biosignals | Skills for clinical machine learning and physiological signal analysis. | `K-Dense-AI/scientific-agent-skills` |
| 177 | Domain: preclinical animal welfare | A skill for severity assessment in animal studies. | `K-Dense-AI/scientific-agent-skills` |
| 178 | Domain: microscopy, medical imaging and pathology | Skills for DICOM, whole-slide images and cell image analysis. | `K-Dense-AI/scientific-agent-skills` |
| 179 | Domain: neuroscience and electrophysiology | Skills for BIDS and NWB data and probe recordings. | `K-Dense-AI/scientific-agent-skills` |
| 180 | Domain: machine learning methods | Skills for training, reinforcement learning, explainability, time series, Bayesian modelling and optimization. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `affaan-m/ECC` |
| 181 | Domain: materials, physics, astronomy and quantum | Skills for materials analysis, phase diagrams, astronomy, symbolic maths and quantum computing, plus a collider-physics experiment agent. | `K-Dense-AI/scientific-agent-skills`, `aiming-lab/AutoResearchClaw` |
| 182 | Domain: engineering simulation | Skills for CFD, particle image velocimetry, discrete-event simulation, reaction kinetics, battery models and MATLAB/Octave. | `K-Dense-AI/scientific-agent-skills` |
| 183 | Domain: earth and ocean sciences | Skills for geospatial analysis, remote sensing and chemical oceanography. | `K-Dense-AI/scientific-agent-skills` |
| 184 | Domain: data analysis and statistics | Skills for exploratory analysis, statistics, uncertainty and units, design of experiments and power analysis. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `aiming-lab/AutoResearchClaw` |
| 185 | Domain: lab automation and lab records | Skills for liquid-handling robots, cloud labs, protocols and LIMS/ELN systems. | `K-Dense-AI/scientific-agent-skills` |
| 186 | Domain: multi-omics and systems biology | Skills for pathways, metabolic modelling and flux analysis. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `aiming-lab/AutoResearchClaw` |
| 187 | Domain: protein engineering and design | Skills for protein language models, structure prediction, cryo-EM and protein docking. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse` |
| 188 | Domain: scientific communication | Skills for paper lookup, literature review, evidence-traceable writing, peer review, posters, slides, schematics and infographics. | `K-Dense-AI/scientific-agent-skills`, `aiming-lab/AutoResearchClaw` |
| 189 | Domain: scientific database lookup | Connectors to about 80 databases across chemistry, genomics, clinical, pathways, patents and economics, with provenance. | `K-Dense-AI/scientific-agent-skills`, `mims-harvard/ToolUniverse`, `aipoch/open-science` |
| 190 | Domain: research infrastructure | Skills for cloud compute, data provenance and rerun, GPU acceleration and workflow pipelines. | `K-Dense-AI/scientific-agent-skills` |
| 191 | Domain: research methodology | Skills for brainstorming, hypothesis generation and refinement, critical thinking, scenario analysis, multi-perspective deliberation, grant writing and protocol drafting. | `K-Dense-AI/scientific-agent-skills` |
| 192 | Domain: regulatory and quality standards | Skills for ISO evidence preparation and analytical method validation. | `K-Dense-AI/scientific-agent-skills` |
| 193 | Domain: locally installed scientific models | Skills that install and run a GPU-backed scientific model on the user's machine. | `mims-harvard/ToolUniverse` |
| 194 | Domain: software engineering packs | Skill families for backend, frontend, API, database, deployment and framework-specific patterns, security and testing. | `affaan-m/ECC` |
| 195 | Domain: business and content packs | Skill families for market research, investor materials, article writing, social content and OSINT investigation. | `affaan-m/ECC`, `K-Dense-AI/scientific-agent-skills` |

## 6. Research workflow

| # | Capability | What it does | Projects |
|---|---|---|---|
| 196 | Academic literature search | arXiv, PubMed, Semantic Scholar, OpenAlex, Crossref and similar indexes are searched for real papers. | `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher`, `aipoch/open-science`, `mims-harvard/ToolUniverse`, `K-Dense-AI/scientific-agent-skills` |
| 197 | Merged scholarly search | One query hits several scholarly sources and returns a single list deduplicated by DOI and title. | `jordan-gibbs/hyperresearch`, `mims-harvard/ToolUniverse`, `aiming-lab/AutoResearchClaw` |
| 198 | Citable non-paper sources | Clinical-trial registries, regulatory filings, economic series and open-access books are searched and tagged by type. | `jordan-gibbs/hyperresearch`, `K-Dense-AI/scientific-agent-skills` |
| 199 | Paper discovery | The library suggests new papers each day and finds related work by walking the citation graph. | `poco-ai/Agentero` |
| 200 | Reference manager integration | References are imported from Zotero, inserted as citations and exported as BibTeX. | `poco-ai/Agentero`, `aipoch/open-science`, `delibae/claude-prism`, `HKUDS/DeepTutor`, `Future-House/paper-qa`, `K-Dense-AI/scientific-agent-skills` |
| 201 | Code and dataset collection | Repositories, datasets and baselines are gathered and filtered by citations, maintenance, completeness and relevance. | `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw` |
| 202 | Literature screening | Papers are screened against inclusion criteria, optionally behind a human gate. | `aipoch/open-science`, `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills` |
| 203 | Paper question answering with page citations | Answers cite the paper and page range and can be checked beside the source. | `Future-House/paper-qa`, `HKUDS/DeepTutor`, `MODSetter/SurfSense`, `lfnovo/open-notebook`, `aipoch/open-science` |
| 204 | Evidence gathering with reranking | Each retrieved chunk is summarized and scored against the question, and only chunks above a cutoff are used. | `Future-House/paper-qa`, `assafelovic/gpt-researcher` |
| 205 | Multi-paper comparison | Several papers are referenced in one message so the agent compares their content and figures. | `poco-ai/Agentero` |
| 206 | Per-source digests | Structured knowledge cards are extracted from each paper, and a dedicated agent digests any single very long source. | `aiming-lab/AutoResearchClaw`, `jordan-gibbs/hyperresearch` |
| 207 | Metadata enrichment | Citation counts, journal, license, open-access status and BibTeX are fetched automatically for each paper. | `Future-House/paper-qa`, `jordan-gibbs/hyperresearch` |
| 208 | Journal quality scoring | Sources are scored against a journal reputation index with predatory-journal detection. | `LearningCircuit/local-deep-research`, `Future-House/paper-qa` |
| 209 | Retraction checks | Retracted papers are flagged, down-weighted and re-checked before a report ships. | `Future-House/paper-qa`, `jordan-gibbs/hyperresearch`, `LearningCircuit/local-deep-research` |
| 210 | Citation existence verification | Every reference is checked against identifier and title registries, and hallucinated ones are removed. | `aiming-lab/AutoResearchClaw` |
| 211 | Citation-to-sentence verification | A skeptical checker confirms that each cited source supports its sentence and that quoted text exists verbatim. | `jordan-gibbs/hyperresearch`, `aipoch/open-science` |
| 212 | Claim and number verification | Claims and numbers in generated text are traced to collected literature or real experiment data; unverified ones are flagged or removed. | `aiming-lab/AutoResearchClaw`, `jordan-gibbs/hyperresearch` |
| 213 | Contradiction finding | Contradictions and expert disagreements across sources, or against a given claim, are detected and ranked. | `Future-House/paper-qa`, `jordan-gibbs/hyperresearch` |
| 214 | Source independence audit | Syndicated or derivative copies are clustered so that they count as one source. | `jordan-gibbs/hyperresearch` |
| 215 | Source quality scoring | Each source gets a persistent quality score from type, usefulness, citation authority and graph centrality. | `jordan-gibbs/hyperresearch`, `assafelovic/gpt-researcher` |
| 216 | Open-access full-text recovery | When a paper is paywalled or blocked, a legal open copy is fetched, and the substitution and manuscript version are disclosed. | `jordan-gibbs/hyperresearch` |
| 217 | Claims index | Claims are extracted from sources into a searchable list of falsifiable statements with proof references. | `jordan-gibbs/hyperresearch`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 218 | Deep research pipeline | A planner writes sub-questions, parallel agents search and read, and a writer synthesizes a long cited report. | `assafelovic/gpt-researcher`, `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `HKUDS/DeepTutor`, `khoj-ai/khoj`, `tinyhumansai/openhuman` |
| 219 | Recursive research tree | Research recurses with configurable depth and breadth over concurrent branches. | `assafelovic/gpt-researcher` |
| 220 | Research depth tiers | The user or the system picks a quick summary, detailed research, a full report or a dissertation-scale run with matching budgets. | `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch` |
| 221 | Report register controls | Settings choose whether the report teaches, surveys, analyses or advocates, and how deep inference goes. | `jordan-gibbs/hyperresearch` |
| 222 | Adversarial critics with patch-only revision | Several critics attack the draft in parallel, and a tool-locked patcher may only apply small edits. | `jordan-gibbs/hyperresearch` |
| 223 | Coverage matrix | The question is split into atomic items and each is tracked for coverage. | `jordan-gibbs/hyperresearch` |
| 224 | Adaptive search-engine selection | The agent decides which engines to query and when to stop and synthesize. | `LearningCircuit/local-deep-research` |
| 225 | Hybrid source research | One run combines the web, local documents and MCP data sources. | `assafelovic/gpt-researcher`, `LearningCircuit/local-deep-research`, `khoj-ai/khoj` |
| 226 | Idea and hypothesis generation | Gaps and trends in the literature become candidate ideas or testable hypotheses. | `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `PKU-DAIR/AutoSci`, `K-Dense-AI/scientific-agent-skills` |
| 227 | Hypothesis co-creation | A workshop mode lets the human brainstorm, evaluate and refine hypotheses with the agent. | `aiming-lab/AutoResearchClaw` |
| 228 | Research tree with dead ends | A visible tree records competing directions, what each tried, dead ends and why the winner prevailed. | `PKU-DAIR/AutoSci`, `ARA-Labs/Agent-Native-Research-Artifact`, `K-Dense-AI/scientific-agent-skills` |
| 229 | Research capture as you work | Decisions, ablations, dead ends and configs are logged automatically during work. | `ARA-Labs/Agent-Native-Research-Artifact` |
| 230 | Predict-before-act discipline | The agent predicts before each action, tracks untried leads and passes a self-refutation gate before concluding. | `ARA-Labs/Agent-Native-Research-Artifact` |
| 231 | Agent-native research artifact | A paper, repo or notes compile into a structured package of claims, experiments, code, trace and evidence with cross-links. | `ARA-Labs/Agent-Native-Research-Artifact` |
| 232 | Shareable research package | A session exports as one file with branches, file versions, notebook records and evidence; the recipient imports it read-only or forks it. | `aipoch/open-science` |
| 233 | Provenance per artifact | Each figure or table shows its producing code, inputs, environment, execution history and a rerun recipe. | `aipoch/open-science`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 234 | Reproducibility manifests | Stage artifacts are checksummed and versioned in immutable manifests. | `aiming-lab/AutoResearchClaw`, `aipoch/open-science` |
| 235 | Rigor review before publishing | A reviewer skill checks epistemic rigor before results are trusted. | `ARA-Labs/Agent-Native-Research-Artifact`, `K-Dense-AI/scientific-agent-skills` |
| 236 | Ask the artifact | Grounded what-next, why and what-if questions are answered from a research artifact. | `ARA-Labs/Agent-Native-Research-Artifact` |
| 237 | Experiment design assistance | Experiment plans, baselines, datasets and a reproducibility checklist are proposed for human review. | `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher`, `PKU-DAIR/AutoSci`, `K-Dense-AI/scientific-agent-skills` |
| 238 | Experiment code generation | Multi-file experiment code is generated from a blueprint, with validation that blocks hard-coded metrics. | `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher` |
| 239 | Paper-to-code | A paper or technical document is turned into a working implementation. | `HKUDS/DeepCode` |
| 240 | Self-healing experiment runs | Experiments run in a sandbox, fail fast on bad values and are repaired and refined over several rounds. | `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher` |
| 241 | Domain-specialist experiment executors | Experiments route to field-specific agents such as physics, biology or statistics. | `aiming-lab/AutoResearchClaw` |
| 242 | Incremental experiments | New conditions are added to a finished run without redoing earlier work. | `aiming-lab/AutoResearchClaw` |
| 243 | Proceed, refine, pivot and branch | After analysis the system chooses to continue, tune or change direction, and can fork to explore several hypotheses, compare them and merge the best. | `aiming-lab/AutoResearchClaw` |
| 244 | Result analysis | Results are analysed statistically, by several agents, with charts. | `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher`, `PKU-DAIR/AutoSci`, `EvoScientist/EvoScientist` |
| 245 | Background quality watchdog | A monitor checks for invalid values, paper-evidence consistency and citation relevance during the run. | `aiming-lab/AutoResearchClaw` |
| 246 | End-to-end paper writing | Outline, section drafts and revision produce a full paper in a conference template. | `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `PKU-DAIR/AutoSci`, `EvoScientist/EvoScientist`, `K-Dense-AI/scientific-agent-skills` |
| 247 | Collaborative paper writing | Human and agent draft section by section, with review comments sent to the agent. | `aiming-lab/AutoResearchClaw`, `HKUDS/DeepTutor`, `poco-ai/Agentero`, `delibae/claude-prism` |
| 248 | Automated peer review | Reviewer agents score the paper on several dimensions against a checklist and detect generic AI prose. | `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills`, `delibae/claude-prism` |
| 249 | Rebuttal drafting | Responses to reviewers are drafted. | `PKU-DAIR/AutoSci`, `K-Dense-AI/scientific-agent-skills` |
| 250 | Encyclopedia-style article writing | A preset writes a cited Wikipedia-style article on a topic. | `Future-House/paper-qa` |
| 251 | Manuscript version control | Drafts are snapshotted, labelled, diffed and restored, optionally through GitHub. | `delibae/claude-prism`, `poco-ai/Agentero` |
| 252 | Research benchmarks | A benchmark suite or reproducible benchmark results measure research quality. | `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `LearningCircuit/local-deep-research`, `Future-House/paper-qa`, `aipoch/open-science`, `jordan-gibbs/hyperresearch` |
| 253 | Narrated research film | A recorded session or research trajectory becomes a narrated presentation or interactive process map. | `aipoch/open-science`, `ARA-Labs/Agent-Native-Research-Artifact` |

## 7. Learning & teaching

| # | Capability | What it does | Projects |
|---|---|---|---|
| 254 | Diagnostic before teaching | A short diagnostic uses answers, confidence and the learner's spoken or typed reasoning to find where understanding stops. | `amosblomqvist/learnharness` |
| 255 | Mastery gates | Progress is blocked until each type of knowledge is demonstrated. | `HKUDS/DeepTutor` |
| 256 | Visible dependency map | A map of prerequisites from the start to the goal is shown and adapts as the learner progresses. | `amosblomqvist/learnharness`, `HKUDS/DeepTutor` |
| 257 | Predict, explain, check loop | Each idea is taught by asking for a prediction, explaining and then checking, with confusions repaired. | `amosblomqvist/learnharness` |
| 258 | Separate practice sessions | Practice uses varied problems that do not name the idea, with adaptive hints and daily practice. | `amosblomqvist/learnharness`, `HKUDS/DeepTutor` |
| 259 | Guided learning | A step-by-step guided mode walks through a topic. | `HKUDS/DeepTutor` |
| 260 | Question bank | Questions are stored by category, bookmarked, referenced in chat and reused for practice. | `HKUDS/DeepTutor` |
| 261 | Quizzes with AI grading | Single-choice, multiple-choice and short-answer quizzes are graded in real time. | `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor`, `MODSetter/SurfSense` |
| 262 | Question and assessment generation | Questions and grouped assessments are generated from the material. | `HKUDS/DeepTutor` |
| 263 | Flashcards and review export | Flashcards are generated and exported to Anki and a calendar. | `MODSetter/SurfSense`, `HKUDS/DeepTutor` |
| 264 | Learning journal and dashboard | A dashboard and journal record what was studied, and the home screen suggests what to study next from memory. | `HKUDS/DeepTutor` |
| 265 | Living books | Sources compile into a book that streams while compiling, tracks progress, can be edited and shared, with a cost estimate first. | `HKUDS/DeepTutor` |
| 266 | Immersive reading | A document sits beside the conversation with page-by-page citations, or a PDF beside notes. | `HKUDS/DeepTutor`, `poco-ai/Agentero` |
| 267 | Annotations and highlights | Highlights, margin notes, select-to-translate and listen-to-selection, with notes linking back to the source passage. | `poco-ai/Agentero`, `HKUDS/DeepTutor` |
| 268 | Video-based learning | Videos and YouTube are studied in an immersive reading mode. | `HKUDS/DeepTutor` |
| 269 | One-click lesson generation | A topic or uploaded materials become a full lesson, through an outline the user can edit and confirm and then scenes. | `THU-MAIC/OpenMAIC` |
| 270 | Narrated slide scenes | Slides play with voice narration, spotlight and laser pointer. | `THU-MAIC/OpenMAIC` |
| 271 | Interactive lesson types | Lessons include 3D visualization, simulation, game, mind map and in-browser programming. | `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor`, `amosblomqvist/learnharness`, `molly554/whiteboard-ai-tutor` |
| 272 | AI teacher operates the interface | The teacher agent highlights elements, sets simulation conditions and gives hints inside the interactive. | `THU-MAIC/OpenMAIC` |
| 273 | Multi-agent classroom | AI teachers and AI classmates with personas teach, discuss, call on the learner and debate. | `THU-MAIC/OpenMAIC` |
| 274 | Ask about any lesson element | The learner asks about a specific slide element, interactive or drawing. | `THU-MAIC/OpenMAIC`, `molly554/whiteboard-ai-tutor` |
| 275 | Live whiteboard | The tutor draws and writes each step on a whiteboard in real time. | `THU-MAIC/OpenMAIC`, `molly554/whiteboard-ai-tutor` |
| 276 | Streamed drawing protocol | An open protocol streams narration plus drawing operations so that the first stroke appears within seconds. | `molly554/whiteboard-ai-tutor` |
| 277 | Interruption with board state | When the learner interrupts, the board state travels with the question and the tutor continues on the same board. | `molly554/whiteboard-ai-tutor`, `THU-MAIC/OpenMAIC` |
| 278 | Learner drawing exercises | The learner draws on the board and the tutor corrects the drawing in place. | `molly554/whiteboard-ai-tutor` |
| 279 | Draggable parametric widgets | Diagrams with draggable parameters let the learner predict, and the prediction is checked locally. | `molly554/whiteboard-ai-tutor` |
| 280 | Lesson replay and gallery | Lessons replay in a static player with speed control and a filterable gallery. | `molly554/whiteboard-ai-tutor` |
| 281 | Project-based learning | The learner picks a role and works through milestones and deliverables with mentor, planner and coder agents. | `THU-MAIC/OpenMAIC` |
| 282 | Verified programming projects | Programming projects are checked in an offline sandbox before being published to learners. | `THU-MAIC/OpenMAIC` |
| 283 | Course-building agent | A conversational agent plans curricula and creates, edits, reorders, inspects and repairs course pages with validated tools. | `THU-MAIC/OpenMAIC` |
| 284 | Teaching-style skills | Skills switch the lesson style (lecture, workshop, interactive, vocational). | `THU-MAIC/OpenMAIC` |
| 285 | Courses with an embedded tutor | Courses carry a small tutor and an ask-questions panel. | `HKUDS/DeepTutor` |
| 286 | Learner and guardian accounts | Learner profiles, guardian accounts and progress that follows across devices. | `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC` |
| 287 | Persistent tutor companions | A named companion with persona, own library, skills and private memory, reachable in chat apps. | `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC` |
| 288 | Study notebooks | Block notebooks hold notes, imported text, saved answers and AI-assisted notes. | `HKUDS/DeepTutor`, `lfnovo/open-notebook` |
| 289 | Step-by-step problem solving | A solver mode works through hard problems in steps. | `HKUDS/DeepTutor` |
| 290 | Math animation | Mathematical explanations are rendered as animations. | `HKUDS/DeepTutor`, `showlab/Code2Video` |
| 291 | Generated video lessons | A topic becomes a narrated, checked video lesson. | `showlab/Code2Video`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC` |
| 292 | Teaching-effectiveness evaluation | Generated lessons are scored for knowledge transfer, aesthetics and efficiency. | `showlab/Code2Video` |
| 293 | Marked-up visual explanations | Images are shown with arrows and labels, and figures are cropped out of PDFs. | `amosblomqvist/learnharness` |
| 294 | Course and lesson exports | Courses export as editable PPTX, a single offline HTML file, a resource pack, scripts, a ZIP that moves between deployments, or a PDF of each step's board. | `THU-MAIC/OpenMAIC`, `molly554/whiteboard-ai-tutor` |
| 295 | Lesson registry | A community registry shares skills and interactive lessons as inline cards. | `HKUDS/DeepTutor` |
| 296 | Mind maps | Mind maps are generated from sources or as a lesson type. | `MODSetter/SurfSense`, `THU-MAIC/OpenMAIC` |
| 297 | Lessons from chat apps | Classrooms are generated from a message in a chat app or an IDE. | `THU-MAIC/OpenMAIC` |
| 298 | Tutor model comparison | The same lesson from two models is shown side by side, with blind review. | `molly554/whiteboard-ai-tutor` |

## 8. Visualization & media outputs

| # | Capability | What it does | Projects |
|---|---|---|---|
| 299 | Charts | Data renders as charts in chat or reports. | `HKUDS/DeepTutor`, `MODSetter/SurfSense`, `K-Dense-AI/scientific-agent-skills`, `aiming-lab/AutoResearchClaw`, `THU-MAIC/OpenMAIC` |
| 300 | Mermaid and SVG diagrams | Diagrams are generated as Mermaid or SVG. | `HKUDS/DeepTutor`, `K-Dense-AI/scientific-agent-skills` |
| 301 | Diagrams on a real canvas | Natural language becomes an editable diagram on a diagram canvas. | `DayuanJiang/next-ai-draw-io` |
| 302 | Diagram types and export formats | Flowchart, sequence, ER, BPMN, journey-map and architecture diagrams with animated connectors, multi-page files and .drawio, PNG and SVG export. | `DayuanJiang/next-ai-draw-io` |
| 303 | Redraw from image or document | A screenshot, sketch, PDF, Markdown file or code is turned into a diagram. | `DayuanJiang/next-ai-draw-io` |
| 304 | Scoped and streamed diagram edits | AI edits only the selected shapes, streams changes with highlights and reads the user's manual edits. | `DayuanJiang/next-ai-draw-io` |
| 305 | Diagram version history | Version cards with thumbnails allow compare, restore and undo. | `DayuanJiang/next-ai-draw-io` |
| 306 | Render self-check | The agent looks at a screenshot or rendered preview of its own output and corrects layout problems. | `DayuanJiang/next-ai-draw-io`, `THU-MAIC/OpenMAIC`, `showlab/Code2Video`, `dwzhu-pku/PaperBanana` |
| 307 | Academic illustration pipeline | Method text and a caption become a paper figure through retrieve, plan, style, draw and critique agents. | `dwzhu-pku/PaperBanana`, `K-Dense-AI/scientific-agent-skills` |
| 308 | Parallel candidates with history | Many candidate figures are generated in parallel, each with a visible refinement timeline. | `dwzhu-pku/PaperBanana` |
| 309 | Image refinement and upscaling | A figure is edited by description, upscaled or re-proportioned. | `dwzhu-pku/PaperBanana`, `MODSetter/SurfSense` |
| 310 | Infographics | Infographics are generated in several types and styles. | `MODSetter/SurfSense`, `K-Dense-AI/scientific-agent-skills` |
| 311 | Publication figures | Comparison charts with error bars and confidence intervals are generated at print resolution by a figure agent. | `aiming-lab/AutoResearchClaw`, `K-Dense-AI/scientific-agent-skills`, `PKU-DAIR/AutoSci` |
| 312 | Illustrations inside reports | Images are generated or scraped and embedded inline in research reports. | `assafelovic/gpt-researcher` |
| 313 | Interactive HTML visuals in chat | Interactive pages and demonstrations render inside the conversation, full screen if wanted, and new visual types arrive as plugins. | `HKUDS/DeepTutor`, `amosblomqvist/learnharness` |
| 314 | 3D visualization | Concepts are shown as interactive 3D scenes. | `THU-MAIC/OpenMAIC` |
| 315 | Code-generated video | Videos are produced by generating executable animation code, with no video model. | `showlab/Code2Video` |
| 316 | Narrated video with captions | Video output carries narration, chapters, captions and subtitle files, and a queued service renders it to MP4. | `showlab/Code2Video`, `THU-MAIC/OpenMAIC`, `aipoch/open-science` |
| 317 | Podcast generation | Sources become a multi-speaker podcast with speaker profiles, script control and a transcript. | `MODSetter/SurfSense`, `lfnovo/open-notebook` |
| 318 | Posters | Scientific posters are produced in LaTeX or PPTX. | `K-Dense-AI/scientific-agent-skills`, `delibae/claude-prism` |
| 319 | Dashboards | The agent generates data dashboards. | `bytedance/deer-flow` |
| 320 | Research process map | A research trajectory renders as an interactive map or tree. | `ARA-Labs/Agent-Native-Research-Artifact`, `PKU-DAIR/AutoSci` |
| 321 | Artifacts centre | Generated artifacts are collected in one place. | `zhayujie/CowAgent` |

## 9. Engineering outputs (CAD, electronics, architecture, software planning)

| # | Capability | What it does | Projects |
|---|---|---|---|
| 322 | Parametric CAD from text | Parts and assemblies are written as code and exported as STEP, STL, 3MF and GLB. | `earthtojake/text-to-cad`, `K-Dense-AI/scientific-agent-skills` |
| 323 | 2D cut profiles | DXF profiles and flat patterns are produced for laser and waterjet cutting. | `earthtojake/text-to-cad` |
| 324 | Mechanisms | Joints and animations describe moving assemblies. | `earthtojake/text-to-cad` |
| 325 | Implicit models with sliders | Implicit-surface models expose a slider per parameter and mesh to printable files. | `earthtojake/text-to-cad` |
| 326 | Live viewer and CAD studio | The model updates in a viewer beside the chat; a desktop studio adds drawings, stress check, versions and hand editing. | `earthtojake/text-to-cad` |
| 327 | Circuit boards | Schematics and boards are placed and routed, rule-checked and exported as fabrication files. | `earthtojake/text-to-cad` |
| 328 | Manufacturability checks | Parts are checked for machining, sheet metal, moulding and 3D printing, with what to change. | `earthtojake/text-to-cad`, `K-Dense-AI/scientific-agent-skills` |
| 329 | Stress analysis | Finite-element analysis reports peak stress, safety factor and displacement drawn on the model. | `earthtojake/text-to-cad` |
| 330 | Engineering drawings | Dimensioned PDF sheets with views, hidden lines, hole callouts and a title block. | `earthtojake/text-to-cad` |
| 331 | Photoreal renders | Stills, turntables and films are rendered, with a draft before the final. | `earthtojake/text-to-cad` |
| 332 | Fabrication hand-off | Designs are checked against a cutting service, sliced for a printer or quoted by a fabrication service behind an approval gate. | `earthtojake/text-to-cad`, `K-Dense-AI/scientific-agent-skills` |
| 333 | Robot descriptions | URDF, SRDF and MJCF files are exported for robotics simulators. | `earthtojake/text-to-cad` |
| 334 | Cloud architecture diagrams | Architecture diagrams use AWS, Azure, GCP and Kubernetes icon sets. | `DayuanJiang/next-ai-draw-io` |
| 335 | Infrastructure code to diagram | Terraform, CDK or CloudFormation is turned into an architecture diagram. | `DayuanJiang/next-ai-draw-io` |
| 336 | Implementation planning and architecture | Planner and architect agents produce an implementation blueprint and design decisions before coding. | `affaan-m/ECC`, `aiming-lab/AutoResearchClaw` |
| 337 | Test-driven workflow | The agent records failing-test, passing-test and refactor evidence and checks coverage. | `affaan-m/ECC` |
| 338 | Fresh-context code review | Code is reviewed by a separate context or by specialized reviewer agents, including language-specific reviewers. | `affaan-m/ECC`, `OpenHands/OpenHands` |
| 339 | Issue triage | A GitHub issue is verified against the code, deduplicated, rated and answered, or split into tasks. | `affaan-m/ECC`, `OpenHands/OpenHands` |
| 340 | Build repair and test agents | Agents fix failing builds per language and write and run browser end-to-end tests. | `affaan-m/ECC` |
| 341 | Cleanup and docs upkeep | Agents remove dead code and update documentation and code maps. | `affaan-m/ECC` |
| 342 | Security review of code | A security reviewer runs an OWASP-style audit. | `affaan-m/ECC` |
| 343 | Coding-agent control centre | One self-hosted interface runs several coding agents on local, Docker, VM or cloud backends, each conversation in its own container. | `OpenHands/OpenHands` |
| 344 | Coding agent across surfaces | A coding agent works from terminal, web, desktop and CI against one shared session store. | `HKUDS/DeepCode`, `langchain-ai/deepagents` |
| 345 | Internal web apps | Agents build and publish internal apps scoped to chosen people. | `yc-software/qm` |
| 346 | Harness tuning agent | An agent audits and tunes the harness configuration itself. | `affaan-m/ECC` |

## 10. Collaboration & channels

| # | Capability | What it does | Projects |
|---|---|---|---|
| 347 | Multi-user isolated workspaces | Each user has a separate workspace or database, with admin-managed accounts and grants. | `HKUDS/DeepTutor`, `khoj-ai/khoj`, `LearningCircuit/local-deep-research`, `yc-software/qm`, `volcengine/OpenViking`, `hindsightai/hindsight` |
| 348 | Scopes per person, channel and bot | Every person, channel, shared chat and bot gets its own memory, files, permissions, schedules and sandbox. | `yc-software/qm` |
| 349 | Agent inside team chats | A shared agent lives in team channels, remembers what is discussed and speaks up when useful. | `volcengine/OpenViking`, `yc-software/qm` |
| 350 | Shared content with private state | Shared books, files or skills keep each person's progress and memory private. | `HKUDS/DeepTutor`, `yc-software/qm` |
| 351 | Admin policy console | Admins set allowed models, feature switches, sharing rules, quotas and access codes. | `yc-software/qm`, `DayuanJiang/next-ai-draw-io`, `THU-MAIC/OpenMAIC`, `LearningCircuit/local-deep-research`, `HKUDS/DeepTutor` |
| 352 | Sharing links | A conversation, comparison or published artifact is shared through a link, as an expiring snapshot or a scoped capability link. | `bytedance/deer-flow`, `molly554/whiteboard-ai-tutor`, `yc-software/qm`, `ARA-Labs/Agent-Native-Research-Artifact` |
| 353 | Public read-only showcase | Selected case studies are viewable without signing in. | `bytedance/deer-flow` |
| 354 | Guest pages and embeddable chat | Standalone guest pages and chat widgets expose an agent to outsiders, with guest management. | `zhayujie/CowAgent` |
| 355 | Messaging channels | The agent is reachable from chat apps (Telegram, Discord, Slack, WhatsApp, WeChat, Feishu, DingTalk, Signal, iMessage, Matrix and others). | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `bytedance/deer-flow`, `NousResearch/hermes-agent`, `zhayujie/CowAgent`, `tinyhumansai/openhuman`, `yc-software/qm`, `aiming-lab/AutoResearchClaw`, `THU-MAIC/OpenMAIC` |
| 356 | Email channel | The agent receives and answers email or delivers results by email. | `EvoScientist/EvoScientist`, `NousResearch/hermes-agent`, `tinyhumansai/openhuman`, `khoj-ai/khoj` |
| 357 | Cross-surface continuity | Identity, transcripts and settings carry across chat apps and the web. | `NousResearch/hermes-agent`, `yc-software/qm` |
| 358 | Device pairing | A pairing code connects a phone or second device to a running agent. | `zhayujie/CowAgent`, `aipoch/open-science` |
| 359 | Concurrent editing | Incremental saves preserve edits made by several people or agents at once. | `THU-MAIC/OpenMAIC` |
| 360 | Assigning agents to users | An admin assigns specific companions to specific users. | `HKUDS/DeepTutor` |
| 361 | Team skill and memory sharing | Skills and reviewed memories are shared with a team through grants or version control. | `yc-software/qm`, `affaan-m/ECC`, `aiming-lab/AutoResearchClaw` |
| 362 | Agent-to-agent context drop | A file or folder is handed to another agent through one URL. | `ARA-Labs/Agent-Native-Research-Artifact` |
| 363 | Projects and notebooks | Work is organized into projects, notebooks or workspaces with their own instructions and document shelf. | `bytedance/deer-flow`, `zhayujie/CowAgent`, `HKUDS/DeepTutor`, `lfnovo/open-notebook`, `LearningCircuit/local-deep-research` |
| 364 | Cross-device sync options | Data syncs through an account, object storage, WebDAV or Git, with one-way mirror backup and a remote knowledge base opened over SSH. | `poco-ai/Agentero`, `zhayujie/CowAgent` |
| 365 | Notifications and escalation | Task and pause notifications go to chat or webhooks, escalating through channels when nobody answers. | `aiming-lab/AutoResearchClaw`, `zhayujie/CowAgent`, `LearningCircuit/local-deep-research` |

## 11. Automation & operations

| # | Capability | What it does | Projects |
|---|---|---|---|
| 366 | Scheduled tasks | Recurring work runs on a cron schedule, including schedules written in natural language and runs graded against a rubric. | `EvoScientist/EvoScientist`, `NousResearch/hermes-agent`, `bytedance/deer-flow`, `zhayujie/CowAgent`, `HKUDS/DeepCode`, `khoj-ai/khoj`, `yc-software/qm`, `tinyhumansai/openhuman`, `OpenHands/OpenHands`, `aiming-lab/AutoResearchClaw` |
| 367 | Scheduled delivery and subscriptions | Topics or queries are followed, and digests or briefings are delivered to a chat platform or inbox on a schedule. | `NousResearch/hermes-agent`, `khoj-ai/khoj`, `LearningCircuit/local-deep-research` |
| 368 | Webhook-triggered agents | Inbound webhooks (for example from GitHub) start an agent run. | `bytedance/deer-flow`, `yc-software/qm`, `OpenHands/OpenHands` |
| 369 | App event triggers | Events in connected apps such as Slack, Linear, Notion or Datadog start the agent. | `tinyhumansai/openhuman`, `OpenHands/OpenHands` |
| 370 | Watches | Standing watches check a condition on a schedule and act when it changes. | `yc-software/qm` |
| 371 | Outbound lifecycle webhooks | The system emits webhooks when memory or run events happen. | `hindsightai/hindsight`, `aiming-lab/AutoResearchClaw` |
| 372 | Durable workflow graphs | Workflows with triggers, approval steps and resume after pause are drawn visually or drafted by the agent, with run history and dispatch controls. | `tinyhumansai/openhuman`, `OpenHands/OpenHands`, `bytedance/deer-flow`, `HKUDS/DeepCode` |
| 373 | Background tasks and task board | Long tasks run in the background with a board and completion notifications. | `HKUDS/DeepTutor`, `zhayujie/CowAgent`, `EvoScientist/EvoScientist`, `bytedance/deer-flow` |
| 374 | Batch runs | A CLI processes many papers, topics or figures in parallel. | `poco-ai/Agentero`, `showlab/Code2Video`, `dwzhu-pku/PaperBanana` |
| 375 | Trajectory generation for training | Batch runs produce compressed agent trajectories for model training. | `NousResearch/hermes-agent` |
| 376 | Doctor command | A diagnostics command checks installation, models, dependencies or a deployment directory. | `HKUDS/DeepTutor`, `bytedance/deer-flow`, `aipoch/open-science`, `NousResearch/hermes-agent`, `HKUDS/AI-Researcher`, `earthtojake/text-to-cad`, `mims-harvard/ToolUniverse`, `affaan-m/ECC`, `yc-software/qm` |
| 377 | Token and cost tracking | Tokens and cost are tracked per call, run or session and shown live or in a dashboard. | `amosblomqvist/learnharness`, `bytedance/deer-flow`, `HKUDS/DeepTutor`, `tinyhumansai/openhuman`, `assafelovic/gpt-researcher`, `HKUDS/AI-Researcher`, `Future-House/paper-qa`, `LearningCircuit/local-deep-research`, `jordan-gibbs/hyperresearch`, `NousResearch/hermes-agent`, `affaan-m/ECC` |
| 378 | Budget caps | A token or money budget pauses or blocks a run when crossed, with threshold alerts. | `HKUDS/AI-Researcher`, `aiming-lab/AutoResearchClaw`, `jordan-gibbs/hyperresearch`, `HKUDS/DeepCode` |
| 379 | Cost estimate before running | The expected cost is shown for approval before a large job starts. | `HKUDS/DeepTutor` |
| 380 | Tracing | Runs are traced to LangSmith, Langfuse or similar, with an operator policy for what may be traced. | `bytedance/deer-flow`, `langchain-ai/deepagents`, `assafelovic/gpt-researcher`, `LearningCircuit/local-deep-research` |
| 381 | Per-step telemetry | Each step records wall time, spend and yield. | `jordan-gibbs/hyperresearch`, `molly554/whiteboard-ai-tutor` |
| 382 | Harness step inspection | A companion tool inspects each harness step, replays failures and benchmarks. | `bytedance/deer-flow` |
| 383 | Evaluation harness | Built-in evals and benchmark runners score configurations, with pass metrics and leaderboards. | `affaan-m/ECC`, `LearningCircuit/local-deep-research`, `molly554/whiteboard-ai-tutor`, `tinyhumansai/openhuman` |
| 384 | Service metrics and admin CLI | Prometheus metrics cover model calls, tokens and latency, and an admin CLI handles migrations, repairs and stuck operations. | `hindsightai/hindsight` |
| 385 | Recycle bin and archives | Deleted chats go to a recycle bin and archives are recoverable until explicitly purged. | `HKUDS/DeepTutor`, `bytedance/deer-flow` |
| 386 | Data backup | Data is backed up or mirrored on a schedule. | `zhayujie/CowAgent`, `poco-ai/Agentero` |
| 387 | Setup wizard | A guided wizard configures models, harness targets and deployment, and the product can also be configured by asking it in chat. | `bytedance/deer-flow`, `volcengine/OpenViking`, `affaan-m/ECC`, `yc-software/qm`, `HKUDS/DeepTutor` |
| 388 | Prompt caching and optimization | Prompt caching lowers context cost, and one click rewrites a prompt. | `zhayujie/CowAgent` |

## 12. Platform, security & deployment

| # | Capability | What it does | Projects |
|---|---|---|---|
| 389 | Desktop apps | Native apps for macOS, Windows and Linux, some with in-app updates. | `EvoScientist/EvoScientist`, `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `amosblomqvist/learnharness`, `aipoch/open-science`, `delibae/claude-prism`, `poco-ai/Agentero`, `earthtojake/text-to-cad`, `DayuanJiang/next-ai-draw-io`, `NousResearch/hermes-agent`, `HKUDS/DeepCode`, `tinyhumansai/openhuman`, `volcengine/OpenViking`, `zhayujie/CowAgent` |
| 390 | Mobile access | Native mobile apps or a responsive phone layout. | `zhayujie/CowAgent`, `NousResearch/hermes-agent`, `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor` |
| 391 | Web, terminal and CLI surfaces | The same agent is available as a web UI, a terminal UI or a CLI. | `EvoScientist/EvoScientist`, `HKUDS/DeepCode`, `bytedance/deer-flow`, `NousResearch/hermes-agent`, `HKUDS/DeepTutor`, `tinyhumansai/openhuman`, `aipoch/open-science`, `dwzhu-pku/PaperBanana` |
| 392 | Headless JSON mode | A single-shot or streaming JSON CLI mode serves scripts and CI. | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `HKUDS/DeepCode`, `aipoch/open-science`, `HKUDS/AI-Researcher` |
| 393 | HTTP API | A REST or streaming API exposes the product's functions. | `HKUDS/DeepTutor`, `lfnovo/open-notebook`, `LearningCircuit/local-deep-research`, `OpenHands/OpenHands`, `hindsightai/hindsight`, `volcengine/OpenViking`, `THU-MAIC/OpenMAIC`, `zhayujie/CowAgent` |
| 394 | SDKs | Client SDKs in Python, TypeScript, Go or Rust. | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `aipoch/open-science`, `OpenHands/OpenHands`, `hindsightai/hindsight`, `volcengine/OpenViking`, `THU-MAIC/OpenMAIC`, `mims-harvard/ToolUniverse`, `LearningCircuit/local-deep-research` |
| 395 | Embeddable library and components | The core embeds in another program as a library, in-process server or UI components. | `tinyhumansai/openhuman`, `OpenHands/OpenHands`, `THU-MAIC/OpenMAIC`, `hindsightai/hindsight`, `bytedance/deer-flow`, `LearningCircuit/local-deep-research` |
| 396 | Self-hosting packages | Docker, Compose, Helm or one-line installers for self-hosting, plus one-click templates for common clouds. | `MODSetter/SurfSense`, `HKUDS/DeepTutor`, `bytedance/deer-flow`, `lfnovo/open-notebook`, `LearningCircuit/local-deep-research`, `hindsightai/hindsight`, `yc-software/qm`, `zhayujie/CowAgent`, `OpenHands/OpenHands`, `khoj-ai/khoj`, `EvoScientist/EvoScientist`, `assafelovic/gpt-researcher`, `DayuanJiang/next-ai-draw-io` |
| 397 | Offline and air-gapped operation | The product works without internet or an account, with assets inlined for intranets. | `MODSetter/SurfSense`, `DayuanJiang/next-ai-draw-io`, `THU-MAIC/OpenMAIC`, `hindsightai/hindsight`, `delibae/claude-prism` |
| 398 | Fully local models | Everything can run on local models. | `MODSetter/SurfSense`, `lfnovo/open-notebook`, `LearningCircuit/local-deep-research`, `tinyhumansai/openhuman`, `yc-software/qm`, `hindsightai/hindsight`, `molly554/whiteboard-ai-tutor` |
| 399 | N model providers / OpenAI-compatible endpoints | Twenty or more model providers, plus any OpenAI-compatible or Anthropic-compatible endpoint. | `DayuanJiang/next-ai-draw-io`, `lfnovo/open-notebook`, `hindsightai/hindsight`, `tinyhumansai/openhuman`, `zhayujie/CowAgent`, `LearningCircuit/local-deep-research`, `HKUDS/DeepTutor`, `THU-MAIC/OpenMAIC`, `aiming-lab/AutoResearchClaw`, `HKUDS/AI-Researcher`, `amosblomqvist/learnharness`, `K-Dense-AI/scientific-agent-skills` |
| 400 | Subscription sign-in | An existing Claude, ChatGPT or Copilot subscription is used instead of an API key. | `EvoScientist/EvoScientist`, `HKUDS/DeepTutor`, `aipoch/open-science`, `PKU-DAIR/AutoSci`, `hindsightai/hindsight`, `zhayujie/CowAgent`, `amosblomqvist/learnharness`, `volcengine/OpenViking` |
| 401 | Storage backends | Data can live in Postgres with pgvector, SQLite, object storage or other databases. | `THU-MAIC/OpenMAIC`, `hindsightai/hindsight`, `bytedance/deer-flow`, `lfnovo/open-notebook`, `khoj-ai/khoj`, `yc-software/qm`, `poco-ai/Agentero` |
| 402 | Interface languages | The interface is translated: 19 languages (open-notebook), 11 (OpenMAIC), 10 (DeepTutor), 4 (next-ai-draw-io, CowAgent), 2 (whiteboard-ai-tutor, DeepCode). | `lfnovo/open-notebook`, `THU-MAIC/OpenMAIC`, `HKUDS/DeepTutor`, `DayuanJiang/next-ai-draw-io`, `zhayujie/CowAgent`, `molly554/whiteboard-ai-tutor`, `HKUDS/DeepCode` |
| 403 | Authentication options | Anonymous single-user, password, shared access code, OAuth, OIDC, magic link, API key or signed-token gateway. | `khoj-ai/khoj`, `THU-MAIC/OpenMAIC`, `lfnovo/open-notebook`, `zhayujie/CowAgent`, `OpenHands/OpenHands`, `yc-software/qm`, `bytedance/deer-flow`, `LearningCircuit/local-deep-research`, `DayuanJiang/next-ai-draw-io` |
| 404 | Per-user encrypted database | Each user's data sits in its own encrypted database keyed by their password. | `LearningCircuit/local-deep-research` |
| 405 | Secure credential storage | API keys are encrypted at rest, kept in the OS keyring or kept only in the browser. | `lfnovo/open-notebook`, `aipoch/open-science`, `tinyhumansai/openhuman`, `LearningCircuit/local-deep-research`, `DayuanJiang/next-ai-draw-io` |
| 406 | Egress and privacy modes | A per-run scope restricts which engines, models and addresses may be contacted, and a privacy mode keeps everything local. | `LearningCircuit/local-deep-research`, `tinyhumansai/openhuman` |
| 407 | No telemetry | No analytics or usage data leaves the machine, or telemetry is opt-in. | `LearningCircuit/local-deep-research`, `mims-harvard/ToolUniverse`, `HKUDS/DeepCode`, `earthtojake/text-to-cad` |
| 408 | Prompt-injection defence | Fetched web text is fenced as untrusted data, and content screening can observe or block. | `jordan-gibbs/hyperresearch`, `yc-software/qm` |
| 409 | SSRF and rebinding protection | Outbound fetches and local servers are protected against SSRF and DNS rebinding. | `LearningCircuit/local-deep-research`, `THU-MAIC/OpenMAIC`, `OpenHands/OpenHands`, `jordan-gibbs/hyperresearch` |
| 410 | Credentials kept from the agent | Passwords and secrets are handed over outside the agent, secret files are blocked and prompts are scanned for keys. | `HKUDS/DeepTutor`, `aipoch/open-science`, `affaan-m/ECC`, `jordan-gibbs/hyperresearch` |
| 411 | Agent configuration security scan | A scanner audits prompts, hooks, MCP config, permissions and secrets, with a graded report and a CI gate. | `affaan-m/ECC` |
| 412 | Destructive-action gating | Destructive shell commands, deletions and payments stop for confirmation. | `affaan-m/ECC`, `EvoScientist/EvoScientist`, `tinyhumansai/openhuman` |
| 413 | Supply-chain security | Signed images, provenance attestations, SBOMs, dependency age filters, scheduled scans and hardened non-root containers. | `LearningCircuit/local-deep-research`, `OpenHands/OpenHands`, `K-Dense-AI/scientific-agent-skills`, `affaan-m/ECC` |
| 414 | Audit log and log redaction | Security-relevant actions and MCP calls are recorded, and sensitive values are removed from logs. | `yc-software/qm`, `affaan-m/ECC`, `aiming-lab/AutoResearchClaw` |
| 415 | Quotas and billing | Per-user asset or usage quotas, with in-app credit purchase. | `THU-MAIC/OpenMAIC`, `DayuanJiang/next-ai-draw-io` |
| 416 | Themes and shortcuts | Dark mode, custom themes, theme files and keyboard shortcuts. | `DayuanJiang/next-ai-draw-io`, `HKUDS/DeepTutor`, `amosblomqvist/learnharness`, `zhayujie/CowAgent`, `delibae/claude-prism`, `THU-MAIC/OpenMAIC`, `LearningCircuit/local-deep-research` |
| 417 | Editable prompts | System and stage prompts are visible and editable by the user. | `amosblomqvist/learnharness`, `Future-House/paper-qa`, `aiming-lab/AutoResearchClaw` |
| 418 | Cross-harness installer | One installer sets up many agent apps, with tracked install state, repair, dry run and uninstall. | `affaan-m/ECC`, `volcengine/OpenViking` |
| 419 | Managed cloud option | A hosted version exists beside the open-source one. | `hindsightai/hindsight`, `volcengine/OpenViking`, `zhayujie/CowAgent`, `jordan-gibbs/hyperresearch`, `THU-MAIC/OpenMAIC` |
| 420 | Host extension hooks and layered configuration | A host application adds its own accounts, tenants, storage or auth through extension points, and settings cascade from global to tenant to store with operator locks. | `THU-MAIC/OpenMAIC`, `hindsightai/hindsight`, `LearningCircuit/local-deep-research` |
| 421 | Workspace migration | Moving a workspace or deployment carries sessions, memory, schedules or courses with it. | `EvoScientist/EvoScientist`, `THU-MAIC/OpenMAIC` |

