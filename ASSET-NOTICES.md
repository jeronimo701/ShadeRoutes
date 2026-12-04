# ShadeRoutes source handoff notices

This handoff supplies source for review by its owner. It does not grant a new license for ShadeRoutes project code, illustration, character/portrait artwork, icons, or original or assembled markers. Confirm release permissions and choose a project license separately before public distribution. Third-party data and code retain their own terms.

- Bundled map extracts: OpenStreetMap contributors, Open Database License (ODbL 1.0). Attribution, OSM data and ODbL: https://www.openstreetmap.org/copyright . Assets with the JSON extension include regional extracts and derived display metadata; see export-area.py, fetch-demo.py, fetch-region.py and export-terrain-demo.py and the per-file metadata. Audit attribution and any offer/share-alike obligations before public redistribution.
- Terrain: bundled extracts identify their elevation data under the shadeTerrain property. The tooling derives terrain samples from Mapzen Terrain Tiles, with regional data from agencies including USGS. See https://registry.opendata.aws/terrain-tiles/ and the relevant providers' notices; different tiles can have different terms.
- MapLibre GL JS 5.24.1: vendored code and stylesheet in gl-assets, with gl-assets/maplibre-LICENSE.txt. Upstream: https://github.com/maplibre/maplibre-gl-js .
- polygon-clipping: vendored code, MIT notice in gl-assets/polygon-clipping-LICENSE.txt. Upstream: https://github.com/mfogel/polygon-clipping .
- Ubuntu typefaces: Ubuntu Font Licence 1.0, preserved in assets/fonts/UFL.txt.
- AndroidX Core 1.15.0 and AndroidX Window Java 1.5.1 are built from Maven dependencies. Review dependency notices when publicly distributing the application.
- Map themes named after other products are independently drawn here; names indicate visual inspiration, not endorsement. Audit use of product names/trademarks and artwork provenance before publication. Verify permission to publish the Eva portrait/chibi/animation, app icon and marker illustrations, even when a separate license file does not accompany the assets.

The archive does not include private signing material, access tokens, local configuration, personal downloaded maps or built APKs. The handoff is not a determination that the archive can be redistributed publicly. Preserve these notices and the included third-party license texts.
