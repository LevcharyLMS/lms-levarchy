import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '@/app/api/instructor/onboarding/route';
import { PATCH } from '@/app/api/instructors/profile/route';
import { SupabaseDbService } from '@/lib/supabase-db';

describe('Instructor Onboarding & Role-Specific Verification', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const basePayload = {
    userId: 'usr-inst-test-1',
    headline: 'Math Educator',
    bio: 'Passionate educator helping students succeed.',
    qualifications: 'B.Sc. Mathematics',
    subjects: ['Mathematics'],
    preferredFormat: 'VIRTUAL',
    hourlyRate: 50,
    hoursPerWeek: 12,
    phone: '+1-555-0199',
    residentialAddress: {
      addressLine1: '123 Main St',
      city: 'Austin',
      state: 'Texas',
      country: 'United States',
      postalCode: '78701',
    },
    idDocument: { fileName: 'id_card.pdf' },
    proofOfAddressDocument: { fileName: 'utility_bill.pdf' },
    backgroundCheckAuthorization: {
      legalFullName: 'Jane Doe',
      electronicSignature: '/s/ Jane Doe',
      addressFitCertified: true,
    },
  };

  it('accepts TUTOR onboarding with ID + Proof of Address and K-12 levels', async () => {
    const updateSpy = vi
      .spyOn(SupabaseDbService, 'updateUserProfile')
      .mockResolvedValue({ id: 'usr-inst-test-1', state: 'Texas', country: 'United States' } as any);

    const req = new Request('http://localhost:3000/api/instructor/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        instructorType: 'TUTOR',
        gradeLevels: ['High School'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.instructorType).toBe('TUTOR');
    expect(data.verificationStatus).toBe('PENDING');
    expect(updateSpy).toHaveBeenCalledWith(
      'usr-inst-test-1',
      expect.objectContaining({
        state: 'Texas',
        country: 'United States',
        verification_status: 'PENDING',
      })
    );
  });

  it('rejects TUTOR selecting College / University or Adult Professionals (400)', async () => {
    const req = new Request('http://localhost:3000/api/instructor/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        instructorType: 'TUTOR',
        gradeLevels: ['College / University'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('restricted to K-12');
  });

  it('rejects FACULTY without institutional proof (400) and accepts when provided (200)', async () => {
    vi.spyOn(SupabaseDbService, 'updateUserProfile').mockResolvedValue({} as any);

    const badReq = new Request('http://localhost:3000/api/instructor/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        instructorType: 'FACULTY',
        gradeLevels: ['College / University'],
      }),
    });
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);

    const goodReq = new Request('http://localhost:3000/api/instructor/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        instructorType: 'FACULTY',
        gradeLevels: ['College / University', 'Adult Professionals'],
        institutionName: 'MIT',
        institutionalProofDocument: { fileName: 'mit_faculty_letter.pdf' },
      }),
    });
    const goodRes = await POST(goodReq);
    expect(goodRes.status).toBe(200);
    const goodData = await goodRes.json();
    expect(goodData.instructorType).toBe('FACULTY');
  });

  it('allows updating flexible city, state, and country via PATCH /api/instructors/profile', async () => {
    const updateSpy = vi
      .spyOn(SupabaseDbService, 'updateUserProfile')
      .mockResolvedValue({ id: 'usr-inst-test-1', state: 'California', country: 'United States' } as any);
    vi.spyOn(SupabaseDbService, 'getInstructorById').mockResolvedValue({
      user_id: 'usr-inst-test-1',
    } as any);

    const req = new Request('http://localhost:3000/api/instructors/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'usr-inst-test-1',
        city: 'San Francisco',
        state: 'California',
        country: 'United States',
      }),
    });

    const res = await PATCH(req);
    expect(res.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith(
      'usr-inst-test-1',
      expect.objectContaining({
        city: 'San Francisco',
        state: 'California',
        country: 'United States',
      })
    );
  });
});
