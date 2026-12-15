"""Regenerate the single Power BI deployment script from the editable sources."""
from pathlib import Path
from textwrap import indent
import sys

root = Path(__file__).parent
formats = {
    "Total Feedback": "0", "Driver Mentions": "0", "iNPS Scored": "0",
    "iNPS": "0.0", "iNPS Average Rating": "0.0",
}
parts = ["createOrReplace"]
for query in ("DriverReferences", "NPSReferences"):
    source = (root / f"{query}.pq").read_text().rstrip()
    parts.append(f"\texpression {query} =\n" + indent(source, "\t" * 3))


def add_table(name, columns, measures_file):
    parts.append(f"\ttable {name}")
    for column, dtype in columns.items():
        parts.append(
            f"\t\tcolumn {column}\n"
            f"\t\t\tdataType: {dtype}\n"
            "\t\t\tsummarizeBy: none\n"
            f"\t\t\tsourceColumn: {column}"
        )
    for measure in (root / measures_file).read_text().strip().split("\n\n"):
        title, body = measure.split(" =\n", 1)
        parts.append(
            f"\t\tmeasure '{title}' =\n" + indent(body, "\t" * 4)
            + f"\n\t\t\tformatString: {formats.get(title, '0.0%')}"
        )
    query = (root / f"{name}.pq").read_text().rstrip()
    parts.append(
        f"\t\tpartition {name} = m\n\t\t\tmode: import\n\t\t\tsource =\n"
        + indent(query, "\t" * 4)
    )


add_table("FeedbackDrivers", dict.fromkeys(("FeedbackID", "Driver", "Sentiment", "Evidence"), "string"),
          "driver-measures.dax")
add_table("FeedbackNPS", {"FeedbackID": "string", "iNPSRating": "int64", "iNPSCategory": "string",
                          "Similarity": "double", "MatchedPhrase": "string"}, "inps-measures.dax")
for name in ("FeedbackDrivers", "FeedbackNPS"):
    parts.append(
        f"\trelationship {name}ToFeedback\n"
        f"\t\tfromColumn: {name}.FeedbackID\n"
        "\t\ttoColumn: Feedback.FeedbackID"
    )

target = root / "feedback-drivers.tmdl"
script = "\n\n".join(parts) + "\n"
if "--check" in sys.argv:
    if target.read_text() != script:
        sys.exit("Deployment script is stale. Run python3 build.py.")
else:
    target.write_text(script)
