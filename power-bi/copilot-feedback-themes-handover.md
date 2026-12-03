# Power BI feedback themes handover

## Task for Copilot

Add refresh-time theme tagging to my existing Power BI semantic model using the data sources I provide. Use the Power Query and TMDL below. Scope the changes to the feedback theme queries, relationship, and measures. If I have not supplied the model or the input column mappings, ask for them before applying changes.

The tagger uses the same cosine similarity idea as the SSR prototype, with English words and phrases as features. It runs in Power Query at refresh with a global cutoff of **0.30** across all five themes. It needs no Python, embedding download, or inference API. Use the normal refresh setup for the source connection.

## Inputs I will provide

- **Feedback source**. Map it to a loaded Power Query table named `Feedback`.
  - `FeedbackID` is the stable row identifier. Use a single data type, with one nonblank, unique ID per feedback row. Use a text or whole-number key and keep its type consistent in the model. If the source has multiple rows per ID, agree the row grain with me before deduplicating.
  - `Comment` is the nullable text field containing the full comment. Keep blank comments in `Feedback` so that the model retains the original row.
  - Optional segmentation columns include feedback date, product, region, and service team. Keep these on `Feedback` or in its existing related dimensions.
- **Theme reference source**. Map it to a Power Query query named `ThemeReferences`. It can have **Enable load** turned off.
  - `Theme` is nonblank text. Use the same spelling on every reference row for a theme. The five names are **Technical support**, **Repairs**, **Parts**, **Communication**, and **Installation**.
  - `Reference` is a nonblank English phrase or sentence illustrating the theme.
  - `Cue` is a nonblank word or phrase that occurs in the reference and is expected in matching feedback. Supply one cue per reference row. Use several rows per theme to cover alternate wording.
  - **Technical support** covers troubleshooting and technical guidance. **Repairs** covers fixes and repair work. **Parts** covers spare and replacement parts. **Communication** covers replies, updates, and delays. **Installation** covers new equipment, installation, and commissioning.
- **Model access or project**. I will identify the existing model and provide the actual source names and column mappings. Adapt the query names and column references consistently if the model cannot use the names above.

## Output to create

Create and load a derived query named `FeedbackThemes` using the M block below. I only need to provide the two input sources. The query produces one row per matched `FeedbackID` and `Theme`, with these columns.

- `FeedbackID` uses the same data type as the feedback identifier.
- `Theme` is the matching theme name.
- `Reference` is the strongest matching reference for that theme.
- `MatchedCue` is the normalized word or phrase that qualified the match.
- `Similarity` is a decimal between 0 and 1. Format it as `0.00` with **Don't summarize** for match details. It measures overlap, without probability calibration.

A single comment can produce several rows or zero rows. The scorer retains the strongest eligible reference for each theme. A segment needs a cue match and a cosine similarity of at least 0.30. Alternate phrasing without a known cue can be missed.

## Set up the model

1. Map and check the two input queries. Confirm `Feedback[FeedbackID]` is unique and that the reference query uses the five agreed theme names. Use the existing feedback source and connection.
2. Create the `FeedbackThemes` query and paste the M code into **Power Query → Advanced Editor**. Load `Feedback` and `FeedbackThemes` in Import mode for this setup.
3. Create or verify an active **one-to-many** relationship from `Feedback[FeedbackID]` to `FeedbackThemes[FeedbackID]`. Use single-direction filtering from `Feedback` to `FeedbackThemes`.
4. In **TMDL view**, preview and apply the measures script. It targets the existing `Feedback` table. If any measure already exists in a different table, resolve that with me before applying. Refresh to regenerate the tags.
5. Build or update the report visuals and validate the results using the checks below.

## Power Query for FeedbackThemes

~~~powerquery
let
    Source = Feedback,
    MinimumSimilarity = 0.30,
    Separators = " #(tab)#(cr)#(lf) .,;:!?()[]{}<>/\|+-–—_""'’“”&@#",
    IgnoredWords = {
        "a", "an", "am", "and", "are", "as", "at", "be", "been", "but", "by",
        "did", "do", "for", "from", "got", "had", "has", "have", "how", "i", "in",
        "is", "it", "me", "my", "of", "on", "or", "our", "so", "that", "the",
        "their", "them", "they", "this", "to", "us", "was", "we", "were", "when",
        "with", "would", "you", "your"
    },

    Tokens = (value as text) as list =>
        List.Select(Text.SplitAny(Text.Lower(value, "en-GB"), Separators), each _ <> ""),

    Features = (words as list) as list =>
        let
            Unigrams = List.RemoveItems(words, IgnoredWords),
            PairCount = List.Count(words) - 1,
            Bigrams = if PairCount < 1 then {} else
                List.Transform(
                    List.Numbers(0, PairCount),
                    (position) => words{position} & " " & words{position + 1}
                )
        in
            List.Distinct(Unigrams & Bigrams),

    References = List.Buffer(
        List.Transform(
            Table.ToRecords(ThemeReferences),
            (row) => [
                Theme = Text.Trim(row[Theme]),
                Reference = Text.Trim(row[Reference]),
                Cue = Text.Combine(Tokens(row[Cue]), " "),
                Vector = List.Buffer(Features(Tokens(row[Reference])))
            ]
        )
    ),
    ActiveReferences = List.Buffer(
        List.Select(References, each [Theme] <> "" and [Cue] <> "" and not List.IsEmpty([Vector]))
    ),
    Vocabulary = List.Buffer(List.Union(List.Transform(ActiveReferences, each [Vector]))),
    ThemeNames = List.Buffer(List.Distinct(List.Transform(ActiveReferences, each [Theme]))),

    TagComment = (comment as nullable text) as list =>
        if comment = null or Text.Trim(comment) = "" then {} else
        let
            Clauses = List.Buffer(
                List.Transform(
                    Text.SplitAny(comment, ".;!?#(cr)#(lf)"),
                    (clause) =>
                        let
                            Words = List.Buffer(Tokens(clause))
                        in
                            [
                                PaddedText = " " & Text.Combine(Words, " ") & " ",
                                Vector = List.Buffer(List.Intersect({Features(Words), Vocabulary}))
                            ]
                )
            ),
            BestByReference = List.Transform(
                ActiveReferences,
                (reference) =>
                    let
                        Similarities = List.Transform(
                            Clauses,
                            (clause) =>
                                if List.IsEmpty(clause[Vector]) or
                                    not Text.Contains(clause[PaddedText], " " & reference[Cue] & " ", Comparer.Ordinal)
                                then 0
                                else List.Count(List.Intersect({clause[Vector], reference[Vector]})) /
                                    Number.Sqrt(List.Count(clause[Vector]) * List.Count(reference[Vector]))
                        )
                    in
                        [
                            Theme = reference[Theme],
                            Reference = reference[Reference],
                            MatchedCue = reference[Cue],
                            Similarity = List.Max(Similarities, 0)
                        ]
            ),
            Eligible = List.Buffer(List.Select(BestByReference, each [Similarity] >= MinimumSimilarity)),
            BestByTheme = List.Transform(
                ThemeNames,
                (theme) => List.Max(List.Select(Eligible, each [Theme] = theme), null, each [Similarity])
            )
        in
            List.RemoveNulls(BestByTheme),

    Columns = Table.SelectColumns(Source, {"FeedbackID", "Comment"}),
    WithMatches = Table.AddColumn(Columns, "Matches", each TagComment([Comment]), type list),
    Matched = Table.SelectRows(WithMatches, each not List.IsEmpty([Matches])),
    Rows = Table.ExpandListColumn(Table.RemoveColumns(Matched, {"Comment"}), "Matches"),
    Expanded = Table.ExpandRecordColumn(Rows, "Matches", {"Theme", "Reference", "MatchedCue", "Similarity"}),
    Result = Table.TransformColumnTypes(
        Expanded,
        {{"Theme", type text}, {"Reference", type text}, {"MatchedCue", type text}, {"Similarity", type number}}
    )
in
    Result
~~~

## TMDL measures

~~~tmdl
createOrReplace

	ref table Feedback

		measure 'Feedback comments' =
				COALESCE (
				    COUNTROWS (
				        FILTER (
				            Feedback,
				            VAR CommentText = COALESCE ( Feedback[Comment], "" )
				            VAR NormalizedWhitespace =
				                SUBSTITUTE (
				                    SUBSTITUTE (
				                        SUBSTITUTE (
				                            SUBSTITUTE ( CommentText, UNICHAR ( 9 ), " " ),
				                            UNICHAR ( 10 ), " "
				                        ),
				                        UNICHAR ( 13 ), " "
				                    ),
				                    UNICHAR ( 160 ), " "
				                )
				            RETURN LEN ( TRIM ( NormalizedWhitespace ) ) > 0
				        )
				    ),
				    0
				)
			formatString: #,##0
			displayFolder: Feedback themes

		measure 'Comments matching theme' =
				COALESCE ( DISTINCTCOUNT ( FeedbackThemes[FeedbackID] ), 0 )
			formatString: #,##0
			displayFolder: Feedback themes

		measure 'Share of feedback matching theme' =
				DIVIDE ( [Comments matching theme], [Feedback comments] )
			formatString: 0.0%
			displayFolder: Feedback themes

		measure 'Comments with any theme' =
				CALCULATE (
				    [Comments matching theme],
				    REMOVEFILTERS ( FeedbackThemes[Theme] )
				)
			formatString: #,##0
			displayFolder: Feedback themes

		measure 'Untagged comments' =
				[Feedback comments] - [Comments with any theme]
			formatString: #,##0
			displayFolder: Feedback themes

		measure 'Theme coverage' =
				DIVIDE ( [Comments with any theme], [Feedback comments] )
			formatString: 0.0%
			displayFolder: Feedback themes

		measure 'Themes per feedback' =
				IF (
				    HASONEVALUE ( Feedback[FeedbackID] )
				        && [Feedback comments] > 0,
				    COALESCE (
				        CONCATENATEX (
				            VALUES ( FeedbackThemes[Theme] ),
				            FeedbackThemes[Theme],
				            ", ",
				            FeedbackThemes[Theme],
				            ASC
				        ),
				        "Untagged"
				    )
				)
			displayFolder: Feedback themes
~~~

## Report visuals

- **Theme counts**. Use a clustered bar chart with `FeedbackThemes[Theme]` on the Y-axis and **Comments matching theme** on the X-axis. Add **Share of feedback matching theme** as a tooltip.
- **One row per feedback**. Use `Feedback[FeedbackID]`, `Feedback[Comment]`, and **Themes per feedback**. The measure lists the visible themes alphabetically in one cell. Use the two fields from `Feedback` so comments with zero matches are still available. Leave the per-match columns out of this visual.
- **Match review**. Use a separate table with ID, original comment, `FeedbackThemes[Theme]`, `FeedbackThemes[MatchedCue]`, and `FeedbackThemes[Similarity]` for one row per match.
- **Coverage cards**. Use **Theme coverage** and **Untagged comments**. Theme coverage divides distinct comments with at least one match by the nonblank comment count. Theme share uses the same nonblank denominator. Individual theme shares can add to more than 100% because comments can have multiple tags.

The list measure respects the theme filter context. **Untagged** in that measure means no theme is visible for the comment under the applied filters. Clear theme selections for an all-themes review. The coverage measures ignore filters directly on `FeedbackThemes[Theme]` and retain filters from `Feedback`.

## Validate before handover is complete

- Refresh and confirm the two model tables use the same key type. Check that each match ID exists in `Feedback` and each ID in `Feedback` occurs once.
- Check a comment with multiple themes. It should have one row per theme in match review and one comma-separated cell in the feedback table. Confirm that no comment has duplicate rows for the same theme.
- Check one nonblank comment with no match and one blank comment. The feedback table should show **Untagged** for the first and a blank theme cell for the second. Only the first counts toward untagged comments. If the report suppresses rows with a blank measure, check the blank comment directly in `Feedback`.
- Check that an otherwise eligible match below 0.30 is excluded and that one at or above 0.30 is retained. Use the unrounded similarity for cutoff checks.
- Compare the theme counts with distinct feedback IDs. Review a small hand-tagged set before relying on the report and record which themes get missed or incorrectly assigned.
- Confirm the refresh and report checks in the target Power BI model. The prototype's Power Query syntax and sample matching logic were checked locally. Test the production joins, refresh and measures on the supplied work data.
