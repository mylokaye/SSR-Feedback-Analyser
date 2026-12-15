// Run only with Feedback.inps-sample.pq loaded as Feedback. An empty result is a pass.
let
    Expected = Table.SelectColumns(Feedback, {"FeedbackID", "ExpectedRating", "ExpectedCategory"}),
    Joined = Table.NestedJoin(Expected, {"FeedbackID"}, FeedbackNPS, {"FeedbackID"}, "Actual", JoinKind.FullOuter),
    Counts = Table.AddColumn(Joined, "Rows", each Table.RowCount([Actual]), Int64.Type),
    Expanded = Table.ExpandTableColumn(Counts, "Actual", {"FeedbackID", "iNPSRating", "iNPSCategory"}, {"ActualID", "Rating", "Category"}),
    Failures = Table.SelectRows(Expanded, each [Rows] <> 1 or [FeedbackID] <> [ActualID]
        or [Rating] <> [ExpectedRating] or [Category] <> [ExpectedCategory])
in
    Failures
