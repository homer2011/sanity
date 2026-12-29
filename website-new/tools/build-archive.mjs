// Saves finished events in the archive folder:  node tools/build-archive.mjs 5 6
import fs from "fs"; import path from "path"; import vm from "vm"; import { fileURLToPath } from "url";
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
vm.runInThisContext(["items.js", "data.js", "calc.js"].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") + "\nglobalThis.buildEvent = buildEvent;");
for (const id of process.argv.slice(2).map(Number)) {
  const e = await buildEvent(id);
  fs.writeFileSync(path.join(dir, "archive", `event-${id}.js`), `(globalThis.ARCHIVE ??= {})[${id}] = ${JSON.stringify(e)};\n`);
  console.log(id, e.name, new Date(e.start).toISOString(), new Date(e.end).toISOString(), e.teams.map((t) => `${t.name} ${t.pts} (${t.done} tiles, ${t.members} players, ${t.ehb} h)`).join(" | "), e.players.length + " players", e.drops.length + " drops", e.totH + " h", "no team: " + e.drops.filter((d) => !d.team).length, JSON.stringify(e.fun).slice(0, 700));
}
