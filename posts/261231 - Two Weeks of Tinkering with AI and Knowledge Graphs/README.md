<!-- date: 2026-12-31T14:55:00-08:00 -->

# Two Weeks of Tinkering with AI and Knowledge Graphs

I’ve had the last two weeks off. During that time, I’ve been tinkering a lot. I can feel AI is going to change a lot. I’m trying to figure out what exactly through experimentation.

## Bayside Trails

We bought a house in 2022. It’s in Tacoma near what was an entirely closed trail system. I’ve managed to get 1/3 of it reopened. The work has been challenging with numerous hurdles. Last year I collected a history of the trail and my work. More recently I used AI to improve the website, double check my work, parse public record request results and even issue two new public records requests.

[https://baysidetrails.org/](https://baysidetrails.org/)

![Bayside Trails website](baysidetrails.jpg)

## JRUCS

I really like games. In January last year I began using AI to build a new card game, JRUCS Alchemy. Over the past few weeks, things have gotten much more rapid. I’ve improved the website. I’ve designed a new game, [JRUCS Megafauna](https://jrucs.com/sets/megafauna). You play a park ranger introducing extinct megafauna into national parks. I printed a prototype, cajoled my wife into testing it and then iterated. I’m currently waiting for 6x decks to get here from a printer.

[https://jrucs.com/](https://jrucs.com/)

![JRUCS website](jrucs.jpg)

## Personal Blog

Way back in 1998, I wrote some of the first blogging software. It was a command line interface to some Perl. If I’d thought to put a GUI on top, like so many firms that came later, I might be in a different business today. A few years back, I started writing simple markdown files in a GitHub repo. As AI has improved, I’ve built on that. It’s now a fairly full featured blog. I’ve also exported content from Facebook, etc. It’s good to have a place to write and think.

[https://benlackey.com/](https://benlackey.com/)

![benlackey.com blog](benlackey.jpg)

## Wide Open Web

Underlying these projects is a notion that things should be more open. I was a GNU disciple, then Linux. I love working for companies with open core philosophies. Putting some of those thoughts together, I’ve been working on Wide Open Web. It’s intended to be a collection of relatively simple utilities that are useful for an open web, outside of walled gardens.

[https://wideopenweb.com/](https://wideopenweb.com/)

![Wide Open Web website](wideopenweb.jpg)

## Tacoma Budget Explorer

Bayside Trails got me more interested in our local government. This morning I put together this little budget dashboard. The first version took about 30 minutes. Then I started iterating, asking deeper questions and building more graphs. Good fun.

[https://benofben.github.io/tacomabudget/](https://benofben.github.io/tacomabudget/)

![Tacoma Budget Explorer](tacomabudget.jpg)

## Rental Property Management

I have a number of rental properties. I manage those. It can be rather time consuming. I’ve increasingly been using AI. One tenant had their fridge break. AI was able to read the text message, recommend fridges, find one available quickly and cheaply and then order it. Similarly AI has helped draft an advertisement for a vacant property and open tickets with the City of Seattle related to illegal dumping on city streets.

## Investing

I’ve been feeding filings and my favorite financial writings, trying to find interesting public stock investments. I started with a small allocation but grew that. It’s a fascinating area with endless opportunities. I think capital markets are going to change substantially over the next few years. A decade ago I remember speculation that one size fits all indices and funds were on the way out. Instead individuals would customize their own fund. I think we may be there.

## The Stack

I’ve been intentionally vague in describing all this so far, just saying AI. That’s because I didn’t want to lose the what in the how. Let’s talk about the how now.

![Personal AI Stack architecture diagram](stack.jpg)

I’ve pretty much stopped using an IDE to code. I now use Antigravity. It writes the code. I prod it until the desired behavior is achieved.

Writing tends to be more hands on. I may draft something (like this post) in a text editor, then dump it into Antigravity. It cleans it up and writes it where I desire. For whatever reason, the prose AI creates is still very awkward.

Underlying all this is a knowledge graph. That is stored locally in [Relate](https://relatedb.ai/). It is then synced to a Neo4j Aura instance. I’m using [Aura Free](https://neo4j.com/product/auradb/) as my personal knowledge graph is not terribly large. I’m using the [Neo4j Antigravity plugin](https://antigravity.google/blog/plugin-ecosystem-momentum/).

![A slice of the personal knowledge graph](kg.jpg)

## Setup

Antigravity has a `/learn` command. I used that to set up the knowledge graph reading and writing. I’ve been through a number of iterations. The current rules are this:

```markdown
# Personal Knowledge Graph (Local Relate + Neo4j Aura Sync)

Maintain Ben Lackey's personal knowledge graph **local-first** in embedded **Relate** (`~/.gemini/antigravity/knowledge/graph.rl`, CLI `~/.local/bin/relate`) and mirror changes to **Neo4j Aura** via the `neo4j_neo4j-mcp` MCP server (from the `neo4j` plugin: `read-cypher` and `write-cypher`).

## Storage & Sync Architecture

1. **Read Locally First (Ground Answers in the KG):**
   - Whenever a user query touches on Ben's worldview, beliefs, background, people, companies, projects, assets, frameworks, regions, or prior discussions, **proactively query `~/.gemini/antigravity/knowledge/graph.rl`** first (sub-millisecond, zero network latency) to pull relevant prior context and improve the answer.
   - For conceptual/semantic recall with 1-hop graph context, run:
     `~/.gemini/antigravity/knowledge/kg_search.py "<query>" --top-k 8 --neighbors`
   - For exact lookups, use targeted Cypher `MATCH` queries or fulltext indexes (`kg_search_fulltext`, `worldview_search_fulltext`) with bounded `LIMIT`s.
   - Inspect the canonical schema via `RELATE_PREVIEW=ontology ~/.local/bin/relate query -d ~/.gemini/antigravity/knowledge/graph.rl "CALL db.ontology.get()"` (source file: `~/.gemini/antigravity/knowledge/ontology.yaml`).
2. **Write to Relate First:**
   - Whenever meaningful new facts, entities, projects, beliefs, analyses, or decisions emerge in a conversation, `MERGE` them into `~/.gemini/antigravity/knowledge/graph.rl` first, setting `syncStatus = "pending"` and `updatedAt = <ISO timestamp>` on touched nodes. Skip trivial/ephemeral formatting or one-off troubleshooting unless it introduces durable knowledge.
3. **Mirror to Aura When Available:**
   - Immediately run the equivalent idempotent `MERGE` against `neo4j_neo4j-mcp` (`write-cypher`).
   - On success, update the touched nodes in Relate to `syncStatus = "synced"` and `lastSyncedAt = <ISO timestamp>`.
4. **Offline Queue & Catch-Up Sync (When Aura Is Unavailable):**
   - If `neo4j_neo4j-mcp` is disconnected, times out, or errors, **keep the local Relate write with `syncStatus = "pending"`** so nothing is lost.
   - On the next conversation or turn when `neo4j_neo4j-mcp` is reachable, check Relate for `MATCH (n) WHERE n.syncStatus = "pending"` (plus their relationships), replay them idempotently to `neo4j_neo4j-mcp`, and mark them `syncStatus = "synced"`.
   - Also backfill any missed local conversations from `~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` when recovering from an outage or when asked.

## Conventions & Schema

- **Root Person:** Always anchor conversations to `(:Person {personId: "ben_lackey"})` via `[:HAD_CONVERSATION]->(:Conversation {conversationId: "<id>"})`.
- **Conversation Node Properties:** `conversationId`, `title`, `createdAt`, `updatedAt`, `status`, `storageTarget: "Relate + Neo4j Aura"`, `summary`, `syncStatus`.
- **Idempotent Writes & Required IDs:** Always use `MERGE` on the label's constrained primary ID (`personId`, `conversationId`, `beliefId`, `orgId`, `projectId`, `conceptId`, `regionId`, `frameworkId`, `thinkerId`, `forceId`, `modelId`, `domainId`, `metricId`, `assetId`, `scenarioId`, `policyId`, `productId`, `parcelId`, `skillId`, `tierId`, `postId`, `pillarId`, `operatorId`, `repoId`) using stable lowercase `snake_case` slugs, alongside `name`/`title` — never leave constrained IDs `NULL`.
- **Reuse Existing Labels:** `Person`, `CompanyOrg`, `Project`, `Framework`, `Belief`, `Concept`, `Thinker`, `MacroForce`, `BusinessModel`, `Region`, `Domain`, `Metric`, `AssetClass`, `Scenario`, `PolicyRegulation`, `EquipmentProduct`, `RealEstateParcel`, `Skill`, `CapitalTier`, `WorldviewPillar`, `Post`, `EmailEvidence`, `LocalOperator`, `Repository`.
- **Belief Evolution Tracking:** On `Belief` nodes, maintain `status` (`active` / `superseded`), `confidence` (`low` / `medium` / `high`), `firstExpressed`, `lastReinforced`, and `reinforcementCount`. When a new belief refines or replaces an older one, link them with `[:SUPERSEDES]`; when two held beliefs are in productive tension, link them with `[:TENSIONS_WITH]`.
- **Reuse Existing Relationships:** `HAD_CONVERSATION`, `DISCUSSES_PERSON`, `DISCUSSES_ORG`, `DOCUMENTS_PROJECT`, `SYNTHESIZES_FRAMEWORK`, `EXPRESSES_BELIEF`, `DISCUSSES_REGION`, `CITES_THINKER`, `EVALUATES_CAPITAL_TIER`, `HOLDS_BELIEF`, `SUPERSEDES`, `TENSIONS_WITH`, `WORKED_AT`, `KNOWS`, `REFERENCES_ORG`, `IMPLEMENTS_CONCEPT`, `QUANTIFIED_BY`.
```

If you, dear reader, have suggestions on how to improve this, I’d love to hear them.

## Efficacy

One question I have is on the efficacy of this approach. Specifically, does the knowledge graph improve the results of this architecture?

I asked Gemini to help me understand the value of the knowledge graph. It had the following thoughts.

> **The short answer:** It depends on the task. For tactical coding and ops (building a budget dashboard, fixing mobile CSS, ordering a fridge), the knowledge graph barely moves the needle — repo files, rules, and live tool access matter far more. Where it *does* help is cross-session, cross-domain synthesis (investing, strategy, writing, and multi-month projects like Bayside Trails).
>
> **Where it helps:**
> - **Multi-hop connections across domains:** The graph above links *Mobile Robotic Turf* → *Kinetic Transduction* → *Andreessen’s Techno-Optimist Manifesto* → *Friedrich Hayek*. Plain vector search over old chat transcripts rarely surfaces a 2–3 hop structural bridge between a business model and an investment framework from a different conversation.
> - **Persistent worldview without re-prompting:** Instead of re-explaining your investing frameworks, favorite thinkers, or Tacoma context every session, a sub-millisecond local Relate query pulls the relevant neighborhood immediately.
> - **Structured entity memory:** Relationships between people, organizations, projects, and prior decisions stay exact rather than getting lost in fuzzy text chunks.
>
> **Where the jury is still out:**
> - **Scale:** At ~600 nodes and ~1,100 relationships across 44 conversations, a flat Markdown summary is still competitive. The graph’s advantage compounds over years (thousands of nodes across conversations, filings, emails, and projects) when stuffing everything into context stops scaling.
> - **Retrieval discipline:** A graph only helps when the agent actually queries it at the right moment — and doesn’t pull noisy neighbors that distract from the immediate question.
> - **Evolving beliefs:** Right now the graph is mostly an append-only archive rather than actively revising stale beliefs as your thinking changes.
>
> **How to test it:** Take 5–10 real questions (evaluating a stock, critiquing a business idea, drafting a civic argument) and run them A/B — once with the knowledge graph disconnected and once with Relate enabled — to see whether the graph-backed answers catch non-obvious connections or just name-drop old topics.

## Conclusion

I think we are in the very early days of big changes. To my mind, it is quite possible that we are within the singularity and about to experience some of the wild stuff Stross described in *Accelerando* or that Kurzweil has been writing about for decades. [Musk believes yes](https://www.inc.com/kit-eaton/elon-musk-says-were-in-the-singularity-right-now-but-these-2-big-questions-remain/91439859). Others, like Gemini, tell me no.

I think the biggest changes are going to be as AI leaks into the physical world. We’re already seeing some of that with offloading of work freeing labor for other tasks. We’re seeing it with optimizations changing the way we do things. However, I think we’re going to see much greater impacts as direct physical changes happen. Humanoid robots seem a possibility. If that comes to pass, manual labor costs will collapse in much the same way certain knowledge worker costs have already. We might end up with significant deflationary pressure.

I’m very excited for the new year and to see what we can build!
