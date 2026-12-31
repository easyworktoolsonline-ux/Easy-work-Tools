# Local OCR assets

The browser loads these unmodified npm distribution files only when OCR is needed.

- tesseract.js 6.0.1, dist/tesseract.min.js and dist/worker.min.js with their notices and LICENSE.md
- tesseract.js-core 6.0.0, tesseract-core-lstm.wasm.js with LICENSE
- @tesseract.js-data/eng 1.0.0, 4.0.0_best_int/eng.traineddata.gz (English Tesseract data, Apache 2.0)

Use the pinned packages for reproducible updates. The client supplies local URLs for the worker, engine and language data. No CDN fallback is required.
