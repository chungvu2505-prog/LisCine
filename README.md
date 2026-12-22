# LisCine · Browser Video & Color Tools

LisCine is a browser-first post-production workspace. Phase 1 provides reference-based color matching and 3D LUT export. Processing runs locally in the browser; no image upload, backend, or paid API is used.

## Phase 1

- Load a source frame and a reference frame from Photos or Files.
- Reinhard color transfer in CIE L*a*b* with finite-value and flat-channel safeguards.
- Optional gentle global balance.
- Match intensity from 0–100%.
- Before / After comparison.
- Export 17³ or 33³ .cube LUT files.
- Image working dimensions are downscaled to a maximum 1800 px long edge to reduce memory pressure on iPadOS.

## Run locally

Serve this folder from localhost, for example:

    python3 -m http.server 8000

Then open http://localhost:8000.

## Publish with GitHub Pages

1. Open repository Settings → Pages.
2. Under Build and deployment, choose Deploy from a branch.
3. Select branch main and folder /(root), then press Save.

After deployment, open https://chungvu2505-prog.github.io/LisCine/ in Safari. On iPad, use Share → Add to Home Screen.

## Quick verification

### DaVinci Resolve

1. Export a .cube file from LisCine.
2. In DaVinci Resolve, open the Color page and add the LUT file to the LUT folder using the LUT menu / Open LUT Folder, then refresh the LUT list.
3. Apply the LisCine LUT from the LUT browser to a clip and confirm that it appears in the node graph. Menu wording may vary by Resolve version.

### CapCut

1. Export the .cube file from LisCine.
2. Open a project and locate the app's LUT / custom-LUT import control if available in the installed CapCut version.
3. Import the file and verify the effect on a clip. Custom LUT availability and import steps vary by CapCut platform and version.

### Offline PWA on Safari iPad A16

1. Open the deployed HTTPS site in Safari and wait for the page and assets to finish loading.
2. Use Share → Add to Home Screen, then launch LisCine from the Home Screen once while online.
3. Enable Airplane Mode and reopen LisCine. Confirm the app shell loads offline. Image processing still runs locally; newly selected images must be available on the device.

## Color transform and LUT behavior

Source and reference images are downscaled before processing. sRGB is linearized before conversion to XYZ and CIE Lab. Reinhard transfer uses per-channel mean and standard deviation, with safe fallbacks for flat or invalid channels.

The exported .cube is a static transform derived from the current source/reference frame pair and selected intensity. It cannot adapt to a different scene, exposure, or lighting condition. Re-run matching for materially different shots.

The LUT uses the standard header, exactly N³ RGB triplets, and red-fastest ordering (red varies in the innermost loop). Values are clamped to normalized finite RGB.

## Limitations

- Reinhard transfer matches global color statistics, not local objects or semantic regions.
- The LUT is a static transform and may not reproduce a source-specific preview exactly on footage with different image statistics.
- Browser and iPad memory limits still apply; the 1800 px working-edge cap reduces but cannot eliminate all device-specific memory limits.
- Phase 2 scene detection and timeline export are intentionally out of scope for this Phase 1 revision.

## Files

- index.html
- styles.css
- app.js
- manifest.webmanifest
- sw.js
- README.md
- LICENSE

## License

MIT. See LICENSE.
