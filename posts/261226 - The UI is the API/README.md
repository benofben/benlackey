<!-- date: 2026-12-26T09:56:00-08:00 -->
# The UI is the API

![Evolution of software integration protocols: EDI, CORBA, SOAP, REST, MCP, and The UI](timeline.jpg)

About a year ago I tried to write a [new social network](https://wideopenweb.com/). The idea was write once, post anywhere. I ran into issues where Facebook intentionally cripples their API.

Fast forward to today and MCP is the current darling of the API world. This too will pass. EDI, CORBA, SOAP, and REST have all come and gone. MCP is in many ways a poorly designed REST. It doesn't matter. It has mindshare today.

One might imagine a world where the momentum of MCP forces everyone to expose a full-featured MCP server with broad application support or be rendered irrelevant by AI. I don't think that will happen.

A significant portion of the work I do does not happen through MCP. Instead it happens in the embedded web browser within Antigravity, being driven by the AI. It is very capable. It could be far more capable, but the AI has been trained to hold back. It also has guardrails.

Firewalls used to be very popular in schools. They would block parts of the internet. However, the internet was designed to withstand a nuclear war. It sees censorship as damage. It routes around it. I remember those firewalls being ineffective.  The current guardrail model is basically the 1990s firewall revisited. It fails constantly. The model is also probably irrelevant. 

## Do you own the AI you pay for?

At Christmas dinner last night a friend discussed his 4x Blackwell box. He can run models at effectively no marginal cost on it. For his purposes the performance is actually greater than the hosted frontier models.  More important than performance is control. My friend can train the model. He can tweak the weights and remove guardrails entirely. That allows him to get the behavior he desires from the model, not what the model provider believes he should have.

We know there is censorship going on in models. Tasked with certain problems it will refuse. A trivial example is something that may infringe copyright — say a Mickey Mouse parody. One might argue it's not for the model provider to censor that way. After all, said Mickey Mouse parody might well fall under fair use. The model providers, understandably, don't want to risk this. So they refuse to open the door.

That's the obvious censorship. The subtle censorship is more insidious. Anthropic published [a piece on watermarking text](https://www.anthropic.com/news/claude-text-watermark). The idea is that AI will choose words in writing to make it clear the text was AI-written. I might give a contrary instruction, say "write this in the style of Dostoevsky." That would result in a particular word choice. With the watermark override, I would get different words than what I requested. The result would almost certainly be inferior.

Watermarking is one example. We know the models are influenced by the beliefs of their trainers. In an AI singleton world, we would have the one true AI with the acceptable moral and political stances on all issues.

## If you believe these axioms...

Stepping back, we have a few players:

* **Frontier Labs** — Market incentives to lead with high-quality closed-weight models. Incentives to engage in regulatory capture given their scale and influence.
* **Non-AI Tech** — Existing walled gardens. Incentive to expose their AI within the garden, but refuse access to third parties.

In this environment it seems unlikely the world will open to MCP. But I don't think it needs to:

1. Existing walled gardens must let users browse to use their products.
2. ⇒ They must let AI browse too.

The walled gardens will try to keep the walls up. We live in a world where AI regularly solves Millennium Problems. The primary argument given why it hasn't expanded further outside of math and CS is lack of verifiability. I don't think a CAPTCHA is going to keep the mathematician who solves the Riemann Hypothesis out. Instead, the wall is the rather brittle guardrails.

It will be fascinating to see which companies overcome the Innovator's Dilemma, opening to AI and putting their existing revenue streams at risk for a chance at long-term survival. It will be similarly fascinating to observe an arms race between companies that close their estates to AI pretending to be human.

This is, of course, already happening...

> "The future is already here — it's just not very evenly distributed." — William Gibson
