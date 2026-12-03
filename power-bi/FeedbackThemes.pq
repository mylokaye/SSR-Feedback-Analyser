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
