process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-local-verification-only-123456";
process.env.ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || "3600";
process.env.CORS_ORIGINS =
  process.env.CORS_ORIGINS || "http://127.0.0.1:5500,http://localhost:5500";

const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { app } = require("../server");
const { seedData } = require("../seed");

let mongod;
let server;
let baseUrl;
const results = [];

async function apiReq(method, path, { token, body, rawBody, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined) {
    payload = rawBody;
    reqHeaders["Content-Type"] = reqHeaders["Content-Type"] || "application/json";
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    reqHeaders["Content-Type"] = reqHeaders["Content-Type"] || "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });
  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { status: res.status, headers: res.headers, body: json };
}

async function login(email, password) {
  const res = await apiReq("POST", "/auth/tokens", {
    body: { grantType: "password", email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.body.accessToken;
}

async function runTest(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, ok: true, detail });
    console.log(`[PASS] ${id}: ${detail}`);
  } catch (err) {
    results.push({ id, name, ok: false, detail: err.message });
    console.error(`[FAIL] ${id}: ${err.message}`);
    throw err;
  }
}

async function main() {
  if (process.env.USE_ENV_DB === "1" && process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI);
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }

  await seedData();

  server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  try {
    const superAdminToken = await login("gv.admin@sis.hust.edu.vn", "GvAdmin@2026");
    const userManagerToken = await login("gv.manager@sis.hust.edu.vn", "GvManager@2026");
    const auditorToken = await login("gv.auditor@sis.hust.edu.vn", "GvAuditor@2026");
    const memberToken = await login("gv.member@sis.hust.edu.vn", "GvMember@2026");
    const revocableToken = await login("minh.nv235001@sis.hust.edu.vn", "Manager@2026");

    const meManager = (await apiReq("GET", "/me", { token: userManagerToken })).body;
    const meRevocable = (await apiReq("GET", "/me", { token: revocableToken })).body;
    const meAdmin = (await apiReq("GET", "/me", { token: superAdminToken })).body;
    const rolesList = (await apiReq("GET", "/roles?limit=100", { token: superAdminToken })).body.data;
    const byCode = Object.fromEntries(rolesList.map((r) => [r.code, r]));

    // Verify Nguyễn Hữu Trường is first in default list (sort=-createdAt)
    const firstList = (await apiReq("GET", "/users?limit=5", { token: superAdminToken })).body;
    assert.equal(firstList.data[0].email, "truong.nh235447@sis.hust.edu.vn");

    let createdUserId = "";
    const createdEmail = "test.t06@sis.hust.edu.vn";

    await runTest("T01", "GET /users without token", async () => {
      const r = await apiReq("GET", "/users");
      assert.equal(r.status, 401);
      assert.equal(r.body.error.code, "UNAUTHENTICATED");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T02", "GET /users as member", async () => {
      const r = await apiReq("GET", "/users", { token: memberToken });
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "FORBIDDEN");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T03", "GET /users?page=2&limit=3&sort=fullName", async () => {
      const r = await apiReq("GET", "/users?page=2&limit=3&sort=fullName", {
        token: auditorToken,
      });
      assert.equal(r.status, 200);
      assert.equal(r.body.meta.page, 2);
      assert.equal(r.body.meta.limit, 3);
      assert.equal(r.body.data.length, 3);
      return `${r.status}, meta page=${r.body.meta.page}, totalItems=${r.body.meta.totalItems}`;
    });

    await runTest("T04", "GET /users?q=nguyen&status=active", async () => {
      const r = await apiReq("GET", "/users?q=nguyen&status=active", {
        token: auditorToken,
      });
      assert.equal(r.status, 200);
      assert.ok(r.body.data.length >= 2);
      for (const u of r.body.data) {
        assert.equal(u.status, "active");
        assert.ok(`${u.fullName} ${u.email}`.toLowerCase().includes("nguyen"));
      }
      return `${r.status}, ${r.body.data.length} bản ghi khớp`;
    });

    await runTest("T05", "GET /users?limit=500", async () => {
      const r = await apiReq("GET", "/users?limit=500", { token: auditorToken });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, "INVALID_QUERY_PARAMETER");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T06", "POST /users valid", async () => {
      const r = await apiReq("POST", "/users", {
        token: userManagerToken,
        body: {
          email: createdEmail,
          fullName: "Nguyễn Kiểm Thử",
          phone: "+84901234567",
          password: "Test@2026",
        },
      });
      assert.equal(r.status, 201);
      assert.ok(r.headers.get("location"));
      assert.equal(r.body.passwordHash, undefined);
      assert.equal(r.body.roles[0].code, "member");
      createdUserId = r.body.id;
      return `${r.status}, Location=${r.headers.get("location")}, không có passwordHash`;
    });

    await runTest("T07", "POST /users duplicate email", async () => {
      const r = await apiReq("POST", "/users", {
        token: userManagerToken,
        body: {
          email: createdEmail,
          fullName: "Trùng Email",
          password: "Test@2026",
        },
      });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, "EMAIL_ALREADY_EXISTS");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T08", "POST /users weak password", async () => {
      const r = await apiReq("POST", "/users", {
        token: userManagerToken,
        body: {
          email: "weak@sis.hust.edu.vn",
          fullName: "Yếu Mật Khẩu",
          password: "123",
        },
      });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, "VALIDATION_ERROR");
      assert.ok(r.body.error.details.some((d) => d.issue === "WEAK_PASSWORD"));
      return `${r.status} ${r.body.error.code} (WEAK_PASSWORD)`;
    });

    await runTest("T09", "POST /users privilege escalation", async () => {
      const r = await apiReq("POST", "/users", {
        token: userManagerToken,
        body: {
          email: "esc@sis.hust.edu.vn",
          fullName: "Leo Thang",
          password: "Test@2026",
          roleIds: [byCode["super-admin"].id],
        },
      });
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "PRIVILEGE_ESCALATION");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T10", "PATCH /users/:id partial update phone", async () => {
      const r = await apiReq("PATCH", `/users/${createdUserId}`, {
        token: userManagerToken,
        body: { phone: "+84911222333" },
      });
      assert.equal(r.status, 200);
      assert.equal(r.body.phone, "+84911222333");
      assert.equal(r.body.fullName, "Nguyễn Kiểm Thử");
      assert.equal(r.body.email, createdEmail);
      return `${r.status}, chỉ cập nhật phone`;
    });

    await runTest("T11", "PATCH /users/:id forbidden field roles", async () => {
      const r = await apiReq("PATCH", `/users/${createdUserId}`, {
        token: userManagerToken,
        body: { roles: [byCode["auditor"].id] },
      });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, "VALIDATION_ERROR");
      assert.ok(r.body.error.details.some((d) => d.issue === "FIELD_NOT_ALLOWED"));
      return `${r.status} ${r.body.error.code} (FIELD_NOT_ALLOWED)`;
    });

    await runTest("T12", "PATCH /users/<self> status=locked", async () => {
      const r = await apiReq("PATCH", `/users/${meManager.id}`, {
        token: userManagerToken,
        body: { status: "locked" },
      });
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "SELF_ACTION_FORBIDDEN");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T13", "PUT /users/:id/roles/<auditor> twice idempotent", async () => {
      const r1 = await apiReq("PUT", `/users/${createdUserId}/roles/${byCode["auditor"].id}`, {
        token: userManagerToken,
      });
      const r2 = await apiReq("PUT", `/users/${createdUserId}/roles/${byCode["auditor"].id}`, {
        token: userManagerToken,
      });
      assert.equal(r1.status, 204);
      assert.equal(r2.status, 204);
      const rolesAfter = (
        await apiReq("GET", `/users/${createdUserId}/roles`, { token: userManagerToken })
      ).body.data;
      assert.equal(
        rolesAfter.filter((x) => x.id === byCode["auditor"].id).length,
        1
      );
      return `${r1.status}, ${r2.status}, không trùng`;
    });

    await runTest("T14", "PUT /users/:id/roles/<super-admin> as user-manager", async () => {
      const r = await apiReq(
        "PUT",
        `/users/${createdUserId}/roles/${byCode["super-admin"].id}`,
        { token: userManagerToken }
      );
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "PRIVILEGE_ESCALATION");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T15", "Immediate role revocation takes effect on next request", async () => {
      const del = await apiReq(
        "DELETE",
        `/users/${meRevocable.id}/roles/${byCode["user-manager"].id}`,
        { token: superAdminToken }
      );
      assert.equal(del.status, 204);
      const nextCall = await apiReq("GET", "/users", { token: revocableToken });
      assert.equal(nextCall.status, 403);
      assert.equal(nextCall.body.error.code, "FORBIDDEN");
      await apiReq(
        "PUT",
        `/users/${meRevocable.id}/roles/${byCode["user-manager"].id}`,
        { token: superAdminToken }
      );
      return `${nextCall.status} ${nextCall.body.error.code} ngay lập tức`;
    });

    await runTest("T16", "DELETE /users/:id as user-manager", async () => {
      const r = await apiReq("DELETE", `/users/${createdUserId}`, {
        token: userManagerToken,
      });
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "FORBIDDEN");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T17", "DELETE /users/:id as super-admin -> soft delete", async () => {
      const del = await apiReq("DELETE", `/users/${createdUserId}`, {
        token: superAdminToken,
      });
      assert.equal(del.status, 204);
      const getAfter = await apiReq("GET", `/users/${createdUserId}`, {
        token: superAdminToken,
      });
      assert.equal(getAfter.status, 404);
      assert.equal(getAfter.body.error.code, "USER_NOT_FOUND");
      const loginAfter = await apiReq("POST", "/auth/tokens", {
        body: { grantType: "password", email: createdEmail, password: "Test@2026" },
      });
      assert.equal(loginAfter.status, 401);
      return `${del.status}; GET -> ${getAfter.status}; login -> ${loginAfter.status}`;
    });

    await runTest("T18", "GET /users/abc invalid ObjectId", async () => {
      const r = await apiReq("GET", "/users/abc", { token: superAdminToken });
      assert.equal(r.status, 404);
      assert.equal(r.body.error.code, "USER_NOT_FOUND");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T19", "POST /roles duplicate code", async () => {
      const r = await apiReq("POST", "/roles", {
        token: superAdminToken,
        body: { code: "tro-giang", name: "Trợ giảng trùng", permissions: ["users:read"] },
      });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, "ROLE_CODE_EXISTS");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T20", "PUT /roles/<member>/permissions system protected", async () => {
      const r = await apiReq("PUT", `/roles/${byCode["member"].id}/permissions`, {
        token: superAdminToken,
        body: { permissions: ["users:read"] },
      });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, "SYSTEM_ROLE_PROTECTED");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T21", "DELETE /roles/<tro-giang> in use", async () => {
      const r = await apiReq("DELETE", `/roles/${byCode["tro-giang"].id}`, {
        token: superAdminToken,
      });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, "ROLE_IN_USE");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T22", "PUT /roles/:id/permissions unknown users:fly", async () => {
      const r = await apiReq("PUT", `/roles/${byCode["tro-giang"].id}/permissions`, {
        token: superAdminToken,
        body: { permissions: ["users:fly"] },
      });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, "PERMISSION_NOT_FOUND");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T23", "Spoofed X-User-Role header ignored", async () => {
      const r = await apiReq("GET", "/users", {
        token: memberToken,
        headers: { "X-User-Role": "admin" },
      });
      assert.equal(r.status, 403);
      assert.equal(r.body.error.code, "FORBIDDEN");
      return `${r.status} ${r.body.error.code}`;
    });

    await runTest("T24", "POST /users malformed JSON", async () => {
      const r = await apiReq("POST", "/users", {
        token: userManagerToken,
        rawBody: '{ "email": ',
      });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, "MALFORMED_JSON");
      return `${r.status} ${r.body.error.code}`;
    });

    // Additional mandatory business rule & edge-case verification
    await runTest("EXTRA-LOCKED", "Locked account login -> 403 ACCOUNT_LOCKED + locked token -> 401", async () => {
      const lockRes = await apiReq("PATCH", `/users/${meRevocable.id}`, {
        token: superAdminToken,
        body: { status: "locked" },
      });
      assert.equal(lockRes.status, 200);
      const loginLocked = await apiReq("POST", "/auth/tokens", {
        body: {
          grantType: "password",
          email: "minh.nv235001@sis.hust.edu.vn",
          password: "Manager@2026",
        },
      });
      assert.equal(loginLocked.status, 403);
      assert.equal(loginLocked.body.error.code, "ACCOUNT_LOCKED");
      const tokenLocked = await apiReq("GET", "/me", { token: revocableToken });
      assert.equal(tokenLocked.status, 401);
      assert.equal(tokenLocked.body.error.code, "INVALID_TOKEN");
      await apiReq("PATCH", `/users/${meRevocable.id}`, {
        token: superAdminToken,
        body: { status: "active" },
      });
      return `${loginLocked.status} ${loginLocked.body.error.code}; active token -> ${tokenLocked.status} ${tokenLocked.body.error.code}`;
    });

    await runTest("EXTRA-LAST-SA", "BR-04 protect last super-admin", async () => {
      const truongId = firstList.data[0].id;
      const truongToken = await login("truong.nh235447@sis.hust.edu.vn", "Admin@2026");
      // Remove super-admin from gv.admin so truong is the sole super-admin
      const rmGvAdmin = await apiReq(
        "DELETE",
        `/users/${meAdmin.id}/roles/${byCode["super-admin"].id}`,
        { token: truongToken }
      );
      assert.equal(rmGvAdmin.status, 204);

      // user-manager tries to lock the sole active super-admin -> 409 LAST_SUPER_ADMIN
      const lockLast = await apiReq("PATCH", `/users/${truongId}`, {
        token: userManagerToken,
        body: { status: "locked" },
      });
      assert.equal(lockLast.status, 409);
      assert.equal(lockLast.body.error.code, "LAST_SUPER_ADMIN");

      // Restore super-admin to gv.admin
      await apiReq("PUT", `/users/${meAdmin.id}/roles/${byCode["super-admin"].id}`, {
        token: truongToken,
      });
      return `${lockLast.status} ${lockLast.body.error.code}`;
    });

    await runTest("EXTRA-QUERY-REGEX", "GET /users?q=((( escapes regex + q=a rejected + 404 endpoint JSON", async () => {
      const rRegex = await apiReq("GET", "/users?q=(((", { token: auditorToken });
      assert.equal(rRegex.status, 200);
      const rShortQ = await apiReq("GET", "/users?q=a", { token: auditorToken });
      assert.equal(rShortQ.status, 400);
      assert.equal(rShortQ.body.error.code, "INVALID_QUERY_PARAMETER");
      const r404 = await apiReq("GET", "/not-exist-route", { token: auditorToken });
      assert.equal(r404.status, 404);
      assert.equal(r404.body.error.code, "ENDPOINT_NOT_FOUND");
      return "200 regex escaped; 400 short q; 404 JSON";
    });

    await runTest("EXTRA-ROLE-DIFF", "PUT /roles/:id/permissions checks diff anti-escalation + CRUD role", async () => {
      const cr = await apiReq("POST", "/roles", {
        token: superAdminToken,
        body: {
          code: "qa-temp",
          name: "Kiểm thử viên",
          permissions: ["users:read", "users:delete"],
        },
      });
      assert.equal(cr.status, 201);
      const roleId = cr.body.id;

      // Create role-editor role (roles:update, users:read only) and a temp user to verify removing users:delete is blocked
      const roleEditor = await apiReq("POST", "/roles", {
        token: superAdminToken,
        body: {
          code: "role-editor-tmp",
          name: "Sửa vai trò",
          permissions: ["roles:update", "users:read"],
        },
      });
      assert.equal(roleEditor.status, 201);
      const editorUser = await apiReq("POST", "/users", {
        token: superAdminToken,
        body: {
          email: "editor.tmp@sis.hust.edu.vn",
          fullName: "Editor Tạm",
          password: "Test@2026",
          roleIds: [roleEditor.body.id],
        },
      });
      assert.equal(editorUser.status, 201);
      const editorToken = await login("editor.tmp@sis.hust.edu.vn", "Test@2026");

      const tryRemoveMissing = await apiReq("PUT", `/roles/${roleId}/permissions`, {
        token: editorToken,
        body: { permissions: ["users:read"] },
      });
      assert.equal(tryRemoveMissing.status, 403);
      assert.equal(tryRemoveMissing.body.error.code, "PRIVILEGE_ESCALATION");

      const rPatch = await apiReq("PATCH", `/roles/${roleId}`, {
        token: superAdminToken,
        body: { name: "Kiểm thử viên 2", permissions: ["users:read"] },
      });
      assert.equal(rPatch.status, 400);
      assert.ok(rPatch.body.error.details.some((d) => d.issue === "FIELD_NOT_ALLOWED"));

      const rPatchOk = await apiReq("PATCH", `/roles/${roleId}`, {
        token: superAdminToken,
        body: { name: "Kiểm thử viên 2" },
      });
      assert.equal(rPatchOk.status, 200);
      assert.equal(rPatchOk.body.name, "Kiểm thử viên 2");

      const rPerm = await apiReq("GET", "/permissions?resource=users", {
        token: auditorToken,
      });
      assert.equal(rPerm.status, 200);
      assert.ok(rPerm.body.data.every((p) => p.resource === "users"));

      await apiReq("DELETE", `/users/${editorUser.body.id}`, { token: superAdminToken });
      await apiReq("DELETE", `/roles/${roleEditor.body.id}`, { token: superAdminToken });
      const rDel = await apiReq("DELETE", `/roles/${roleId}`, {
        token: superAdminToken,
      });
      assert.equal(rDel.status, 204);
      return "201, 403 diff anti-escalation, 400 FIELD_NOT_ALLOWED, 200 PATCH, 204 DELETE";
    });

    console.log(`\nALL ${results.length} TESTS PASSED.`);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  }
}

(async () => {
  try {
    await main();
  } catch (err) {
    console.error("Test suite aborted:", err);
    process.exit(1);
  }
})();
