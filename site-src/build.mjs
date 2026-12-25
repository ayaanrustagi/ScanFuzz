/*
 * Bundles src/ and copies public/. The finished site goes to ../docs, which
 * GitHub Pages serves. The local preview goes to .preview and never touches it.
 */
import { build, context } from "esbuild";
import fs from "node:fs";

const serve = process.argv.includes("--serve");
const OUT = serve ? ".preview" : "../docs";
const KEEP = new Set([".nojekyll"]);

fs.mkdirSync(OUT, { recursive: true });
for (const name of fs.readdirSync(OUT)) if (!KEEP.has(name)) fs.rmSync(`${OUT}/${name}`, { recursive: true });
fs.cpSync("public", OUT, { recursive: true });

const options = {
  entryPoints: { site: "src/main.js", style: "src/site.css" },
  outdir: OUT,
  bundle: true,
  format: "esm",
  target: ["chrome111", "safari16.4", "firefox115"],
  minify: !serve,
  external: ["art/*", "./art/*"],
  legalComments: "none",
  define: { DEV: String(serve) },
  // In development the page reloads itself after every change.
  banner: serve ? { js: 'new EventSource("/esbuild").addEventListener("change",()=>location.reload());' } : {},
  plugins: [{
    name: "copy-public",
    setup: (b) => b.onStart(() => fs.cpSync("public", OUT, { recursive: true })),
  }],
};
if (serve) {
  const ctx = await context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: OUT, port: 8840, host: "127.0.0.1" });
  console.log(`http://127.0.0.1:${port}`);
} else {
  await build(options);
  console.log("built");
}
