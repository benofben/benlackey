<!-- date: 2019-05-19T12:00:00-07:00 -->
# Tech Startup Purchasing Decisions

![This is the tile floor at Olympia Coffee in Tacoma. I think it would make a nice seed for Conway's Game of Life.](cover.jpg)

I like thinking about what the tech stack at a small tech company might look like. Basically all the parts that don't matter... Best of breed is an approach that makes sense to me. Sure, you might save a bit going off brand, but the pain is likely not worth the savings. That's especially true when the off brand goes out of business and leaves you in an unpleasant situation. Similarly there are large scale integrated product stacks that might make sense for companies with 100,000 employees. I don't think a startup would get to realize that value.

Apparently I have a latent desire to be CIO at a 50 person tech startup. I find this surprising.

One of my favorite comments about CIOs --- sales people are always talking about selling to the CIO, getting to the CIO, etc. Do you know the name of the CIO where you work? Do they make purchasing decisions? My suspicion is they buy what the business recommends. Sell to the business, not IT. Anyway, I digress...

## Chat - Slack

This one is really easy. There are other chat thingies. Slack is the defacto standard. It also does cross company collaboration really well. I don't know why you would use anything else.

At one place I worked, various groups used Slack, Skype, HipChat and iMessage. It was a special kind of hell, a Babel of chat clients. Standardization is important.

## Mail, Word Processing, Document Management - GSuite

Anyone running their own mail server these days is out of their mind. I say this as someone who ran their own personal mail server until nearly 2010. You aren't going to do it better than Google. Even if you do, that's not going to benefit your core business.

Office used to be the standard. The GSuite stuff has been steadily whittling away for that for years. While Word is still the best way to do layout for a data sheet, the collaboration features are incredibly poor (yes, even with SharePoint). Contrast that with the sharing and live co-editing features in Google Docs.

With all your docs stored in Google Drive, you also sidestep the need for a content management system. Google can do a better job searching your content with ML than an intern tagging it manually in Documentum. There's a reason Yahoo! lost the search engine market.

## Video/Audio Conferencing - Zoom

This one is actually a bit competitive. The Google conferencing stuff has gotten a lot better. Skype seems to get worse every year. Somehow Webex went from the Kleenex of conferencing to dismal. Zoom seems to work most of the time. I also like that if you click the meeting link on a phone that doesn't have the app installed, it sends you to a webpage with an iPhone style dial in number.

## Expenses - Expensify

The worst expense system I even used was a custom Oracle Forms thing that TIBCO apparently co-developed with Accenture and then dogfooded, probably because no one else would use it. Concur is easily better than that. Expensify is a significant step beyond that. You scan receipts as you incur expenses (no more stapling, storing them, faxing them, etc). They then OCR them and enter in the value, date, etc. Apparently if the OCR doesn't work they send the receipts to Mechanical Turk. That has issues horrifying issues from a compliance perspective, but from a user perspective it's great. The time your employees save means they can spend more time actually doing their job.

## Travel Agency - None

Don't use an agency. I'm amazed they still exist. For employees that travel frequently, they're going to get better deals and service using the vendors they have status with. Changing a flight on Alaska with status is a quick call to the Gold/75k line and no fee. Introduce an agency and that now costs $50 and takes half an hour.

Similarly, let your employees use whatever credit card they want. It doesn't cost the company much, but it's a huge benefit to people who are on the road a bunch - to the tune of a free vacation a year. It's kind of like club but you don't need to fund it explicitly.

## Customer Relationship Management (CRM) - Salesforce.com

Yes, there are other CRMs. If you hiring even vaguely experienced reps, they are already familiar with Salesforce. You'll save yourself a lot of pain not forcing them to learn something new. The ecosystem is also full of plugins.

## Marketing Automation - Marketo

Marketo seems to be the gold standard for marketing automation. Much like Salesforce, the people you hire are probably already familiar with it. Make their lives easy.

## Docusign

I don't quite know what category of software this falls under, but everyone should use it. Paper signatures today seem to exist either as a result of organizational incompetence or regulatory capture. In some cases, it's a combination of both! ...I'm looking at you real estate industry...

A few years ago, someone I know started in sales at Docusign. She was ecstatic about the sales calls she was going on. The customers loved the company and product. She said the conversations focused on how use cases could be expanded. It sounded like a lot of fun.

## Human Capital Management (HCM) - Workday

Workday seems to be the leader in this space. Most of the smaller companies I've worked at have used it. I suspect Workday is to HR what Salesforce.com is to sales. If you're hiring experienced HR people (and you should be), they are probably already familiar with Workday. Giving them the technology they're familiar with will allow them to focus on doing their job instead of trying to find a button on an unfamiliar form.

## Retirement Accounts

Almost everywhere I've worked uses Fidelity. I have no idea why. Prudential was pretty awful too. The absolute worst was Scottish Widows. Both their employees and their login page take the weekend off.

Use Vanguard. I'm very envious of friends who have their company retirement accounts there. The fees are lower. The fund options are reasonable. If you call in with an issue, they seem to actually want to help rather than have you go away or sell you something unrelated to your problem.

If you're setting up a retirement plan - make it a good one. The money you spend on that is worth an incredible amount to your employees. Have a match. An actual good match and vest it immediately. Trying to lock your employees into a job by screwing them on retirement is not nice. Lock your employees in by making the job amazing and the company a great place to work.

Allow post tax contributions. For 2019 that raises the max contribution from $19,000 to $56,000. That's an enormous benefit to your employees. I have no idea why all companies don't allow it.

## Version Control - GitHub

Yes there are other things. I don't know why you would use them. If you're debating whether a repo should be private or public, it should probably be public.

I'm also on the fence about ticketing. Jira is the standard and incredibly feature rich. At the same time, I think it's suffering from JWZ's law. I'm inclined to just use GitHub issues and drop Jira entirely. That also enables better collaboration outside your org, which is something everyone ought to be doing.

That dovetails into the question of how to manage your support desk. I've never been a support engineer and have no desire whatsoever to do that incredibly demanding and thankless job. My best guess from the outside in that Zendesk is the way to go. But, I don't feel terribly strongly about that.

## CI/CD - Circle CI

There are other things. From my fiddling around, I think this is the best one. I like the integration with GitHub and the as a service aspect.

## Hardware - BYOX and Expense It

I use a Mac. I'm currently using a MacBook Pro that probably cost over $2k even though I'd prefer a plain old MacBook that would be half that. The cheaper laptop has a better battery life and I could actually open it all the way on a plane. I don't care about hardware spec since any real computing I do happens on a cloud and has for at least the last five years. In fact, for me, fancier hardware is probably worse because it kills the battery faster. Buying an expensive laptop I don't want illustrates the stupidity of central hardware purchasing.

I've thought about schemes where you give people $2k/year or something for a hardware budget to spend as they please. There's a better model - trust. Trust your employees. Let them buy the hardware they need and expense it. If a sales guy wants to use a Surface, fine let them. If a dev prefers a Lenovo with some crusty flavor of BSD, enable them to use the platform they like. If a dev works better with 50" of screen real estate, I guarantee their increased productivity is worth the minimal cost of some more screens. Whatever you do, don't make your employees go through a procurement process for a USB cable. If someone needs an IntelliJ or MSDN license, make it easy for them to get it so they can get back to doing productive things.

Many companies are already doing BYOD for phones. I've seen a lot of companies handle that by paying $100/month toward a plan. BYOD for tablets is pretty common, to the extent that people use tablets. It seems inevitable that is going to expand to laptops.

In larger companies, it's also happening with clouds, where individual business units effectively BYOC. Nearly five years ago now, I was working with a trading desk at a well known bank doing exactly that because corporate IT was so far behind the curve. Traders are so incentivized for an edge, they seem to always embrace the latest stuff first.

That brings us to the subject of clouds, one near and dear to my heart. The reality is the cloud you choose is going to be a result of what you're actually trying to build. If your customer base is on AWS and you need to be near them from a latency perspective, you're going to be on AWS too. If you're building Dynamics and Office plugins, you already made your choice of platform. OCI runs Oracle stuff well and it seems to work very well for HPC use cases. I'm really excited about how tools from the ISV ecosystem I'm familiar with can be used in conjunction with LOB applications like ERP and the POS stuff from the Micros acquisition. I suspect if you're operating a business in mainland China, Alibaba may even be a sensible choice.

If not otherwise constrained by tech stack, market presence, sales alignment... (basically all the important things) then GCP would be my go to. I love BigQuery. Though, it does make me wonder which cloud vendor is going to be the first to crack the problem of a multi-tenant serverless operational database as a service (No, DynamoDB doesn't count because I'm paying for read/write units, not getting scale automatically...).

The single sign on experience in GCP is amazing. The SSH console in the web browser is really great (yeah, I know Azure has one. This one is better). There are a bunch of things about GCP that make it a really nice user experience. They don't seem so great at the whole Enterprise but they seem to be working to improve that.

A friend who was previously at AWS and is now at GCP pointed out -- every vendor here is on an exponential growth curve. The important thing isn't current market share or revenue, rather the slope of that curve.

It's become more clear who the players are -- AWS, Azure, GCP, OCI, Alibaba and IBM from my perspective. Though, if you change your definition of the market a bit, companies like Salesforce.com fit the bill too. I don't think it's yet clear what kind of equilibrium this will settle into.

## Location - Tacoma

If I were going to start a tech company, I'd stick it in Tacoma. I really like Tacoma as a city. It's basically Seattle before all the techies ruined it (yes, I'm aware of the irony). I also think you could recruit heavily from AWS and Azure, pitching better quality of life. A Tacoma HQ also gives you driving access to the top four cloud providers - AWS, Azure, GCP and OCI. That comes in handy if you're working to build out partnerships like so.

The companies I've most enjoyed working with have a lively core office and a bunch of remote workers. I suspect that model could work quite well with a Tacoma HQ.

## Conclusion

The overall theme here is to pick processes and technologies that make life easy for your employees and save them time. People are way happier (and as a result more productive) if they feel like they're doing something useful. It's incredibly difficult to feel productive when you're fighting with a fundamentally broken business process or application. It's even more poisonous if it seems no one cares or there is no desire to fix the issue. Avoiding that situation is relatively easy and pays huge dividends.

---
*Originally published on [LinkedIn](https://www.linkedin.com/pulse/tech-startup-purchasing-decisions-ben-lackey/).*
