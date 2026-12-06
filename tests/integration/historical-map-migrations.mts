import { copyFile, readdir } from "node:fs/promises";
import { join } from "node:path";

export const marinefordWorldRevision = "a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8";

export async function copyMapMigrations(source: URL, target: string, after: string, through = "9999") {
  const names = (await readdir(source))
    .filter(name => /^\d{4}_.+\.sql$/.test(name) && name.slice(0, 4) > after && name.slice(0, 4) <= through)
    .sort();
  for (const name of names) await copyFile(new URL(name, source), join(target, name));
  return names;
}
