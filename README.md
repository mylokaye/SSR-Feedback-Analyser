# SSR Predictor

SSR Feedback Analyser is a static browser app for exploring English customer feedback. It identifies topics such as responsiveness, quality and value, and estimates how likely a customer is to recommend the business from the text of their comment.

## Run locally

From the repository root, start a static server and open [localhost on port 8000](http://localhost:8000).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory ssr-feedback-analyser/dist
```

Enter one comment per line, up to 100 comments and 1,000 characters per comment, with a total input limit of 20,000 characters. The app runs without a build step. It needs network access to load Transformers.js and download the MiniLM model. Comments are processed locally in the browser. Cancel analysis stops the worker and leaves the input available for editing. The next run starts a fresh worker.

The app saves only reference statements in local storage when you analyse feedback or restore defaults. If storage is blocked, the app displays a warning and uses your edits for the current page.

## How it works

- **Recommendation scoring** uses Semantic Similarity Rating (SSR). A MiniLM model compares each comment with 11 editable reference statements representing ratings from 0 to 10. The closest match determines the estimated rating. If ratings tie for any comment, the app reports the ambiguity and stops scoring that submission.
- **NPS categories** are detractor (0–6), passive (7–8) and promoter (9–10). One comment returns a rating and category. Multiple comments return category counts and a rounded estimated NPS, calculated as 100 × (promoters − detractors) ÷ total comments. These are text-based estimates. Validate them against survey responses before using them for reporting.
- **Driver detection** matches phrases in the comments and reports the driver names found anywhere in the submission. The eight drivers cover responsiveness, communication, expertise, understanding of needs, quality, reliability, ease of doing business and value.

## Repository files

| File | What it does |
| --- | --- |
| [README.md](README.md) | Explains what the analyser does, how to run it and where to make changes. |
| [index.html](ssr-feedback-analyser/dist/index.html) | Provides the feedback form, the default recommendation statements and the results layout. |
| [style.css](ssr-feedback-analyser/dist/style.css) | Defines the page layout, typography and responsive styles. |
| [app.js](ssr-feedback-analyser/dist/app.js) | Validates input, stores edited reference statements in the browser, runs driver detection, sends comments to the scoring worker and displays results. |
| [scoring.js](ssr-feedback-analyser/dist/scoring.js) | Runs MiniLM in a web worker, compares comments with the reference statements and returns ratings in comment order. |
| [ratings.js](ssr-feedback-analyser/dist/ratings.js) | Selects the closest rating, checks for ties and calculates category counts and estimated NPS. |
| [drivers.js](ssr-feedback-analyser/dist/drivers.js) | Normalises comments and phrases, then returns the names of drivers with matching phrases. |
| [driver-phrases.js](ssr-feedback-analyser/dist/driver-phrases.js) | Holds the editable phrase lists, grouped by driver. Update this file directly to change what the analyser matches. |
| [tests](tests/) | Covers driver matching, rating calculations, form validation and worker behaviour. |

## Run the tests

Use Node.js 22 or later, npm and Python 3. These tools are for development only. The static app has no build step.

```sh
npm ci
npx playwright install chromium --only-shell
npm test
```

The test command checks JavaScript types against [the shared worker contract](types/analysis.d.ts), runs the Node.js tests and launches Chromium. The browser tests start their own server on port 8139. They use controlled worker messages or replace the remote model with deterministic vectors, so no model download is needed. To run the browser tests across all three engines, use the following commands.

```sh
npx playwright install chromium firefox webkit
npx playwright test --browser=all
```

For a live model check, submit a default reference as feedback and compare the estimate with its rating. Submitting all 11 defaults, one per line, should give seven detractors, two passives, two promoters and an estimated NPS of −45. This checks the scoring path. Predictive accuracy requires independently rated feedback.
