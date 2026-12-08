# Talaria Dynamics

Static site for Talaria Dynamics and the Talaria Jet, an individual Boom Prize entry.

- `index.html`: the whole page. Styles are in `site.css`; Three.js loads from jsDelivr.
- `jet-viewer.js`: the 3D viewer on the home page.
- `talaria-jet.glb`: the Talaria Jet outer skin only (no internals, intake ducts capped, generic nozzle).
- `private.html`, `viewer.js`, `final.js`: the earlier Manta Wing page and model. Not linked from the home page.

Netlify: no build command; publish directory is the repo root (set in `netlify.toml`).
