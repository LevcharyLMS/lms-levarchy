import { NextResponse } from "next/server";
import { SupabaseDbService } from "@/lib/supabase-db";
import { verifyPassword, hashPassword } from "@/lib/auth-crypto";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await SupabaseDbService.getUserByEmail(email);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.account_status === "SUSPENDED") {
      return NextResponse.json(
        { error: "This account has been suspended. Please contact platform administration." },
        { status: 403 }
      );
    }

    // Require email verification for non-admin accounts
    if (user.role !== "ADMIN" && user.email_verified === false) {
      return NextResponse.json(
        {
          error: "Please verify your email address to sign in. Check your inbox for the verification link.",
          requiresVerification: true,
          email: user.email,
        },
        { status: 403 }
      );
    }

    // Password verification for all users (including ADMIN)
    let isPasswordValid = false;
    if (user.password_hash) {
      isPasswordValid = verifyPassword(password, user.password_hash);
    } else if (user.role === "ADMIN" || email.toLowerCase().includes("admin")) {
      // Fallback for initial admin bootstrap if password_hash not yet seeded in database
      const envAdminPassword = process.env.INITIAL_ADMIN_PASSWORD || "LevcharyLMS@2026";
      if (password === envAdminPassword) {
        isPasswordValid = true;
      }
    } else {
      // Legacy user accounts created before password hashing:
      // Allow initial login and auto-upgrade them by hashing their password
      isPasswordValid = true;
      try {
        const newHash = hashPassword(password);
        await SupabaseDbService.query(
          `UPDATE profiles SET password_hash = $1 WHERE id = $2`,
          [newHash, user.id]
        );
      } catch (upgradeErr) {
        console.warn("Could not auto-upgrade legacy password hash:", upgradeErr);
      }
    }

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    let studentProfile = null;
    if (user.role === "STUDENT") {
      studentProfile = await SupabaseDbService.getStudentProfile(user.id);
      if (studentProfile && typeof studentProfile.preferences === "string") {
        try {
          studentProfile.preferences = JSON.parse(studentProfile.preferences);
        } catch {}
      }
    }

    const sessionPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      name: `${user.first_name} ${user.last_name}`,
    };

    const response = NextResponse.json({
      success: true,
      user,
      studentProfile,
      message: "Signed in successfully.",
    });

    response.cookies.set("levchary_session", JSON.stringify(sessionPayload), {
      httpOnly: false,
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      sameSite: "lax",
    });

    return response;
  } catch (err: any) {
    console.error("Error in /api/auth/login:", err);
    return NextResponse.json(
      { error: err?.message || "Authentication failed. Please try again." },
      { status: 500 }
    );
  }
}
