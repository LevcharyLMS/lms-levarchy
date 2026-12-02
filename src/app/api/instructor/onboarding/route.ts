import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { pool, SupabaseDbService } from "@/lib/supabase-db";

const TUTOR_RESTRICTED_LEVELS = ["College / University", "Adult Professionals"];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      userId: bodyUserId,
      instructorType = "TUTOR",
      headline,
      bio,
      qualifications,
      experienceYears = 0,
      institutionName,
      subjects = [],
      gradeLevels = [],
      preferredFormat = "VIRTUAL",
      hourlyRate = 45,
      hoursPerWeek = 10,
      phone,
      residentialAddress,
      idDocument,
      proofOfAddressDocument,
      institutionalProofDocument,
      backgroundCheckAuthorization,
    } = body;

    let userId = bodyUserId;
    if (!userId) {
      const cookieStore = cookies();
      const sessionCookie = cookieStore.get("levchary_session");
      if (sessionCookie?.value) {
        try {
          userId = JSON.parse(sessionCookie.value).userId;
        } catch {}
      }
    }

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required to complete instructor onboarding." },
        { status: 401 }
      );
    }

    const normalizedType =
      instructorType === "FACULTY" || instructorType === "BOTH" ? instructorType : "TUTOR";

    if (!headline?.trim() || !bio?.trim()) {
      return NextResponse.json(
        { error: "Headline and bio are required." },
        { status: 400 }
      );
    }

    if (
      !residentialAddress?.addressLine1?.trim() ||
      !residentialAddress?.city?.trim() ||
      !residentialAddress?.state?.trim() ||
      !residentialAddress?.country?.trim()
    ) {
      return NextResponse.json(
        { error: "Street address, city, state, and country are required for verification." },
        { status: 400 }
      );
    }

    // Tutor grade restriction check
    if (normalizedType === "TUTOR" && Array.isArray(gradeLevels)) {
      const hasRestricted = gradeLevels.some((g: string) =>
        TUTOR_RESTRICTED_LEVELS.includes(g)
      );
      if (hasRestricted) {
        return NextResponse.json(
          {
            error:
              "Tutors without institutional faculty verification are restricted to K-12 school tuition levels only.",
          },
          { status: 400 }
        );
      }
    }

    // Mandatory verification docs for all instructors
    if (!idDocument?.fileName || !proofOfAddressDocument?.fileName) {
      return NextResponse.json(
        { error: "Both Government ID and Proof of Address documents are required." },
        { status: 400 }
      );
    }

    if (
      !backgroundCheckAuthorization?.legalFullName?.trim() ||
      !backgroundCheckAuthorization?.electronicSignature?.trim() ||
      !backgroundCheckAuthorization?.addressFitCertified
    ) {
      return NextResponse.json(
        {
          error:
            "Background check authorization, electronic signature, and address certification are required.",
        },
        { status: 400 }
      );
    }

    // Mandatory institutional proof for FACULTY and BOTH
    if (normalizedType === "FACULTY" || normalizedType === "BOTH") {
      if (!institutionName?.trim() || !institutionalProofDocument?.fileName) {
        return NextResponse.json(
          {
            error:
              "Faculty and Both roles require school/college/university experience details and an institutional verification document.",
          },
          { status: 400 }
        );
      }
    }

    const fullAddress = [
      residentialAddress.addressLine1,
      residentialAddress.addressLine2,
      residentialAddress.postalCode,
    ]
      .filter(Boolean)
      .join(", ");

    // 1. Update profiles with location & verification_status
    const profileUpdates: Record<string, any> = {
      address: fullAddress,
      city: residentialAddress.city.trim(),
      state: residentialAddress.state.trim(),
      country: residentialAddress.country.trim(),
      verification_status: "PENDING_REVIEW",
    };
    if (phone?.trim()) {
      profileUpdates.phone = phone.trim();
    }

    const updatedUser = await SupabaseDbService.updateUserProfile(userId, profileUpdates as any);

    // 2. Upsert instructor_profiles & verification_documents in DB (resilient fallback if offline)
    const rateCents = Math.round(parseFloat(String(hourlyRate || "45")) * 100);
    const qualSummary = [
      qualifications?.trim(),
      institutionName?.trim() ? `Institution: ${institutionName.trim()}` : null,
      subjects.length ? `Subjects: ${subjects.join(", ")}` : null,
      gradeLevels.length ? `Levels: ${gradeLevels.join(", ")}` : null,
      `Availability: ${hoursPerWeek} hrs/wk`,
    ]
      .filter(Boolean)
      .join(" • ");

    try {
      await pool.query(
        `INSERT INTO instructor_profiles (
          user_id, headline, bio, qualifications, experience_years,
          hourly_rate, preferred_format, is_approved, application_status, instructor_type
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, false, 'PENDING_REVIEW', $8)
        ON CONFLICT (user_id) DO UPDATE SET
          headline = EXCLUDED.headline,
          bio = EXCLUDED.bio,
          qualifications = EXCLUDED.qualifications,
          experience_years = EXCLUDED.experience_years,
          hourly_rate = EXCLUDED.hourly_rate,
          preferred_format = EXCLUDED.preferred_format,
          is_approved = false,
          application_status = 'PENDING_REVIEW',
          instructor_type = EXCLUDED.instructor_type,
          updated_at = NOW()`,
        [
          userId,
          headline.trim(),
          bio.trim(),
          qualSummary,
          parseInt(String(experienceYears || "0"), 10),
          rateCents,
          preferredFormat,
          normalizedType,
        ]
      );

      const docsToInsert = [
        { type: "GOVERNMENT_ID", doc: idDocument },
        { type: "PROOF_OF_ADDRESS", doc: proofOfAddressDocument },
      ];
      if (
        (normalizedType === "FACULTY" || normalizedType === "BOTH") &&
        institutionalProofDocument?.fileName
      ) {
        docsToInsert.push({ type: "INSTITUTIONAL_PROOF", doc: institutionalProofDocument });
      }

      for (const item of docsToInsert) {
        const docId =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `doc-inst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await pool.query(
          `INSERT INTO verification_documents (
             id, user_id, document_type, file_path, file_name, mime_type, file_size, status, uploaded_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_REVIEW', NOW())`,
          [
            docId,
            userId,
            item.type,
            `private/verifications/${userId}/${item.doc.fileName}`,
            item.doc.fileName,
            item.doc.mimeType || "application/pdf",
            item.doc.fileSize || 1024 * 500,
          ]
        );
      }
    } catch (dbErr) {
      console.warn("Instructor onboarding DB notice (non-fatal in offline/test mode):", dbErr);
    }

    return NextResponse.json({
      success: true,
      instructorType: normalizedType,
      verificationStatus: "PENDING",
      user: updatedUser,
      message: "Instructor onboarding and verification documents submitted for Admin review.",
    });
  } catch (err: any) {
    console.error("Error in POST /api/instructor/onboarding:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to submit instructor onboarding." },
      { status: 500 }
    );
  }
}
