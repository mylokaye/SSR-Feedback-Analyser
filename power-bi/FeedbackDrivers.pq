let
    Source = Feedback,
    Normalize = (s as text) as text =>
        Text.Combine(List.Select(Text.SplitAny(
            Text.Lower(Text.Replace(s, "’", "'"), "en-GB"),
            " #(tab) ,:()[]{}<>/|+-–—_""&@#"), each _ <> ""), " "),
    Patterns = List.Buffer(List.Transform(Table.ToRecords(DriverReferences), (row) =>
        let
            DriverName = Text.Trim(row[Driver]),
            Tone = Text.Trim(row[Sentiment]),
            Cue = Normalize(row[Phrase])
        in
            if DriverName = "" or Cue = "" or not List.Contains({"Positive", "Negative", "Unclear"}, Tone)
            then error "Check driver, phrase and sentiment in DriverReferences."
            else [Driver = DriverName, Tone = Tone, Cue = Cue, Pattern = " " & Cue & " "])),
    Negators = {"not", "never", "no", "nobody", "hardly", "wasn't", "weren't", "isn't", "didn't", "don't", "couldn't", "failed", "without"},
    MatchClause = (clause as text) as list =>
        let
            Padded = " " & Normalize(clause) & " ",
            Hits = List.Select(Patterns, each Text.Contains(Padded, [Pattern])),
            // Prefer "not worth the price" over "worth the price" at the same location.
            Occurrences = List.Combine(List.Transform(Hits, (hit) =>
                List.Transform(Text.PositionOf(Padded, hit[Pattern], Occurrence.All),
                    (pos) => hit & [Start = pos, Finish = pos + Text.Length(hit[Pattern])]))),
            Specific = List.Select(Occurrences, (hit) => not List.AnyTrue(List.Transform(Occurrences,
                (other) => other[Driver] = hit[Driver] and other[Start] <= hit[Start] and
                    other[Finish] >= hit[Finish] and other[Cue] <> hit[Cue]))),
            Tagged = List.Transform(Specific, (hit) =>
                let
                    Before = List.LastN(Text.Split(List.Last(Text.Split(Text.Start(Padded, hit[Start]), " and ")), " "), 3),
                    Negated = List.ContainsAny(Before, Negators)
                in
                    [Driver = hit[Driver], Cue = hit[Cue],
                     Tone = if not Negated then hit[Tone] else if hit[Tone] = "Positive" then "Negative" else "Unclear"])
        in
            Tagged,
    Tag = (comment as nullable text) as list =>
        if comment = null or Text.Trim(comment) = "" then {} else
        let
            Clauses = Text.SplitAny(Text.Replace(Text.Lower(comment, "en-GB"), " but ", "."), ".;!?#(cr)#(lf)"),
            Matches = List.Buffer(List.Combine(List.Transform(Clauses, MatchClause))),
            Drivers = List.Distinct(List.Transform(Matches, each [Driver]))
        in
            List.Transform(Drivers, (driver) =>
                let
                    Rows = List.Select(Matches, each [Driver] = driver),
                    Tones = List.Distinct(List.RemoveItems(List.Transform(Rows, each [Tone]), {"Unclear"}))
                in
                    [Driver = driver, Sentiment = if List.IsEmpty(Tones) then "Unclear"
                        else if List.Count(Tones) > 1 then "Mixed" else Tones{0},
                     Evidence = Text.Combine(List.Distinct(List.Transform(Rows, each [Cue])), " | ")]),
    TaggedRows = Table.AddColumn(Table.SelectColumns(Source, {"FeedbackID", "Comment"}), "Tags", each Tag([Comment]), type list),
    Expanded = Table.ExpandListColumn(Table.RemoveColumns(TaggedRows, {"Comment"}), "Tags"),
    Fields = {"Driver", "Sentiment", "Evidence"},
    Result = Table.ExpandRecordColumn(Expanded, "Tags", Fields)
in
    Table.TransformColumnTypes(Result, List.Transform(Fields, each {_, type text}))
