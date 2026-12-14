import { withSupabase } from "npm:@supabase/server@1";

const handler = withSupabase({ auth: "secret" }, async (_request, ctx) => {
  const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeSecretKey) {
    console.error("STRIPE_SECRET_KEY is not configured.");
    return new Response("Identity verification is not configured.", {
      status: 503,
    });
  }

  const staleBefore = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();
  const { data: staleSessions, error: queryError } = await ctx.supabaseAdmin
    .from("identity_verifications")
    .select("user_id, stripe_session_id")
    .eq("identity_status", "pending")
    .lt("session_created_at", staleBefore)
    .not("stripe_session_id", "is", null)
    .order("session_created_at", { ascending: true })
    .limit(500);

  if (queryError) {
    console.error("Could not load stale identity sessions.");
    return new Response("Could not load identity sessions.", { status: 500 });
  }

  let redactedCount = 0;
  let failureCount = 0;

  for (const staleSession of staleSessions ?? []) {
    const stripeSessionId = staleSession.stripe_session_id;
    if (!stripeSessionId) {
      continue;
    }

    const sessionResponse = await fetch(
      `https://api.stripe.com/v1/identity/verification_sessions/${
        encodeURIComponent(stripeSessionId)
      }`,
      { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
    );

    if (!sessionResponse.ok) {
      console.error(
        "Could not retrieve a stale Stripe identity session.",
        sessionResponse.status,
      );
      failureCount += 1;
      continue;
    }

    const session = await sessionResponse.json();
    if (
      session.redaction?.status !== "processing" &&
      session.redaction?.status !== "redacted"
    ) {
      const redactionResponse = await fetch(
        `https://api.stripe.com/v1/identity/verification_sessions/${
          encodeURIComponent(stripeSessionId)
        }/redact`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${stripeSecretKey}`,
            "Idempotency-Key": `redact-${stripeSessionId}`,
          },
        },
      );

      if (!redactionResponse.ok) {
        console.error(
          "Could not redact a stale Stripe identity session.",
          redactionResponse.status,
        );
        failureCount += 1;
        continue;
      }
    }

    const { error: updateError } = await ctx.supabaseAdmin
      .from("identity_verifications")
      .update({
        identity_status: "needs_retry",
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", staleSession.user_id)
      .eq("identity_status", "pending");

    if (updateError) {
      console.error("Could not expire a stale identity session.");
      failureCount += 1;
      continue;
    }

    redactedCount += 1;
  }

  if (failureCount > 0) {
    return Response.json(
      { error: "Some identity sessions could not be cleaned up." },
      { status: 502 },
    );
  }

  return Response.json({ redactedCount });
});

Deno.serve((request) => handler(request));
