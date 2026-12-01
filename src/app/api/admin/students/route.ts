import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SupabaseDbService } from "@/lib/supabase-db";
import { db as memoryDb } from "@/lib/data-store";

export async function GET(req: NextRequest) {
  try {
    // 1. Try Supabase REST client
    const { data: students, error } = await supabaseAdmin
      .from("profiles")
      .select(`
        id,
        first_name,
        last_name,
        email,
        phone,
        city,
        state,
        country,
        avatar_url,
        account_status,
        verification_status,
        created_at,
        student_profiles (
          grade_level,
          learning_goals,
          preferences
        )
      `)
      .eq("role", "STUDENT")
      .order("created_at", { ascending: false });

    if (!error && students) {
      return NextResponse.json({ students });
    }

    if (error) {
      console.warn("Supabase REST query failed in /api/admin/students, falling back to direct SQL/store:", error.message);
    }
  } catch (err: any) {
    console.warn("Supabase client error in /api/admin/students, attempting fallback:", err?.message);
  }

  // 2. Direct PostgreSQL query fallback
  try {
    const rows = await SupabaseDbService.query(`
      SELECT 
        p.id, p.first_name, p.last_name, p.email, p.phone, p.city, p.state, p.country,
        p.avatar_url, p.account_status, p.verification_status, p.created_at,
        json_build_object(
          'grade_level', sp.grade_level,
          'learning_goals', sp.learning_goals,
          'preferences', sp.preferences
        ) as student_profiles
      FROM profiles p
      LEFT JOIN student_profiles sp ON sp.user_id = p.id
      WHERE p.role = 'STUDENT'
      ORDER BY p.created_at DESC
    `);
    if (rows && rows.length > 0) {
      return NextResponse.json({ students: rows });
    }
  } catch (sqlErr) {
    console.warn("Direct SQL failed in /api/admin/students, using memory store:", sqlErr);
  }

  // 3. Resilient in-memory store fallback (never crash with 500)
  const fallbackStudents = memoryDb.state.profiles
    .filter((p) => p.role === "STUDENT")
    .map((p) => ({
      ...p,
      student_profiles: memoryDb.state.student_profiles.find((sp) => sp.user_id === p.id) || null,
    }));

  return NextResponse.json({ students: fallbackStudents });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, verificationStatus, accountStatus } = body;

    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const updates: any = { updated_at: new Date().toISOString() };
    if (verificationStatus) updates.verification_status = verificationStatus;
    if (accountStatus) updates.account_status = accountStatus;

    const { error: pErr } = await supabaseAdmin
      .from("profiles")
      .update(updates)
      .eq("id", userId);

    if (pErr) throw pErr;

    // Also update any pending verification documents if approving/rejecting
    if (verificationStatus) {
      await supabaseAdmin
        .from("verification_documents")
        .update({ status: verificationStatus === "APPROVED" ? "APPROVED" : "REJECTED" })
        .eq("user_id", userId)
        .eq("status", "PENDING_REVIEW");
    }

    return NextResponse.json({ success: true, updates });
  } catch (err: any) {
    console.error("POST /api/admin/students error:", err);
    return NextResponse.json({ error: "Failed to update student" }, { status: 500 });
  }
}
