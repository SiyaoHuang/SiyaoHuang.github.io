/* Create an offline, single-file distribution without an npm install.
   Read the dependency order from the playable page itself. */
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const read = (name) => readFileSync(path.join(__dirname, name), "utf8");
const target = path.resolve(process.argv[2] || "弦间-断潮.html");
const licences = ["THREE-LICENSE.txt", "RAPIER-LICENSE.txt"]
  .map((name) => name + "\n" + read(name))
  .join("\n\n");
const html = read("index.html")
  .replace(
    /<link rel="stylesheet" href="([\w.-]+\.css)"\s*\/?>/g,
    (_all, file) => "<style>\n" + read(file) + "\n</style>",
  )
  .replace(/<script src="([\w.-]+\.js)"><\/script>/g, (_all, file) => {
    const script = read(file);
    if (/<\/script/i.test(script)) throw Error("Unsafe inline closing tag in " + file);
    return "<script>\n" + script + "\n</script>";
  })
  .replace("</body>", () => "<!--\n" + licences + "\n-->\n</body>");
if (/<script\s+src=|rel="stylesheet"/i.test(html)) throw Error("Unbundled assets remain");
writeFileSync(target, html, { flag: "wx" });
console.log(target);
