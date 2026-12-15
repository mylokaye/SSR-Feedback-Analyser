#table(
    type table [FeedbackID = text, Comment = nullable text, Expected = text],
    {
        {"D01", "The engineer was very knowledgeable, but it took three days to get a response and nobody kept us informed.", "Expertise+, Responsiveness-, Communication-"},
        {"D02", "They responded immediately and kept us informed.", "Responsiveness+, Communication+"},
        {"D03", "They understood our requirements. The workmanship was poor.", "Understanding of needs+, Quality-"},
        {"D04", "Delivered as promised. The process was straightforward.", "Reliability+, Ease of doing business+"},
        {"D05", "It was not worth the price.", "Value-"},
        {"D06", "Good value, great value. The replacement was overpriced.", "Value mixed"},
        {"D07", "What about availability?", "Responsiveness unclear"},
        {"D08", "It was fine.", ""},
        {"D09", null, ""},
        {"D10", "Not very knowledgeable. They missed the deadline.", "Expertise-, Reliability-"},
        {"D11", "High quality but too much paperwork. They ignored our requirements.", "Quality+, Ease of doing business-, Understanding of needs-"},
        {"D12", "Worth every penny.", "Value+"}
    }
)
