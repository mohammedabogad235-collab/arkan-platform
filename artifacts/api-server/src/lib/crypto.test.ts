import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "./crypto";

test("new password hashes use bcrypt and verify without rehashing", async () => {
  const password = "correct horse battery staple";
  const passwordHash = await hashPassword(password);

  assert.match(passwordHash, /^\$2[aby]\$/);
  assert.deepEqual(await verifyPassword(password, passwordHash), {
    valid: true,
    needsRehash: false,
  });
  assert.equal((await verifyPassword("wrong password", passwordHash)).valid, false);
});

test("valid legacy hashes verify once and request migration", async () => {
  const password = "legacy-password";
  const legacyHash = createHash("sha256")
    .update(`${password}arkan-pwd-salt-2024`)
    .digest("hex");

  assert.deepEqual(await verifyPassword(password, legacyHash), {
    valid: true,
    needsRehash: true,
  });
});
