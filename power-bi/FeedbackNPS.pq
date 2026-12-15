let
    MinimumSimilarity = 0.50,
    Words = (s as text) as list =>
        List.Select(Text.SplitAny(Text.Lower(Text.Replace(s, "’", "'"), "en-GB"),
            " #(tab)#(cr)#(lf) .,;:!?()[]{}<>/|+-–—_""&@#"), each _ <> ""),
    // Binary features. Pairs preserve word order and distinguish phrases.
    Features = (tokens as list) as list =>
        List.Distinct(tokens & List.Transform(List.Zip({List.RemoveLastN(tokens, 1), List.Skip(tokens)}),
            each _{0} & " " & _{1})),
    Negators = {"not", "never", "no", "cannot", "can't", "don't", "didn't", "wouldn't", "wasn't", "isn't", "hardly"},
    Library = List.Buffer(List.Transform(Table.ToRecords(NPSReferences), (r) =>
        let
            Terms = Words(r[Phrase]),
            Vector = List.Buffer(Features(Terms))
        in
            if List.Count(Terms) < 2 or r[Rating] < 0 or r[Rating] > 10 then
                error "Use ratings 0–10 and at least two words in each NPS reference."
            else [Rating = r[Rating], Phrase = Text.Combine(Terms, " "), Advocacy = r[Advocacy],
                  Vector = Vector, Size = List.Count(Vector), NegativeForm = List.ContainsAny(Terms, Negators)])),
    Score = (comment as nullable text, tones as list) as record =>
        let
            Tokens = List.Buffer(Words(comment ?? "")),
            Padded = " " & Text.Combine(Tokens, " ") & " ",
            Vector = List.Buffer(Features(Tokens)),
            Size = List.Count(Vector),
            Negated = List.ContainsAny(Tokens, Negators),
            Evaluate = (r as record) as nullable record =>
                let
                    Exact = Text.Contains(Padded, " " & r[Phrase] & " "),
                    Common = List.Intersect({Vector, r[Vector]}),
                    Similarity = List.Count(Common) / Number.Sqrt(Size * r[Size]),
                    // Direct recommendations outrank general language. Negated forms require exact wording.
                    Eligible = if Negated or r[NegativeForm] then
                            Exact and r[NegativeForm]
                        else if r[Advocacy] then Exact
                        else Exact or (Similarity >= MinimumSimilarity and List.Count(Common) >= 3
                            and List.AnyTrue(List.Transform(Common, each Text.Contains(_, " ")))),
                    Priority = if r[Advocacy] then 2 else if Exact then 1 else 0
                in
                    if Eligible then [Rating = r[Rating], Phrase = r[Phrase], Similarity = Similarity,
                        Rank = Priority + Similarity / 2, Advocacy = r[Advocacy]] else null,
            Matches = if Size = 0 then {} else List.Buffer(List.RemoveNulls(List.Transform(Library, Evaluate))),
            Best = List.Max(Matches, null, each [Rank]),
            Conflict = Best <> null and List.AnyTrue(List.Transform(Matches, each
                ([Rank] = Best[Rank] and [Rating] <> Best[Rating]) or
                ([Advocacy] and Best[Advocacy] and ([Rating] >= 9) <> (Best[Rating] >= 9)
                    and not Text.Contains(Best[Phrase], [Phrase])))),
            Positive = List.ContainsAny(tones, {"Positive", "Mixed"}),
            Negative = List.ContainsAny(tones, {"Negative", "Mixed"}),
            // Soften a directional estimate by one point when drivers disagree.
            Rating = if Best = null or Conflict then null else if Best[Advocacy] then Best[Rating]
                else if Negative and Best[Rating] >= 7 then Best[Rating] - 1
                else if Positive and Best[Rating] <= 4 then Best[Rating] + 1
                else Best[Rating],
            Category = if Rating = null then null else if Rating >= 9 then "Promoter"
                else if Rating >= 7 then "Passive" else "Detractor"
        in
            [iNPSRating = Rating, iNPSCategory = Category,
             Similarity = if Rating = null then null else Best[Similarity],
             MatchedPhrase = if Rating = null then null else Best[Phrase]],
    Source = Table.SelectColumns(Feedback, {"FeedbackID", "Comment"}),
    Joined = Table.NestedJoin(Source, {"FeedbackID"}, FeedbackDrivers, {"FeedbackID"}, "Tags", JoinKind.LeftOuter),
    Scored = Table.AddColumn(Joined, "Score", each Score([Comment], [Tags][Sentiment]), type record),
    Expanded = Table.ExpandRecordColumn(Table.SelectColumns(Scored, {"FeedbackID", "Score"}), "Score",
        {"iNPSRating", "iNPSCategory", "Similarity", "MatchedPhrase"})
in
    Table.TransformColumnTypes(Expanded, {{"iNPSRating", Int64.Type}, {"iNPSCategory", type text},
        {"Similarity", type number}, {"MatchedPhrase", type text}})
