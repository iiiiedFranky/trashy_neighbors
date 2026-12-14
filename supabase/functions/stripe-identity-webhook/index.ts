import { withSupabase } from "npm:@supabase/server@1";
import Stripe from "npm:stripe@23.3.0";

const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
const webhookSecret = Deno.env.get("STRIPE_IDENTITY_WEBHOOK_SECRET");
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null;
const cryptoProvider = Stripe.createSubtleCryptoProvider();

const handler = withSupabase({ auth: "none" }, async (request, ctx) => {
  if (!stripe || !webhookSecret) {
    console.error("Stripe webhook secrets are not configured.");
    return new Response("Webhook is not configured.", { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return new Response("Missing Stripe signature.", { status: 400 });
  }

  const body = await request.text();
  let event: Stripe.Event;

  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      webhookSecret,
      undefined,
      cryptoProvider,
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed.", error);
    return new Response("Invalid Stripe signature.", { status: 400 });
  }

  let identityStatus: "verified" | "needs_retry";
  if (event.type === "identity.verification_session.verified") {
    identityStatus = "verified";
  } else if (event.type === "identity.verification_session.requires_input") {
    identityStatus = "needs_retry";
  } else {
    return Response.json({ received: true });
  }

  const sessionId =
    (event.data.object as Stripe.Identity.VerificationSession).id;
  const { data: updatedRows, error: updateError } = await ctx.supabaseAdmin
    .from("identity_verifications")
    .update({
      identity_status: identityStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_session_id", sessionId)
    .select("user_id");

  if (updateError) {
    console.error("Could not update identity verification status.");
    return new Response("Could not update verification status.", {
      status: 500,
    });
  }

  if (!updatedRows?.length) {
    console.error(
      "Received a Stripe identity event with no matching app session.",
      event.id,
    );
    return Response.json({ received: true });
  }

  const sessionResponse = await fetch(
    `https://api.stripe.com/v1/identity/verification_sessions/${
      encodeURIComponent(sessionId)
    }`,
    { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
  );

  if (!sessionResponse.ok) {
    console.error(
      "Could not check Stripe identity data redaction status.",
      sessionResponse.status,
    );
    return new Response("Could not confirm identity data cleanup.", {
      status: 502,
    });
  }

  const session = await sessionResponse.json();
  if (
    session.redaction?.status !== "processing" &&
    session.redaction?.status !== "redacted"
  ) {
    const redactionResponse = await fetch(
      `https://api.stripe.com/v1/identity/verification_sessions/${
        encodeURIComponent(sessionId)
      }/redact`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          "Idempotency-Key": `redact-${sessionId}`,
        },
      },
    );

    if (!redactionResponse.ok) {
      console.error(
        "Stripe could not start identity data redaction.",
        redactionResponse.status,
      );
      return new Response("Could not start identity data cleanup.", {
        status: 502,
      });
    }
  }

  return Response.json({ received: true });
});

Deno.serve((request) => handler(request));
