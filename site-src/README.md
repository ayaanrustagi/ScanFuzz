# ScanFuzz website

`npm install`, then `npm run dev` and open http://127.0.0.1:8840. The page reloads after every change.

`npm run build` writes the finished site to `../docs`, which GitHub Pages serves. Do not edit files in `docs` by hand.

- `public/` is copied as it is: the page, fonts, pictures and `scan.bin`.
- `src/main.js` turns scroll and pointer into a pose. `src/world.js` draws it. `src/shaders.js` holds the shader code.
- `src/colours.js` has the three colour scales. The page colours come from there too.
- `src/swap.js` is the swap game. `npm test` checks it.
- `tools/volume.py ../source/lobes.bin ../public/art preview.png` makes `scan.bin`, the 3D scan. The outside is the credited brain model. The folds and tissue inside are made up by the script.
- `tools/film.mjs <folder> 390x844` takes pictures down the page. Add `reduce` for reduced motion or `flat` for a browser without 3D.
- `npm run check` uses the page like a visitor. Start `npm run dev` first. It needs Google Chrome.

## Credits

- Brain shape: [Brain AS.stl](https://commons.wikimedia.org/wiki/File:Brain_AS.stl) by AgnieszkaStarostecka, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It was smoothed, simplified and turned into a 3D grid. The folds and tissue inside were added by code.
- [Three.js](https://threejs.org/) (MIT) and [GSAP](https://gsap.com/standard-license/) (its own standard license).
- Fonts: Hubot Sans, Mona Sans and JetBrains Mono, all under the SIL Open Font License.

Each license is next to its files in `public/art/`.
