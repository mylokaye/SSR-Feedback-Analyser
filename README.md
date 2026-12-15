# SSR Predictor

Analyse English customer comments by experience driver and estimate likelihood to recommend. The Power BI model supports reporting across a dataset. The web analyser lets you try individual comments or small batches.

**[Power BI setup guide](power-bi/README.md)** · **[Power BI deployment script](power-bi/feedback-drivers.tmdl)** · **[Web analyser source](ssr-feedback-analyser/dist/)**

## Choose a version

| | Power BI | Web analyser |
|---|---|---|
| Recommendation rating | Native Power Query phrase matching and cosine similarity over words and word pairs | Browser-based MiniLM embeddings compared with 11 editable reference statements |
| Results | iNPS, coverage, category shares, driver sentiment and matched evidence | Estimated rating and category for one comment, estimated NPS for a batch, and matched driver names |
| Requirements | Power BI Desktop and your existing data source | A modern browser with network access for the JavaScript library and model download |

Both versions use eight drivers from the [phrase library](power-bi/DriverReferences.pq). They cover responsiveness, communication, expertise, understanding of needs, quality, reliability, ease of doing business and value. The two rating methods can give different results for the same text.

## Try iNPS in Power BI

1. In a blank Power BI Desktop model, create a blank query named `Feedback`. Paste the [iNPS sample](power-bi/Feedback.inps-sample.pq) into Advanced Editor, then select **Close & Apply**.
2. Paste the [TMDL script](power-bi/feedback-drivers.tmdl) into TMDL view. Preview, apply and refresh.
3. Add **iNPS**, **iNPS Scored** and **iNPS Coverage %** to cards. The sample should give **−33.3 iNPS**, **15 scored comments** and **78.9% coverage**. Run the [sample check](power-bi/Check.inps-sample.pq) as a separate blank query to identify mismatches.

For your own dataset, follow the [installation and upgrade instructions](power-bi/README.md#install-or-upgrade) before applying the script. Power BI scoring and refresh require no Python, external AI service or model download.

### Interpret the score

**iNPS (Inferred NPS)** estimates recommendation intent from text. Ratings of 0–6 count as detractors, 7–8 as passives and 9–10 as promoters. The score is 100 × (promoters − detractors) / scored comments. Passives count in the denominator. The Power BI model leaves weak or conflicting matches unscored.

Report coverage alongside iNPS and keep survey NPS separate. Validate estimates against actual survey responses before using them for business decisions.

## Run the web analyser locally

Serve [the static files](ssr-feedback-analyser/dist/) over HTTP. For example, from the repository root run the following command and open [localhost on port 8000](http://localhost:8000).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory ssr-feedback-analyser/dist
```

Enter one comment per line, up to 100 comments. The browser downloads the model on first use and processes the comments locally.

## Maintain the generated files

Edit the Power Query and DAX source files in [power-bi](power-bi/) and regenerate the deployment script. When the driver phrases change, also regenerate the web library. These maintenance commands run from the repository root.

```sh
python3 power-bi/build.py
python3 power-bi/build.py --check
python3 ssr-feedback-analyser/sync-drivers.py
```

Commit the generated files with their sources. Publishing the web Site is a separate step.
