import esbuild from "esbuild";
import process from "node:process";

const production = process.argv[2] === "production";

const context = await esbuild.context({
  entryPoints: {
    content: "chrome-extension/src/content.ts",
    popup: "chrome-extension/src/popup.ts"
  },
  bundle: true,
  format: "iife",
  logLevel: "info",
  minify: production,
  outdir: "chrome-extension/dist",
  platform: "browser",
  sourcemap: production ? false : "inline",
  target: "chrome120",
  treeShaking: true
});

if (production) {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}
