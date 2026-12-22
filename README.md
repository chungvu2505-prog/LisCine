# LisCine · Browser Video & Color Tools

LisCine is a browser-first video post-production workspace. Phase 1 delivers reference-based color matching and 3D LUT export. It is designed for Safari on iPad and modern desktop browsers.

## Phase 1 features

- Load a source frame and a reference frame from Photos or Files.
- Reinhard color transfer in CIE L*a*b* using per-channel means and standard deviations.
- Optional gentle global neutralization / exposure preparation.
- Match intensity from 0–100%.
- Before / After comparison slider.
- Export 17³ or 33³ .cube LUT files for compatible grading applications.
- Local processing in the browser. Images are not uploaded to a server.

## Run locally

Open `index.html` in a modern browser. For service-worker/PWA testing, serve this folder over localhost, for example:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Publish with GitHub Pages

1. Open the repository **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch **main** and folder **/(root)**, then save.
4. After deployment, open `https://chungvu2505-prog.github.io/LisCine/` in Safari.
5. On iPad, use **Share → Add to Home Screen** to install LisCine.

No build step, paid API, account, or server-side processing is required.

## Color transform

For each image, LisCine samples pixels, converts sRGB to CIE Lab, and calculates the mean and standard deviation for L, a, and b. Each source Lab channel is normalized by its source distribution and remapped to the reference distribution. Intensity blends the original and transferred Lab values.

The exported LUT applies the same transfer statistics to each RGB lattice point. .cube values are written in normalized RGB with red varying fastest.

## Notes and limitations

- Reinhard transfer matches global color statistics, not local objects or semantic regions. It is a practical starting point, not a full shot-matching system.
- The optional balance stage is intentionally gentle and global.
- A LUT encodes a fixed transform and may not reproduce every source-specific preview adjustment perfectly across footage with different scene content.
- Safari memory is finite. For smoother iPad use, start with still frames around 4K or smaller.
- Phase 2, including scene cut detection and JSON / EDL / XML timeline export, is planned but not part of this Phase 1 build.

## Project structure

```text
LisCine/
├── index.html
├── styles.css
├── app.js
├── manifest.webmanifest
├── sw.js
├── README.md
└── LICENSE
```

## License

MIT. See `LICENSE`.
