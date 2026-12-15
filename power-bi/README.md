# Customer experience drivers in Power BI

The model reads the existing **Feedback** query and produces **FeedbackDrivers**, one row per matched feedback ID and driver. **DriverReferences** is a Power Query reference library with loading disabled. No external service or Python runtime is needed for refresh.

## Install or upgrade

1. Use a loaded import query named `Feedback` with unique nonblank `FeedbackID` and nullable text `Comment`. For a trial in a blank model, create Feedback from [the sample](Feedback.driver-sample.pq).
2. Save a copy of your model. Paste [feedback-drivers.tmdl](feedback-drivers.tmdl) into Power BI Desktop TMDL view. The script assumes text IDs. For whole-number IDs, change the FeedbackID column's `dataType` to `int64`. Preview, apply and refresh. Check the active single-direction relationship from Feedback (one) to FeedbackDrivers (many).
3. The script replaces DriverReferences and FeedbackDrivers, including its measures. Preserve local edits before reapplying. If an equivalent relationship exists under a different name, use its name in the script to avoid duplication.
4. For a previous theme model, rebuild visuals using Driver instead of Theme and replace old measures with the measures below. Review filters and bookmarks because categories have changed. After verifying reports, remove unused theme measures, FeedbackThemes and ThemeReferences in Desktop. The script leaves legacy objects alone. Refresh reclassifies historical comments using current rules.

## Report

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

For repository edits, update [DriverReferences.pq](DriverReferences.pq), the classifier or [driver-measures.dax](driver-measures.dax). Run `python3 build.py` from this directory to regenerate the deployment script. Run `python3 build.py --check` to check it matches the sources.

## Verify the sample

Compare the sample Expected column with Driver and Sentiment. A plus means positive and a minus means negative. Expect **18 rows**, **10 tagged comments** and **11 nonblank comments** (90.9% coverage). D06 counts once as Mixed. D08 and D09 have no matches. Value has three mentions, one positive, one negative and one mixed, giving 0% net sentiment.
