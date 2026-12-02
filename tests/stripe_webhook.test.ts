import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import Stripe from 'stripe';
import { POST } from '@/app/api/webhooks/stripe/route';
import { SupabaseDbService } from '@/lib/supabase-db';

describe('Stripe Webhook Security & Idempotency', () => {
  const testSecret = 'whsec_test_secret_1234567890';

  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = testSecret;
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy_1234567890';
  });

  it('rejects requests missing the stripe-signature header with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: JSON.stringify({ id: 'evt_no_sig', type: 'checkout.session.completed' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Missing stripe-signature');
  });

  it('rejects requests with an invalid stripe-signature with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      headers: {
        'stripe-signature': 't=12345,v1=invalid_signature_hash',
      },
      body: JSON.stringify({ id: 'evt_bad_sig', type: 'checkout.session.completed' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Webhook signature verification failed');
  });

  it('accepts valid signed webhook, persists to DB, and enforces idempotency on duplicate events', async () => {
    const querySpy = vi.spyOn(SupabaseDbService, 'query').mockResolvedValue([]);
    const updateSpy = vi
      .spyOn(SupabaseDbService, 'updateBookingStatus')
      .mockResolvedValue({ id: 'bk-test-123', status: 'CONFIRMED' } as any);

    const payload = JSON.stringify({
      id: 'evt_valid_unique_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_001',
          metadata: { bookingId: 'bk-test-123' },
        },
      },
    });

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2024-11-20.acacia' as any,
    });
    const header = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: testSecret,
    });

    // First delivery
    const req1 = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': header },
      body: payload,
    });
    const res1 = await POST(req1);
    expect(res1.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Duplicate delivery of same event ID
    const req2 = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': header },
      body: payload,
    });
    const res2 = await POST(req2);
    expect(res2.status).toBe(200);
    const data2 = await res2.json();
    expect(data2.message).toBe('Event already processed.');
    expect(updateSpy).toHaveBeenCalledTimes(1);

    updateSpy.mockRestore();
    querySpy.mockRestore();
  });

  it('enforces durable DB idempotency even when in-memory cache is cold', async () => {
    const querySpy = vi
      .spyOn(SupabaseDbService, 'query')
      .mockResolvedValue([{ id: 'pay-existing-001' }]);
    const updateSpy = vi.spyOn(SupabaseDbService, 'updateBookingStatus');

    const payload = JSON.stringify({
      id: 'evt_cold_start_dup_999',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_999',
          metadata: { bookingId: 'bk-test-999' },
        },
      },
    });

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2024-11-20.acacia' as any,
    });
    const header = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: testSecret,
    });

    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': header },
      body: payload,
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.message).toBe('Event already processed.');
    expect(updateSpy).not.toHaveBeenCalled();

    updateSpy.mockRestore();
    querySpy.mockRestore();
  });
});
