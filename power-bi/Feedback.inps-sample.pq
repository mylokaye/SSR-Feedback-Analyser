#table(
    type table [FeedbackID = text, Comment = nullable text, ExpectedRating = nullable number, ExpectedCategory = nullable text],
    {
        {"N00", "I would never recommend them.", 0, "Detractor"},
        {"N01", "I would not recommend this service.", 1, "Detractor"},
        {"N02", "Very poor communication.", 2, "Detractor"},
        {"N03", "Poor quality.", 3, "Detractor"},
        {"N04", "Not happy.", 4, "Detractor"},
        {"N05", "Mixed feelings.", 5, "Detractor"},
        {"N06", "It needs improvement.", 6, "Detractor"},
        {"N07", "Room for improvement.", 7, "Passive"},
        {"N08", "Good value.", 8, "Passive"},
        {"N09", "Excellent quality.", 9, "Promoter"},
        {"N10", "Excellent service. I highly recommend them.", 10, "Promoter"},
        {"N11", "The meeting is on Tuesday.", null, null},
        {"N12", null, null, null},
        {"N13", "   ", null, null},
        {"N14", "Not very knowledgeable.", null, null},
        {"N15", "Excellent service but overpriced.", 8, "Passive"},
        {"N16", "Would recommend. Good quality and easy to use.", 9, "Promoter"},
        {"N17", "Excellent service and terrible service.", null, null},
        {"N18", "Good.", null, null},
        {"N19", "There is room for further improvement.", 7, "Passive"},
        {"N20", "Not worth the price.", 4, "Detractor"}
    }
)
