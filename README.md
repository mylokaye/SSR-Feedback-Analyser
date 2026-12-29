# SSR Feedback Analyser

![SSR Feedback Analyser dashboard showing an estimated rating, inferred NPS, editable references and how MiniLM works](docs/images/ssr-feedback-analyser.jpg)

SSR Feedback Analyser is an experimental static web app inspired by semantic similarity rating (SSR) research. It uses the MiniLM sentence-embedding model to compare English customer comments with reference statements and estimate a 0–10 likelihood-to-recommend rating. It can also summarise multiple comments as an inferred NPS. The app is intended for exploration and prototyping; its text-based estimates are not a replacement for asking customers to rate their experience.

## What it does

- Accepts up to 100 comments, one per line, with a maximum of 1,000 characters per comment and 20,000 characters total.
- Compares comments with 11 editable reference statements, one for each rating from 0 to 10.
- For one comment, the gauge shows a likelihood to recommend from 0 to 10 alongside its NPS category. The sample matches the reference for 4/10 (Detractor). For multiple comments, the gauge switches to inferred NPS from −100 to +100 alongside counts for each category.
- The status pill shows when MiniLM is loading, ready or idle. If loading or analysis fails, hover over the pill, focus it with the keyboard or tap it for details. Select **Analyse** to retry.
- Saves edited reference statements in the browser’s local storage when analysis is run or defaults are restored. It does not save submitted feedback.

## How analysis works

1. The page validates the comments and reference statements, then sends them to a JavaScript web worker.
2. The worker uses Transformers.js and the quantized `Xenova/all-MiniLM-L6-v2` model to create text embeddings. It compares each comment embedding with the 11 reference embeddings using cosine similarity and the SSR-style rating distribution, then selects the highest-scoring rating.
3. If two or more ratings tie for a comment, the run is marked ambiguous rather than choosing one. Otherwise, the page shows the rating or calculates inferred NPS as `100 × (promoters − detractors) ÷ comments`, rounded to the nearest integer. Promoters are ratings 9–10, passives 7–8 and detractors 0–6.

Model inference runs in the browser. The app starts preparing the model in the background when the page loads. The first visit needs an internet connection to load the Transformers.js library from jsDelivr and model files from Hugging Face. Feedback is not sent to this project or to a project-owned server. The app may be unsuitable for sensitive feedback if your organisation does not permit downloading model assets from those services.

## Run locally

The app has no build step. Use Node.js 22 or later, npm and Python 3 for development and tests. To run the app, serve `src/` over HTTP (ES modules and web workers need an HTTP origin):

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory src
```

Then open <http://127.0.0.1:8000> in a modern browser.

## Deploy to GitHub Pages

The [Pages workflow](.github/workflows/deploy-pages.yml) publishes the contents of `src/` whenever changes reach `main`, or when the workflow is started manually. In repository **Settings → Pages**, set the publishing source to **GitHub Actions**. The live app is at <https://mylokaye.me/SSR-Feedback-Analyser/>.

## Test

Install the project dependencies and Chromium’s Playwright shell:

```sh
npm ci
npx playwright install chromium --only-shell
npm test
```

`npm test` checks JavaScript types, runs the Node.js unit tests and runs browser tests. The browser tests use controlled worker messages or deterministic model vectors, so they do not need to download the real model. To run browser tests in all three Playwright engines:

```sh
npx playwright install chromium firefox webkit
npx playwright test --browser=all
```

## Project layout

| Path | Purpose |
| --- | --- |
| [`src/index.html`](src/index.html) | Form, default reference statements and results markup. |
| [`src/assets/person.bubble.svg`](src/assets/person.bubble.svg) | Logo mark displayed before the page title. |
| [`src/app.js`](src/app.js) | Input validation, local reference storage and worker coordination. |
| [`src/scoring.js`](src/scoring.js) | Worker that loads the embedding model and scores comments against reference statements. |
| [`src/ratings.js`](src/ratings.js) | Similarity-based rating selection, tie detection and NPS summary calculations. |
| [`src/style.css`](src/style.css) | Layout, typography and responsive styling. |
| [`tests/`](tests/) | Unit and browser tests. |
| [`types/`](types/) | Shared request/reply types used to type-check the worker interface. |
| [`playwright.config.js`](playwright.config.js) | Browser test configuration and local test server. |

## Limitations

- Ratings are semantic similarity estimates against the chosen reference statements. They are not calibrated probabilities and may not match customer survey answers. Test the approach against independently rated feedback before using it in reporting.
- Results depend on the wording and representativeness of the reference statements. Users can edit them, but the app does not validate or calibrate a custom set.
- Explicit negative wording receives a small context cue before embedding to reduce polarity flips. This is a safeguard, not a full sentiment classifier, and indirect criticism may still be misread.
- The current interface and reference statements are designed for English.
- A tied best rating stops the whole batch so that the app does not silently assign an arbitrary score.

## Acknowledgements

- [Inter](https://github.com/rsms/inter) by Rasmus Andersson and the Inter Project Authors. The site serves the variable Latin font from [Fontsource](https://www.npmjs.com/package/@fontsource-variable/inter) locally under the [SIL Open Font License 1.1](src/assets/fonts/Inter-LICENSE.txt).
- The rating approach was inspired by the research paper [“LLMs Reproduce Human Purchase Intent via Semantic Similarity Elicitation of Likert Ratings”](https://arxiv.org/abs/2510.08338) and the [Semantic Similarity Rating project from PyMC Labs](https://github.com/pymc-labs/semantic-similarity-rating). This repository adapts the reference-statement comparison approach to customer comments; it is an independent browser implementation.
- Text embeddings are provided by [Transformers.js](https://github.com/huggingface/transformers.js) and the [Xenova/all-MiniLM-L6-v2 model](https://huggingface.co/Xenova/all-MiniLM-L6-v2), an ONNX-compatible version of [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).
- Browser testing uses [Playwright](https://playwright.dev/); type checking uses [TypeScript](https://www.typescriptlang.org/).
- The app was coded with OpenAI Codex using GPT-6.3 Astra.

## License

No license has been added to this repository. Public visibility alone does not grant permission to reuse or redistribute its code. Choose and add a license before presenting it as an open-source project.
