import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/auth-crypto";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { db } from "../src/lib/data-store";

describe("Authentication Security & Password Verification", () => {
  it("hashes password with salt and securely verifies matching and non-matching passwords", () => {
    const rawPassword = "TestPassword@2026!";
    const hashed = hashPassword(rawPassword);

    expect(hashed).toBeDefined();
    expect(hashed).toContain(":");
    expect(hashed.split(":").length).toBe(2);

    // Matching password verifies true
    expect(verifyPassword(rawPassword, hashed)).toBe(true);

    // Non-matching password verifies false
    expect(verifyPassword("WrongPassword123", hashed)).toBe(false);
    expect(verifyPassword("", hashed)).toBe(false);
    expect(verifyPassword(rawPassword, null as any)).toBe(false);
  });

  it("authenticates student with correct password and rejects invalid password", async () => {
    const email = "verified-student@levchary.test";
    const password = "ValidPassword123";
    const passwordHash = hashPassword(password);

    db.createUser({
      email,
      role: "STUDENT",
      first_name: "John",
      last_name: "Doe",
      password_hash: passwordHash,
      email_verified: true,
      account_status: "ACTIVE",
    });

    // 1. Valid password attempt
    const successReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const successRes = await loginHandler(successReq);
    expect(successRes.status).toBe(200);
    const successBody = await successRes.json();
    expect(successBody.success).toBe(true);
    expect(successBody.user.email).toBe(email);

    // 2. Invalid password attempt
    const failReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "IncorrectPassword" }),
    });
    const failRes = await loginHandler(failReq);
    expect(failRes.status).toBe(401);
    const failBody = await failRes.json();
    expect(failBody.error).toBe("Invalid email or password.");
  });

  it("authenticates administrator with hashed password and rejects plaintext breach attempts", async () => {
    const adminEmail = "admin-security-test@levchary.test";
    const adminPassword = "SecureAdminPassword!2026";
    const adminPasswordHash = hashPassword(adminPassword);

    db.createUser({
      email: adminEmail,
      role: "ADMIN",
      first_name: "SecAdmin",
      last_name: "Tester",
      password_hash: adminPasswordHash,
      email_verified: true,
      account_status: "ACTIVE",
    });

    // 1. Valid password
    const adminReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    const adminRes = await loginHandler(adminReq);
    expect(adminRes.status).toBe(200);

    // 2. Previously hardcoded password must now be rejected
    const breachReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: "password123" }),
    });
    const breachRes = await loginHandler(breachReq);
    expect(breachRes.status).toBe(401);
  });
});
