import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { recipes } from "../src/catalog/index.mjs";
import { q } from "../src/catalog/format.mjs";
import {
  defaults,
  prepare,
  example,
  searchLibrary,
  customRecipe,
  emptyLibrary,
  readLibrary,
  categories,
} from "../src/workspace/library.mjs";
import { legacyHashes } from "../src/workspace/legacy.mjs";
import { withRemote } from "../src/workspace/remote.mjs";

const byId = (id) => recipes.find((r) => r.id === id);
test("catalog identifiers, section routes and incoming links stay valid", () => {
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length);
  for (const id of Object.values(legacyHashes)) assert.ok(byId(id), id);
  for (const recipe of recipes) {
    assert.ok(categories[recipe.category]);
    assert.equal(
      (recipe.fields || []).length,
      new Set((recipe.fields || []).map((f) => f.key)).size,
    );
  }
});
for (const recipe of recipes) {
  test(recipe.id + " generates valid example output", () => {
    const values = defaults(recipe);
    for (const f of recipe.fields || [])
      if (!values[f.key] && !f.optional) values[f.key] = f.placeholder;
    const generated = prepare(recipe, values);
    assert.deepEqual(generated.errors, {});
    assert.ok(generated.output, generated.problem);
    if (!recipe.lang || recipe.lang === "shell") {
      const syntax = spawnSync("/bin/sh", ["-n"], { input: generated.output });
      assert.equal(syntax.status, 0, syntax.stderr.toString());
    }
  });
}
test("real command output requires valid user data; examples are separate", () => {
  const r = byId("server-connect");
  assert.equal(prepare(r, defaults(r)).output, "");
  assert.match(example(r), /app.example.com/);
  const values = defaults(r, { host: "app.example.com", port: "99999" });
  assert.ok(prepare(r, values).errors.port);
  assert.equal(
    prepare(r, { ...values, port: "2222", user: "deploy" }).output,
    "ssh -p 2222 'deploy@app.example.com'",
  );
});
test("local and remote shells retain exact WP-CLI arguments", () => {
  const recipe = withRemote(byId("wp-replace-preview"), "ssh");
  const vals = {
    ...defaults(recipe, {
      host: "app.example.com",
      user: "deploy",
      port: "2201",
      wpPath: "/srv/Neil’s site",
    }),
    search: "old's url",
    replacement: "new site",
  };
  const result = prepare(recipe, vals);
  assert.deepEqual(result.errors, {});
  const ssh = spawnSync("/bin/sh", [
    "-c",
    "ssh(){ printf '%s\\0' \"$@\"; }; " + result.output,
  ]);
  const args = ssh.stdout.toString().split("\0").slice(0, -1);
  assert.deepEqual(args.slice(0, 4), [
    "-t",
    "-p",
    "2201",
    "deploy@app.example.com",
  ]);
  const wp = spawnSync("/bin/sh", [
    "-c",
    "wp(){ printf '%s\\0' \"$@\"; }; " + args[4],
  ])
    .stdout.toString()
    .split("\0");
  for (const arg of [
    "--path=/srv/Neil’s site",
    "old's url",
    "new site",
    "--dry-run",
  ])
    assert.ok(wp.includes(arg), arg);
});
test("custom fields retain a literal shell argument across quotes and spaces", () => {
  const value = "a'b c";
  const recipe = customRecipe({
    id: "custom-1",
    title: "Print",
    template: "printf '%s' {{name}}",
  });
  const res = spawnSync("/bin/sh", ["-c", recipe.build({ name: value })]);
  assert.equal(res.stdout.toString(), value);
  assert.deepEqual(
    recipe.fields.map((f) => f.key),
    ["name"],
  );
  assert.equal(q(""), "''");
});
test("finds executable names and natural language tasks", () => {
  for (const [query, id] of [
    ["scp", "server-download"],
    ["search replace", "wp-replace-preview"],
    ["gzip", "server-gzip"],
    ["install dependencies", "composer-project-install"],
  ])
    assert.ok(
      searchLibrary(recipes, query).some((r) => r.id === id),
      query,
    );
});
test("malformed browser storage recovers; only recent IDs persist", () => {
  assert.deepEqual(readLibrary("not json"), emptyLibrary);
  assert.deepEqual(
    readLibrary(
      JSON.stringify({
        ...emptyLibrary,
        recent: ["server-connect", { host: "personal host" }],
      }),
    ).recent,
    ["server-connect"],
  );
});
