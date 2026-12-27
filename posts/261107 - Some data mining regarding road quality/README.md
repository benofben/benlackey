<!-- date: 2026-11-07T16:50:49-08:00 -->

# Some data mining regarding road quality...

Here's a plot from Gemini showing mid size US cities and road condition.  Our roads are not great.  But we're above the trend line.

The 72.6 number is interesting.  I poked Gemini on it a bit.  That's its guess on a system wide current average.  More on that later...  That's higher than numbers such as 67 weighted average from the 2023 survey.  As humans do, I tend to weight my personal experience of poor North End streets higher, dismissing that the broader city has improved as I have not experienced those improvements.

![](01.jpg)

I know Tacoma has a comparatively large budget.  That got me wondering what the numbers would look like out of total budget.

![](03.jpg)

I enjoyed this little Gemini insight:

"**Absence of Overall Budget Correlation ($R\^2 \\approx 0.00$):** Unlike dedicated road maintenance spending—which tracks pavement condition fairly consistently—overall city spending has almost no predictive power over road condition. High overall municipal budgets typically reflect broad operational responsibilities (such as municipal utilities, public health/safety networks, or debt service) rather than infrastructure prioritization."

That is to say, some cities can deliver higher quality roads with less tax by spending less on other items.  However, we seem to get reasonable value for our money on our road spending overall.

That then led me to wonder if North End streets really are bad or if it's just my imagination.  Gemini helpfull pointed me at some geojson files at data.tacoma.gov.  I then set about using Antigravity to write code to munge it.

Antigravity got the rather bright idea to combine the PCI survey with the council district maps and reason through that.  I got this.

|Neighborhood|Segments|Centerline Miles|Lane Miles|Area-Weighted PCI|% Good (70–100)|% Fair (41–69)|% Poor (0–40)|
|:-|:-|:-|:-|:-|:-|:-|:-|
|**West End**|1,414|96.4 mi|255.8 mi|**63.1**|52.3%|24.9%|22.8%|
|**Eastside**|1,790|97.8 mi|248.9 mi|**62.9**|53.3%|21.1%|25.6%|
|**North East**|834|60.7 mi|162.5 mi|**62.4**|54.9%|18.5%|26.6%|
|**Central**|1,331|70.4 mi|204.3 mi|**59.3**|38.8%|38.0%|23.2%|
|**North End**|**2,440**|**112.0 mi**|**281.6 mi**|**59.1**|**43.3%**|**30.3%**|**26.4%**|
|**South End**|2,108|126.3 mi|341.0 mi|**57.0**|40.4%|28.9%|30.7%|
|**South Tacoma**|1,547|96.2 mi|296.5 mi|**53.6**|36.0%|28.4%|35.6%|
|**New Tacoma**|1,033|68.4 mi|232.1 mi|**51.2**|32.2%|25.5%|42.4%|

So, if this little exercise in vibe coded geopandas is to be believed, the North End is roughly on par with the rest of the city for road quality.  The average is also lower than what Gemini had guessed.  Of course, that perhaps still correct as these numbers are from a 2023 survey.  So presumably things have improved since.

This got me curious what the numbers say about near our house because my truck's suspension says not good.

|Distance Radius|Rated Segments|Area-Weighted PCI|Simple Mean PCI|Condition Breakdown|
|:-|:-|:-|:-|:-|
|**Within 500 ft** (\~1 block walk)|17|**35.25** (Poor)|37.06|8.7% Good|
|**Within 1,000 ft** (\~2–3 blocks)|54|**44.30** (Fair)|45.69|26.2% Good|
|**Within 1/4 mile** (1,320 ft)|88|**46.43** (Fair)|48.88|28.8% Good|
|**Within 1/2 mile** (2,640 ft)|274|**50.04** (Fair)|53.48|30.1% Good|

I'm reminded a bit of the story of the blind man and the elephant.

![](02.jpg)

I've been complaining about our roads for a few years now.  Sure enough they're hot garbage.  And, due to the equity index, investment is not forthcoming.  As proof of that, here's a ticket I opened back in 2025 that the city disabled comments on and ignored.  [https://seeclickfix.com/issues/20285485](https://seeclickfix.com/issues/20285485)

Happily, things in the broader city seem to be going better.  That's nice.

*Originally posted on [r/TacomaPolitics](https://www.reddit.com/r/TacomaPolitics/comments/1xqlp2u/some_data_mining_regarding_road_quality/).*
