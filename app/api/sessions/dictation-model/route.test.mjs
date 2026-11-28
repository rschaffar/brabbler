import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { createJiti } from "jiti";

const originalAgentDir = process.env.PI_CODING_AGENT_DIR;
const testAgentDir = await mkdtemp(join(tmpdir(), "brabbler-dictation-model-"));
process.env.PI_CODING_AGENT_DIR = testAgentDir;
const jiti = createJiti(import.meta.url, { alias: { "@": process.cwd() }, interopDefault: true, moduleCache: false, fsCache: false });
const { GET, PUT } = await jiti.import("./route.ts");

after(async () => {
  if (originalAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
  else process.env.PI_CODING_AGENT_DIR = originalAgentDir;
  await rm(testAgentDir, { recursive: true, force: true });
});

function request(model, contentType = "application/json") {
  return new Request("http://localhost/api/sessions/dictation-model", {
    method: "PUT", headers: { "Content-Type": contentType, Host: "localhost" }, body: JSON.stringify({ model }),
  });
}

test("dictation model defaults to the session model and saves an exact provider/id", async () => {
  assert.deepEqual(await (await GET()).json(), { model: null });
  const model = { provider: "openai-codex", modelId: "gpt-5.6-luna" };
  assert.deepEqual(await (await PUT(request(model))).json(), { model });
  assert.deepEqual(await (await GET()).json(), { model });
  assert.deepEqual(JSON.parse(await readFile(join(testAgentDir, "brabbler", "dictation-settings.json"), "utf8")), { model });
  assert.deepEqual(await (await PUT(request(null))).json(), { model: null });
  assert.deepEqual(await (await GET()).json(), { model: null });
});

test("does not replace damaged server settings", async () => {
  const path = join(testAgentDir, "brabbler", "dictation-settings.json");
  await writeFile(path, '{"model":{"provider":"bad"}}');
  assert.equal((await GET()).status, 500);
  assert.equal((await PUT(request(null))).status, 500);
  assert.equal(await readFile(path, "utf8"), '{"model":{"provider":"bad"}}');
  await writeFile(path, "{}");
});

test("rejects invalid selections without replacing the saved setting", async () => {
  for (const model of ["luna", {}, { provider: "", modelId: "model" }, { provider: "test", modelId: " " }]) {
    assert.equal((await PUT(request(model))).status, 400);
  }
  assert.equal((await PUT(request(null, "text/plain"))).status, 415);
  assert.deepEqual(await (await GET()).json(), { model: null });
});
