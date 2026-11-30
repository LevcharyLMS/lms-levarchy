import { NextRequest, NextResponse } from "next/server";
import { SupabaseDbService } from "@/lib/supabase-db";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { db as memoryDb } from "@/lib/data-store";

export async function GET(req: NextRequest) {
  try {
    // 1. Try Supabase REST client
    const { data: instructors, error } = await supabaseAdmin
      .from("instructor_profiles")
      .select(`
        user_id,
        is_approved,
        instructor_type,
        hourly_rate,
        preferred_format,
        rating_avg,
        reviews_count,
        user:profiles (
          id,
          first_name,
          last_name,
          email,
          avatar_url,
          city,
          state,
          account_status,
          verification_status
        )
      `)
      .order("created_at", { ascending: false });

    if (!error && instructors) {
      return NextResponse.json({ instructors });
    }

    if (error) {
      console.warn("Supabase REST query failed in /api/admin/instructors, falling back to direct SQL/store:", error.message);
    }
  } catch (err: any) {
    console.warn("Supabase client error in /api/admin/instructors, attempting fallback:", err?.message);
  }

  // 2. Direct PostgreSQL query fallback
  try {
    const rows = await SupabaseDbService.query(`
      SELECT 
        ip.user_id, ip.is_approved, ip.instructor_type, ip.hourly_rate, ip.preferred_format,
        ip.rating_avg, ip.reviews_count,
        json_build_object(
          'id', p.id,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'email', p.email,
          'avatar_url', p.avatar_url,
          'city', p.city,
          'state', p.state,
          'account_status', p.account_status,
          'verification_status', p.verification_status
        ) as user
      FROM instructor_profiles ip
      JOIN profiles p ON p.id = ip.user_id
      ORDER BY ip.created_at DESC
    `);
    if (rows && rows.length > 0) {
      return NextResponse.json({ instructors: rows });
    }
  } catch (sqlErr) {
    console.warn("Direct SQL failed in /api/admin/instructors, using memory store:", sqlErr);
  }

  // 3. In-memory store fallback (never crash with 500)
  const fallbackInstructors = memoryDb.getInstructors();
  return NextResponse.json({ instructors: fallbackInstructors });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, approve } = body;

    if (!userId || typeof approve !== "boolean") {
      return NextResponse.json({ error: "userId and approve boolean are required" }, { status: 400 });
    }

    // 1. Update instructor_profiles table
    const { error: ipErr } = await supabaseAdmin
      .from("instructor_profiles")
      .update({ is_approved: approve, updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    if (ipErr) throw ipErr;

    // 2. Update profiles verification_status
    const { error: pErr } = await supabaseAdmin
      .from("profiles")
      .update({
        verification_status: approve ? "APPROVED" : "PENDING_REVIEW",
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);

    if (pErr) throw pErr;

    return NextResponse.json({ success: true, is_approved: approve });
  } catch (err: any) {
    console.error("POST /api/admin/instructors error:", err);
    return NextResponse.json({ error: "Failed to update instructor status" }, { status: 500 });
  }
}
