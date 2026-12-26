import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";

const pg = new EmbeddedPostgres({
  databaseDir: ".localdb", user: "postgres", password: "postgres", port: 5433, persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {},
});
const fresh = !existsSync(".localdb/PG_VERSION");
if (fresh) await pg.initialise();
await pg.start();
if (fresh) for (const name of ["twiggy", "twiggy_test"]) await pg.createDatabase(name);
console.log("Postgres ready on 127.0.0.1:5433");
setInterval(() => {}, 1 << 30);
