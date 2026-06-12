import fs from "node:fs";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const from = path.join(root, "src", "renderer");
const to = path.join(root, "dist", "renderer");

fs.mkdirSync(to, { recursive: true });
for (const name of ["settings.html", "settings.css"]) {
  fs.copyFileSync(path.join(from, name), path.join(to, name));
}
