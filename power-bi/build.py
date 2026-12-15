"""Regenerate the single Power BI deployment script from the editable sources."""
from pathlib import Path
from textwrap import indent
import sys

root = Path(__file__).parent
references = (root / "DriverReferences.pq").read_text()
classifier = (root / "FeedbackDrivers.pq").read_text()
measures = (root / "driver-measures.dax").read_text().strip().split("\n\n")

parts = [
    "createOrReplace",
    "\texpression DriverReferences =\n" + indent(references.rstrip(), "\t" * 3),
    "\ttable FeedbackDrivers",
]
for column in ("FeedbackID", "Driver", "Sentiment", "Evidence"):
    parts.append(
        f"\t\tcolumn {column}\n"
        "\t\t\tdataType: string\n"
        "\t\t\tsummarizeBy: none\n"
        f"\t\t\tsourceColumn: {column}"
    )
for measure in measures:
    name, body = measure.split(" =\n", 1)
    number_format = "0" if name in ("Total Feedback", "Driver Mentions") else "0.0%"
    parts.append(
        f"\t\tmeasure '{name}' =\n" + indent(body, "\t" * 4)
        + f"\n\t\t\tformatString: {number_format}"
    )
parts.append(
    "\t\tpartition FeedbackDrivers = m\n\t\t\tmode: import\n\t\t\tsource =\n"
    + indent(classifier.rstrip(), "\t" * 4)
)
parts.append(
    "\trelationship FeedbackDriversToFeedback\n"
    "\t\tfromColumn: FeedbackDrivers.FeedbackID\n"
    "\t\ttoColumn: Feedback.FeedbackID"
)
target = root / "feedback-drivers.tmdl"
script = "\n\n".join(parts) + "\n"
if "--check" in sys.argv:
    if target.read_text() != script:
        sys.exit("Deployment script is stale. Run python3 build.py.")
else:
    target.write_text(script)
