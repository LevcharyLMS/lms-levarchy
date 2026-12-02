import { NextRequest, NextResponse } from "next/server";
import { BookingService } from "@/services/booking";
import { AuditService } from "@/services/audit";
import { StripeService } from "@/services/stripe";
import { SupabaseDbService } from "@/lib/supabase-db";

// In-memory set for idempotency tracking (supplemented by DB status checks)
const processedWebhookEvents = new Set<string>();

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("stripe-signature");
    const rawBody = await req.text();

    if (!signature) {
      return NextResponse.json(
        { error: "Missing stripe-signature header" },
        { status: 400 }
      );
    }

    let event: any;
    const hasWebhookSecret =
      Boolean(process.env.STRIPE_WEBHOOK_SECRET) &&
      !process.env.STRIPE_WEBHOOK_SECRET?.includes("sample");

    if (hasWebhookSecret) {
      try {
        event = StripeService.constructWebhookEvent(rawBody, signature);
      } catch (sigErr: any) {
        console.error("Stripe webhook signature verification failed:", sigErr.message);
        return NextResponse.json(
          { error: `Webhook signature verification failed: ${sigErr.message}` },
          { status: 400 }
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "STRIPE_WEBHOOK_SECRET is not configured in production" },
        { status: 500 }
      );
    } else {
      // Non-production fallback when STRIPE_WEBHOOK_SECRET is not set: require valid JSON
      event = JSON.parse(rawBody);
    }

    // RULE 24: Idempotent event processing (in-memory + durable DB check). Never process the same event twice.
    if (event.id && processedWebhookEvents.has(event.id)) {
      return NextResponse.json({ received: true, message: "Event already processed." });
    }
    if (event.id) {
      try {
        const existingPayment = await SupabaseDbService.query(
          `SELECT id FROM payments WHERE idempotency_key = $1 AND status = 'SUCCEEDED' LIMIT 1`,
          [event.id]
        );
        if (existingPayment && existingPayment.length > 0) {
          processedWebhookEvents.add(event.id);
          return NextResponse.json({ received: true, message: "Event already processed." });
        }
      } catch {}
      processedWebhookEvents.add(event.id);
    }

    // Process event types
    switch (event.type) {
      case "checkout.session.completed":
      case "payment_intent.succeeded": {
        const session = event.data.object;
        const bookingId = session.metadata?.bookingId;

        if (bookingId) {
          // 1. Persist CONFIRMED status to PostgreSQL bookings table
          const dbUpdated = await SupabaseDbService.updateBookingStatus({
            bookingId,
            status: "CONFIRMED",
            actorId: "SYSTEM_STRIPE_WEBHOOK",
            notes: "Payment verified by Stripe webhook",
          });

          // 2. Persist SUCCEEDED status & idempotency_key to PostgreSQL payments table
          try {
            await SupabaseDbService.query(
              `UPDATE payments
               SET status = 'SUCCEEDED',
                   stripe_checkout_session_id = COALESCE(stripe_checkout_session_id, $1),
                   stripe_payment_intent_id = COALESCE(stripe_payment_intent_id, $2),
                   idempotency_key = COALESCE(idempotency_key, $3),
                   updated_at = NOW()
               WHERE booking_id = $4`,
              [session.id || null, session.payment_intent || null, event.id || null, bookingId]
            );
          } catch (payErr) {
            console.warn("Payment persistence update notice:", payErr);
          }

          // Fallback to in-memory BookingService if DB row wasn't present (local mock mode)
          if (!dbUpdated) {
            await BookingService.updateBookingStatus(
              bookingId,
              "CONFIRMED",
              "SYSTEM_STRIPE_WEBHOOK",
              "Payment verified by Stripe webhook"
            ).catch(() => {});
          }
        }

        AuditService.log({
          actor_role: "SYSTEM",
          action: "STRIPE_PAYMENT_CONFIRMED",
          entity_type: "PAYMENT",
          entity_id: session.id,
          metadata: { booking_id: bookingId },
        });
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object;
        AuditService.log({
          actor_role: "SYSTEM",
          action: "STRIPE_REFUND_EXECUTED",
          entity_type: "REFUND",
          entity_id: charge.id,
        });
        break;
      }

      default:
        console.log(`Unhandled webhook event type: ${event.type}`);
    }

    return NextResponse.json({ received: true, status: "success" });
  } catch (err: any) {
    console.error("Stripe Webhook Processing Error:", err);
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
