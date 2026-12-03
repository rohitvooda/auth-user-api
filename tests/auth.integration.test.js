import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import prisma from "../src/config/database.js";

describe("authentication and account security", () => {
  const email = `api-test-${crypto.randomUUID()}@example.test`;
  it("serves interactive API documentation", async () => {
    const docs = await request(app).get("/api/docs/");
    expect(docs.status).toBe(200);
    expect(docs.text).toContain("Swagger UI");
  });

  beforeAll(async () => {
    const [{ name }] = await prisma.$queryRaw`SELECT current_database() AS name`;
    if (name !== "auth_user_api_test") throw new Error("Refusing integration tests outside the dedicated test database");
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });

  it("registers, verifies, rotates sessions, enforces roles, and resets passwords", async () => {
    const emailLog = vi.spyOn(console, "info").mockImplementation(() => {});
    expect((await request(app).post("/api/auth/register").send({ name: "x", email: "bad", password: "short" })).status).toBe(400);
    const registration = await request(app).post("/api/auth/register").send({
      name: "API Test User",
      email: email.toUpperCase(),
      password: "A strong test password 123!",
    });
    expect(registration.status).toBe(201);
    expect(registration.body.data.user.passwordHash).toBeUndefined();
    expect(registration.body.data.user.email).toBe(email);
    expect((await request(app).post("/api/auth/register").send({ name: "Duplicate", email, password: "A strong test password 123!" })).status).toBe(409);
    const verificationLink = emailLog.mock.calls.at(-1)?.[0];
    const verificationToken = new URL(verificationLink.split("\n")[1].split(" ").at(-1)).searchParams.get("token");

    expect((await request(app).post("/api/auth/login").send({ email, password: "A strong test password 123!" })).status).toBe(401);
    const verification = await request(app).post("/api/auth/verify-email").send({ token: verificationToken });
    expect(verification.status).toBe(200);

    const login = await request(app).post("/api/auth/login").send({ email, password: "A strong test password 123!" });
    expect(login.status).toBe(200);
    const accessToken = login.body.data.token;
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    expect(login.body.data.refreshToken).toBeUndefined();

    const profile = await request(app).get("/api/users/me").set("Authorization", `Bearer ${accessToken}`);
    expect(profile.status).toBe(200);
    const updatedProfile = await request(app).patch("/api/users/me").set("Authorization", `Bearer ${accessToken}`).send({ name: "API Test Updated" });
    expect(updatedProfile.body.data.user.name).toBe("API Test Updated");
    const privilegeEscalation = await request(app).patch("/api/users/me").set("Authorization", `Bearer ${accessToken}`).send({ name: "Updated Name", role: "ADMIN" });
    expect(privilegeEscalation.status).toBe(400);
    expect((await request(app).get("/api/admin/users").set("Authorization", `Bearer ${accessToken}`)).status).toBe(403);

    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", cookie).send({});
    expect(rotated.status).toBe(200);
    const nextCookie = rotated.headers["set-cookie"][0].split(";")[0];
    expect(rotated.body.data.token).toBeTruthy();
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie).send({})).status).toBe(401);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", nextCookie).send({})).status).toBe(401);

    await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });
    const adminLogin = await request(app).post("/api/auth/login").send({ email, password: "A strong test password 123!" });
    const adminUsers = await request(app).get("/api/admin/users?page=1&limit=2&search=api-test&sort=email&order=asc")
      .set("Authorization", `Bearer ${adminLogin.body.data.token}`);
    expect(adminUsers.status).toBe(200);
    expect(adminUsers.body.data.pagination.total).toBe(1);

    const resetRequest = await request(app).post("/api/auth/forgot-password").send({ email });
    expect(resetRequest.status).toBe(202);
    const resetLink = emailLog.mock.calls.at(-1)?.[0];
    const resetToken = new URL(resetLink.split("\n")[1].split(" ").at(-1)).searchParams.get("token");
    expect((await request(app).post("/api/auth/reset-password").send({ token: resetToken, password: "A different test password 456!" })).status).toBe(200);
    const oldSessionCookie = adminLogin.headers["set-cookie"][0].split(";")[0];
    expect((await request(app).post("/api/auth/refresh").set("Cookie", oldSessionCookie).send({})).status).toBe(401);
    expect((await request(app).post("/api/auth/reset-password").send({ token: resetToken, password: "A different test password 456!" })).status).toBe(400);
    expect((await request(app).post("/api/auth/login").send({ email, password: "A different test password 456!" })).status).toBe(200);
    emailLog.mockRestore();
  });
});
