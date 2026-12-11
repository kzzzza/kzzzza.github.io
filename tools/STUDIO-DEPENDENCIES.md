# Studio browser dependencies

RobotVis Studio loads these pinned files from the blog itself. No bundler or new npm dependency is required.

- `three-0.160.0/`: `build/three.module.js` and the controls/loaders used by Studio, including `TGALoader.js` imported by `ColladaLoader.js`. Copied unchanged from the official npm package `three@0.160.0`. MIT license in `LICENSE`.
- `jszip-3.10.1/`: `dist/jszip.min.js` from the official npm package `jszip@3.10.1`. Original license text in `LICENSE.txt`.

When updating a library, copy its transitive module dependencies and license too, update the paths in `source/_widgets/tools/studio.html`, and verify model loading, editing, NPZ export and project ZIP restore in a browser.
