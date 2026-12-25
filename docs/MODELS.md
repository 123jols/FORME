# Models

What FORME uses to read photos and style outfits, where it comes from and what it cannot do.

## In the browser

| | Garment detector | Runtime |
|---|---|---|
| What | `onnx-community/yolos-fashionpedia-ONNX`, revision `3a222b407d2d133b20bcab308559223dfb2d706b`, `q4f16` | onnxruntime-web, wasm, one thread |
| Size | 30,306,057 bytes | 14,264,838 bytes |
| From | huggingface.co, after the person presses "Find the clothes" | this site, `public/assets/ort` |
| Licence | MIT for the original `valentinafevu/yolos-fashionpedia`; Apache-2.0 for the YOLOS base; the ONNX repository itself declares no licence | MIT |

Runs in a worker that is closed after each photo. The browser keeps the download. The photo does not leave the device.
After updating onnxruntime-web, copy `ort-wasm-simd-threaded.{mjs,wasm}` from its `dist` again; a test compares them.

**What it knows:** kind of garment, position, confidence. **Measured from the pixels, not by the model:** colour.
**What it cannot know, so it stays unset:** fabric, fit, brand, pattern. Below 70% confidence a piece is marked "Please check".

Results on our six reference photos (2.5 to 3 s each in Node on the development PC):

- 1, 2, 3: jacket, tee, trousers and shoes found, with sensible colours.
- 4: two people separated; the sweatshirt was only a weak guess (0.36).
- 6: weak (trousers 0.49, shoe 0.91).
- 7: wrong. Hoodies were read as a dress (0.44).

Backgrounds of garment photos are removed by a flood fill, with no model. It needs a plain background.

### Considered and not used

| Model | Why not |
|---|---|
| `Xenova/segformer_b2_clothes` | NVIDIA SegFormer licence: research and evaluation only |
| `onnx-community/ISNet-ONNX` | AGPL-3.0 |
| `onnx-community/BiRefNet_lite-ONNX` | MIT, but 114 to 224 MB and heavy on memory |
| `onnx-community/ormbg-ONNX`, `Xenova/modnet` | Trained on people, not garments; not tried |

## On the server, optional

`claude-opus-5-6` through the Anthropic API, only when `ANTHROPIC_API_KEY` is set and the person chooses it.

- Photo reading: sends the cleaned photo after consent. Stylist: sends the words, budget, weather if it is on, and a list of clothes. No names, notes or measurements.
- This model requires 30-day data retention at Anthropic. Server-side fallbacks are on: a declined request may be answered by another Claude model.
- Limits: per address, and 500 requests a day for all visitors together.
- Not yet run against the live API: no key was available during development.

## Not available

Photo try-on, editorial pictures and garment reconstruction have interfaces in `src/ai/providers` and report themselves as unavailable. The 3D studio is the fitting.
Matching, One Piece Five Looks, Reverse Styling, Wardrobe Intelligence and the default stylist are rules, not AI.
