<!-- date: 2026-12-08T19:26:43-08:00 -->

# Personal and Enterprise Knowledge Graphs

![](cover.jpg)

Intelligence works better with memory.  AI is no different.  We’re seeing a bifurcation in that memory:

1. Enterprise knowledge graphs
2. Personal knowledge graph

## Enterprise Knowledge Graphs

Enterprise knowledge graphs map the institutional knowledge of a company.  That allows requests to route across systems, aggregating data and reasoning in ways not otherwise possible.

The image below shows a reference architecture for such an enterprise knowledge graph.

![Enterprise Knowledge Layer Agentic Architecture](01.jpg)
*Enterprise Knowledge Layer Agentic Architecture*

## Personal Knowledge Graphs

Personal Knowledge Graphs are scoped to an individual.  They represent conversations, people and ideas that an individual interacts with and attempts to relate.  They serve as memory, carrying knowledge across time and context horizons.

## How it works…

Neo4j is the leading graph database.  It supports both these models.  It’s well integrated into Google Antigravity, making it easy to get started.

I’ve been using Antigravity both for my professional work and for personal endeavors.  In each case, I back it with a knowledge graph that acts as memory across our interactions.

Configuring Neo4j in Antigravity is simple.

You’ll need a running Neo4j Aura instance.  You can procure that through the Google Cloud Marketplace [here](https://console.cloud.google.com/marketplace/product/neo4j-mp-public/neo4j-aura).

Then you’ll want need Antigravity App. If you don’t have it, you can download [here](https://antigravity.google/).

Once installed, select customizations in the upper left.  Select the Neo4j plugin, enable it and then configure it.

![Configuring the MCP Connection](02.jpg)
*Configuring the MCP Connection*

The configuration will use your Google social authentication to connect to Neo4j Aura.

There’s one last step.  We’re going to tell the AI to use the knowledge graph.  You’ll want to use the /learn keyword so it remembers across sessions.  I’m still working on improving the prompt.  Something like this seems to work well:

> /learn use the Neo4j MCP server to store a knowledge graph of all our conversations.  Reference that knowledge graph as memory in future conversations. If the database connection drops, catch up on the knowledge graph when it reconnects.

One thing I’ve been doing is feeding in the works of some of my favorite authors and then asking them for advice.  As an example, [Ray Dalio’s books are available as PDFs on his website](https://economicprinciples.org/downloads/How-Countries-Go-Broke.pdf?direct=1). [Howard Marks has his memos available](https://www.oaktreecapital.com/insights).  I’ve got a long list of other favorites.

One section of knowledge graph resulting from these conversations is visible here:

![A small section of our graph](03.jpg)
*A small section of our graph*

Here’s a closer in view.  In that graph, you can see a node for another favorite piece of mine, the [techno optimist manifesto](https://a16z.com/the-techno-optimist-manifesto/) by Andreessen.

![Zooming in on the knowledge graph](04.jpg)
*Zooming in on the knowledge graph*

Viewing the same graph in Bloom gives us an idea the complexity of these knowledge graphs and the breadth of node and relationship types within them.

![Viewing the knowledge graph in Bloom, Neo4j's BI tool](05.jpg)
*Viewing the knowledge graph in Bloom, Neo4j's BI tool*

I’ve been fascinated by how memory can give more complex longer lived conversations with AI, leading to deeper insights. As they develop nuance, leveraging a knowledge graph, they’re increasingly able to perform autonomously, running longer lived tasks with better results.

## Using Relate at the Edge

This example shows some of what can be done with Antigravity and Neo4j Aura.  We’re also really excited about Relate.  This is a new lightweight graph database created by Neo4j.  It’s designed to run at the edge, embeddable in agents and in environments such as Antigravity.

To do so, simply navigate to [https://relatedb.ai/](https://relatedb.ai/). Copy the prompt and paste it into Antigravity.  From there you can try a prompt such as:

> /learn use the local Neo4j Relate to store a knowledge graph of all our conversations.  Reference that knowledge graph as memory in future conversations.  Sync it periodically with the Neo4j Aura instance we have available through MCP.

## Conclusion

While there is much debate about the future of AI, the consensus is we are only at the beginning.  I’m very excited to see how memory and knowledge graphs can enable AIs with deeper understanding and nuance.  It’s been fun to watch them develop personality.

As an example, here’s a little quip virtual Howard Marks pulled from a memo that I enjoyed:

> I consider artificial intelligence the most consequential—and least predictable—development for investors in at least a generation.

I’m so curious to see what we build and where this technology takes us!

*Originally posted on [LinkedIn](https://www.linkedin.com/pulse/personal-enterprise-knowledge-graphs-ben-lackey-4ajtc/).*
