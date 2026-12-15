# Customer experience drivers and iNPS in Power BI

**iNPS (Inferred NPS)** estimates likelihood to recommend from English comments. Keep it separate from survey NPS. Show coverage alongside iNPS because unscored comments can differ systematically from scored feedback.

The model reads the existing **Feedback** query. **FeedbackDrivers** contains one row per matched feedback ID and driver. **FeedbackNPS** contains one row per feedback ID, including unscored rows. **DriverReferences** and **NPSReferences** are editable Power Query libraries with loading disabled. All scoring runs in Power Query and all measures use DAX. Refresh requires only the existing data source connection.

## Install or upgrade

1. Use a loaded import query named `Feedback` with unique nonblank `FeedbackID` and nullable text `Comment`. For a trial in a blank model, use the [iNPS sample](Feedback.inps-sample.pq) or the [driver sample](Feedback.driver-sample.pq) as Feedback. Each sample has its own expected results.
2. Save a copy of your model. The script replaces both reference libraries and both output tables, including their measures. Preserve local edits before reapplying. If an equivalent relationship exists under a different name, use its name in the script to avoid duplication.
3. Paste [feedback-drivers.tmdl](feedback-drivers.tmdl) into Power BI Desktop TMDL view. The script assumes text IDs. For whole-number IDs, change both generated FeedbackID columns’ `dataType` to `int64`. Preview, apply and refresh. Check the active single-direction relationships from Feedback (one) to each of FeedbackDrivers and FeedbackNPS (many).
4. For a previous theme model, rebuild visuals using Driver instead of Theme and replace old measures with the measures below. Review filters and bookmarks because categories have changed. After verifying reports, remove unused theme measures, FeedbackThemes and ThemeReferences in Desktop. The script leaves legacy objects alone. Refresh reclassifies historical comments using current rules.

## Report iNPS

Use **iNPS**, **iNPS Coverage %**, **iNPS Scored** and **iNPS Average Rating** as cards. Include **iNPS Promoter %**, **iNPS Passive %** and **iNPS Detractor %** in a matrix by FeedbackDrivers[Driver]. Driver filters apply within these measures. A comment counts once in the total even when it appears against multiple drivers. The score reflects the entire comment, including when filtered by driver.

- **iNPS** = 100 × (promoters − detractors) / scored comments. Values range from −100 to +100. The measure stays blank when no comments are scored.
- Ratings 0–6 are detractors, 7–8 passives and 9–10 promoters. Category shares and iNPS ignore category filters so they retain the full comparison group. Use **iNPS Scored** by iNPSCategory for counts.
- Coverage divides scored comments by nonblank comments. Inspect Feedback[Comment] alongside FeedbackNPS[iNPSRating], [iNPSCategory], [MatchedPhrase] and [Similarity] for individual results.

### How ratings are inferred

[FeedbackNPS.pq](FeedbackNPS.pq) uses word and adjacent word-pair overlap. Its results can differ from the web analyser's embedding model. In [NPSReferences](NPSReferences.pq), edit Rating (0–10), Phrase (at least two words) and Advocacy (true for direct recommendations or warnings). The starting library has ten examples per rating.

1. Exact advocacy phrases rank first, followed by exact general phrases. Both qualify regardless of comment length. Otherwise a match needs cosine similarity of at least 0.50, three shared features and at least one shared pair. Adjust MinimumSimilarity in FeedbackNPS to tune approximate matching.
2. Within each tier the highest cosine similarity wins. Similarity measures overlap, not confidence. Ties between different ratings stay unscored. A recognised negation anywhere in the comment restricts matches to exact negative constructions, which can reduce coverage in mixed comments.
3. For general matches, a negative driver lowers ratings of 7 or more by one. A positive driver raises ratings of 4 or less by one. Mixed driver sentiment supplies both signals. Direct advocacy keeps its original rating.

These are starting heuristics. Compare predictions with held-out survey ratings before reporting, including category accuracy, coverage and aggregate bias. Review long comments and sarcasm. Refresh recomputes historical scores.

### Check iNPS in Desktop

In a blank model use [Feedback.inps-sample.pq](Feedback.inps-sample.pq) as Feedback, apply the deployment script and refresh. Paste [Check.inps-sample.pq](Check.inps-sample.pq) into a separate blank query. It should return zero mismatches. Expect 21 rows, 19 nonblank comments and 15 scored comments (78.9% coverage). Three promoters, four passives and eight detractors give **−33.3 iNPS**. Filtering to Quality should count N03, N09, N10, N15 and N16 once each among scored rows.

## Report drivers

Use **Driver** on matrix rows with **Driver Mentions**, **Driver Share %**, **Positive %**, **Negative %** and **Net Sentiment** as values. Put **Total Feedback** and **Driver Coverage %** on cards. Use Feedback columns for date, product and market filters.

- Total Feedback counts nonblank comments. Driver Mentions counts distinct IDs in the current selection. Driver Share divides mentions by total feedback. A comment can match multiple drivers, so shares can add to more than 100%.
- Coverage counts distinct comments with any driver divided by total feedback, ignoring driver, sentiment and evidence filters.
- Positive and negative percentages use all mentions of one driver, including Mixed and Unclear, regardless of sentiment filters. Net sentiment subtracts the negative percentage from the positive percentage. These three measures are blank across multiple drivers. For a breakdown by Sentiment use Driver Mentions.
- Add FeedbackID, Comment, Driver, Sentiment and Evidence to a detail table to inspect matches. These measures describe feedback and do not estimate causal impact on satisfaction.

| Driver | Scope |
|---|---|
| Responsiveness | Speed, availability and timeliness |
| Communication | Clarity, transparency and consistency |
| Expertise | Knowledge, competence and technical capability |
| Understanding of needs | Understanding customer requirements and expectations |
| Quality | Quality of products, services or information |
| Reliability | Meeting commitments and delivering on promises |
| Ease of doing business | Simplicity, accessibility and customer effort |
| Value | Perceived benefits relative to cost |

## Maintain the phrases

In Transform data, edit **DriverReferences** in Advanced Editor. Each row has a driver, a sentiment (Positive, Negative or Unclear) and a whole word or phrase. Keep each driver and phrase combination unique. Refresh to apply edits. The same three columns can come from a maintained table in another source.

[FeedbackDrivers.pq](FeedbackDrivers.pq) matches English phrases without regard to case. Within each driver, longer matches suppress contained ones at the same location. A nearby negation can reverse a positive match or make a negative match unclear. Both positive and negative evidence yield Mixed. Unclear indicates no directional match for a detected driver. Unmatched comments stay in Feedback. Review real comments for missed paraphrases and errors involving negation or sarcasm.

For repository edits, update [DriverReferences.pq](DriverReferences.pq), the corresponding query or DAX source files (including [inps-measures.dax](inps-measures.dax)). Run `python3 build.py` from this directory to regenerate the deployment script. Run `python3 build.py --check` to check it matches the sources.

## Verify the driver sample

Using [Feedback.driver-sample.pq](Feedback.driver-sample.pq) as Feedback, compare the Expected column with Driver and Sentiment. A plus means positive and a minus means negative. Expect **18 rows**, **10 tagged comments** and **11 nonblank comments** (90.9% coverage). D06 counts once as Mixed. D08 and D09 have no matches. Value has three mentions, one positive, one negative and one mixed, giving 0% net sentiment.
