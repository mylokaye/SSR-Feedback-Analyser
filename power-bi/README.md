# Feedback themes in Power BI

This Power Query prototype tags English feedback with **Technical support**, **Repairs**, **Parts**, **Communication**, and **Installation** at refresh. The PBIX stores the query and theme definitions. Scoring uses the feedback already loaded by your source query and runs without a separate model download, Python installation or inference API.

## Set up in Power BI Desktop

1. Select **Transform data**. For a trial, create a blank query called `Feedback`, open **Advanced Editor**, and paste [Feedback.sample.pq](Feedback.sample.pq). For your own data, use a query called `Feedback` with a unique, nonblank `FeedbackID` and a nullable text `Comment` column. Other columns, such as Date, Product and Market, can stay in that query.
2. Create a blank query called `ThemeReferences` and paste [ThemeReferences.pq](ThemeReferences.pq). You can turn off **Enable load** for this query. Power Query will still read it when evaluating the tagging query.
3. Create a blank query called `FeedbackThemes` and paste [FeedbackThemes.pq](FeedbackThemes.pq). Select **Close & Apply**.
4. In Model view, create an active, one-to-many relationship from `Feedback[FeedbackID]` to `FeedbackThemes[FeedbackID]`, with single-direction filtering from Feedback to FeedbackThemes. Keep the ID type the same on both sides.
5. Paste [theme-measures.tmdl](theme-measures.tmdl) into **TMDL view** and apply it, or add the measures individually from [theme-measures.dax](theme-measures.dax). Format the share and coverage measures as percentages if you add them individually. Build a bar chart with `FeedbackThemes[Theme]` and **Comments matching theme**, with **Share of feedback matching theme** as a tooltip. Use **Theme coverage** and **Untagged comments** as separate cards.

The theme share denominator is all nonblank comments in the current Feedback filters, such as date or product. Coverage counts comments with at least one theme across the three themes. One comment may count in multiple bars, so the theme shares can sum to more than 100%. See [Microsoft's distinct-count examples](https://learn.microsoft.com/en-us/dax/distinctcount-function-dax#understanding-distinct-count-totals).

## Update an existing model

Use [theme-references-loaded.tmdl](theme-references-loaded.tmdl) when `ThemeReferences` is loaded as a model table. The script assumes that its import partition is also called `ThemeReferences`. Use [theme-references-unloaded.tmdl](theme-references-unloaded.tmdl) when `ThemeReferences` has **Enable load** turned off and is stored as a named expression.

The script replaces the reference list, so copy any reference rows you added into the new list before applying. In **TMDL view**, paste the applicable script, select **Preview** and **Apply**, then refresh the model to rerun the tags. You can also paste [ThemeReferences.pq](ThemeReferences.pq) into **Transform data → ThemeReferences → Advanced Editor**. If the existing chart filters on the former Service label, update those selections to the new themes. [Microsoft's TMDL view guide](https://learn.microsoft.com/power-bi/transform-model/desktop-tmdl-view)

To raise the cutoff in an existing model from 0.25 to 0.30, apply [feedback-themes-cutoff-update.tmdl](feedback-themes-cutoff-update.tmdl) and refresh. The patch targets the `FeedbackThemes` import partition. If you have edited that query, update `MinimumSimilarity` directly in its Power Query Advanced Editor.

## Check the sample

| Feedback ID | Expected tags |
| --- | --- |
| F01 | Technical support |
| F02 | Communication |
| F03, F09 | Installation |
| F04 | Technical support, Parts |
| F05 | Communication, Installation |
| F06 | Parts, Installation |
| F07 | Untagged |
| F08 | Blank comment |
| F10 | Communication |
| F11 | Technical support, Repairs |

Expect **13 match rows** across **9 of 10 nonblank comments**. Installation has 4 comments, Communication and Technical support have 3 each, Parts has 2, and Repairs has 1. F07 counts as untagged. F08 is excluded from coverage.

## Edit the themes

Each row in `ThemeReferences` pairs a reference example with a word or phrase that should appear in feedback. Add rows for alternate phrasing such as “slow to respond” or “commissioned the line”. Use a meaningful cue from the reference. Keep the theme name identical across rows for the same theme.

The scorer compares words and adjacent word pairs using cosine similarity. It compares each sentence-sized segment with the references whose cues appear in that segment and keeps the strongest match per theme at or above `MinimumSimilarity`, currently 0.30. The output includes the cue and reference for checking matches. `Similarity` measures text overlap on a 0–1 scale. It has no probability calibration. This uses lexical similarity, so unfamiliar paraphrases can be missed. Check the tags on hand-labelled feedback before using them in regular reporting.
