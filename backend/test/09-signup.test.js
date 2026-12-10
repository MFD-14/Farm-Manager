import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prepareDb, q } from "./helpers.js";
import { createApp } from "../src/app.js";
import { setOwnerAccount } from "../src/jobs/set-owner.js";

let server, base;

async function api(path, { method = "GET", token, body } = {}) {
  const resp = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* raw */ }
  return { status: resp.status, json };
}
const login = (email, password) => api("/api/auth/login", { method: "POST", body: { email, password } });

before(async () => {
  await prepareDb();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test("installer step makes the owner's own email the owner account", async () => {
  const before = (await login("owner@woodlands.farm", "woodlands")).json.token;
  const r = await setOwnerAccount({ email: "Boss@Example.com", password: "boss-pass-1" });
  assert.equal(r.action, "renamed starter owner");
  assert.equal((await login("owner@woodlands.farm", "woodlands")).status, 401);
  const me = await login("boss@example.com", "boss-pass-1");
  assert.equal(me.status, 200);
  assert.equal(me.json.user.role, "owner");
  assert.equal((await api("/api/auth/me", { token: before })).status, 401, "old sessions end");
  // Re-running with the same email just updates the password; still one owner.
  assert.equal((await setOwnerAccount({ email: "boss@example.com", password: "boss-pass-2" })).action, "updated");
  assert.equal((await q(`SELECT count(*)::int AS n FROM users WHERE role = 'owner'`)).rows[0].n, 1);
  await assert.rejects(setOwnerAccount({ email: "boss@example.com", password: "short" }), /8 characters/);
});

test("caretaker signs up, waits for approval, then signs in", async () => {
  const owner = (await login("boss@example.com", "boss-pass-2")).json.token;
  const off = await api("/api/users/signup-setting", { method: "PUT", token: owner, body: { auto_approve: false } });
  assert.equal(off.json.auto_approve, false);

  const bad = await api("/api/auth/signup", { method: "POST", body: { name: "T", email: "t@example.com", password: "123" } });
  assert.equal(bad.status, 400);
  const su = await api("/api/auth/signup", { method: "POST",
    body: { name: "Tafadzwa", email: "Taf@Example.com", password: "taf-pass-1", phone: "+263772222222" } });
  assert.equal(su.status, 201);
  assert.equal((await api("/api/auth/signup", { method: "POST",
    body: { name: "Again", email: "taf@example.com", password: "taf-pass-1" } })).status, 409);

  const waiting = await login("taf@example.com", "taf-pass-1");
  assert.equal(waiting.status, 403);
  assert.match(waiting.json.error, /waiting for the farm owner/);

  assert.equal((await api("/api/users/pending-count", { token: owner })).json.count, 1);
  const list = (await api("/api/users", { token: owner })).json.users;
  assert.equal(list[0].email, "taf@example.com", "sign-ups waiting are listed first");
  assert.equal(list[0].pending_approval, true);

  const care = (await login("caretaker@woodlands.farm", "woodlands")).json.token;
  assert.equal((await api(`/api/users/${list[0].id}/approve`, { method: "POST", token: care })).status, 403);

  const ok = await api(`/api/users/${list[0].id}/approve`, { method: "POST", token: owner });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.user.role, "caretaker");
  const signedIn = await login("taf@example.com", "taf-pass-1");
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.json.user.must_change_password, false, "they chose their own password");
  assert.equal((await api("/api/users/pending-count", { token: owner })).json.count, 0);
  assert.equal((await api(`/api/users/${list[0].id}/decline`, { method: "POST", token: owner })).status, 404,
    "an approved account can't be declined (switch it off instead)");
});

test("owner declines a sign-up and it is removed", async () => {
  const owner = (await login("boss@example.com", "boss-pass-2")).json.token;
  await api("/api/auth/signup", { method: "POST", body: { name: "Stranger", email: "s@example.com", password: "stranger-1" } });
  const id = (await api("/api/users", { token: owner })).json.users.find((u) => u.email === "s@example.com").id;
  assert.equal((await api(`/api/users/${id}/decline`, { method: "POST", token: owner })).status, 200);
  assert.equal((await q(`SELECT 1 FROM users WHERE id = $1`, [id])).rows.length, 0);
  assert.equal((await login("s@example.com", "stranger-1")).status, 401);
});

test("with auto-approve on, sign-ups get straight in and anyone waiting is let in", async () => {
  const owner = (await login("boss@example.com", "boss-pass-2")).json.token;
  await api("/api/users/signup-setting", { method: "PUT", token: owner, body: { auto_approve: false } });
  await api("/api/auth/signup", { method: "POST", body: { name: "Waiting", email: "w@example.com", password: "waiting-1" } });
  assert.equal((await login("w@example.com", "waiting-1")).status, 403);

  const on = await api("/api/users/signup-setting", { method: "PUT", token: owner, body: { auto_approve: true } });
  assert.equal(on.json.auto_approve, true);
  assert.equal((await login("w@example.com", "waiting-1")).status, 200, "waiting account let in");
  assert.equal((await api("/api/users/pending-count", { token: owner })).json.count, 0);

  const su = await api("/api/auth/signup", { method: "POST", body: { name: "New", email: "n@example.com", password: "new-pass-1" } });
  assert.equal(su.json.pending_approval, false);
  const me = await login("n@example.com", "new-pass-1");
  assert.equal(me.status, 200);
  assert.equal(me.json.user.role, "caretaker");
  const care = (await login("caretaker@woodlands.farm", "woodlands")).json.token;
  assert.equal((await api("/api/users/signup-setting", { method: "PUT", token: care, body: { auto_approve: false } })).status, 403);
});

test("an account left waiting is let in at sign-in once auto-approve is on", async () => {
  await q(`UPDATE users SET pending_approval = true, active = false WHERE email = 'n@example.com'`);
  assert.equal((await login("n@example.com", "new-pass-1")).status, 200);
});

test("a sign-in older than a day is renewed on use, so active phones are never signed out", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  const { config } = await import("../src/config.js");
  const me = (await q(`SELECT id, role, token_version FROM users WHERE email = 'caretaker@woodlands.farm'`)).rows[0];
  const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 86_400;
  const old = jwt.sign({ sub: me.id, role: me.role, tv: me.token_version, iat: twoDaysAgo }, config.jwtSecret, { expiresIn: "30d" });
  const r = await fetch(base + "/api/auth/me", { headers: { Authorization: `Bearer ${old}` } });
  assert.equal(r.status, 200);
  const renewed = r.headers.get("X-Token");
  assert.ok(renewed, "renewed token sent");
  assert.ok(jwt.decode(renewed).exp > jwt.decode(old).exp, "renewed token lasts longer");
  const fresh = await login("caretaker@woodlands.farm", "woodlands");
  const r2 = await fetch(base + "/api/auth/me", { headers: { Authorization: `Bearer ${fresh.json.token}` } });
  assert.equal(r2.headers.get("X-Token"), null, "a new token is not renewed");
});
