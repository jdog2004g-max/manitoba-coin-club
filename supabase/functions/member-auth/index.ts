import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "moderator",
  "root",
  "support",
  "system",
  "webmaster",
  "president",
  "treasurer",
  "secretary",
  "mcc",
  "manitobacoinclub",
]);

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatFromEmail(raw: string | undefined): string {
  const val = raw?.trim() || "";
  if (!val) return "Manitoba Coin Club <onboarding@resend.dev>";
  if (val.includes("<") && val.includes(">")) return val;
  return `Manitoba Coin Club <${val}>`;
}

function getContactFormUrl(): string {
  const base = (
    Deno.env.get("MCC_SITE_URL")?.trim() ||
    "https://jdog2004g-max.github.io/manitoba-coin-club"
  ).replace(/\/+$/, "");
  return `${base}/about#contact`;
}

async function notifyAdminNewSignup(
  supabaseAdmin: ReturnType<typeof createClient>,
  username: string,
  displayName: string,
  contactEmail: string
) {
  try {
    const { data: settings } = await supabaseAdmin
      .from("email_alert_settings")
      .select("admin_alert_email, notify_admin_on_signup")
      .eq("id", 1)
      .maybeSingle();

    if (!settings?.notify_admin_on_signup || !EMAIL_RE.test(settings.admin_alert_email ?? "")) {
      return;
    }

    const to = settings.admin_alert_email;
    const subject = `[MCC Member Sign-Up Pending] ${displayName} (@${username})`;
    const apiKey = Deno.env.get("RESEND_API_KEY")?.trim() || "";
    const fromEmail = formatFromEmail(Deno.env.get("MCC_FROM_EMAIL"));
    const contactUrl = getContactFormUrl();
    const safeContactUrl = escapeHtml(contactUrl);

    if (!apiKey) {
      await supabaseAdmin.from("email_notifications_log").insert({
        event_type: "new_member_signup",
        recipient_email: to,
        subject,
        status: "queued_no_provider",
        error_message: "RESEND_API_KEY secret is not configured yet in Supabase Edge Function secrets.",
      });
      return;
    }

    const html = `
      <div style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1c2733;font-size:15px;line-height:1.6;max-width:600px;">
        <h2>New Member Account Pending Approval</h2>
        <p><strong>Name:</strong> ${escapeHtml(displayName)}</p>
        <p><strong>Username:</strong> @${escapeHtml(username)}</p>
        <p><strong>Email:</strong> ${escapeHtml(contactEmail || "Not provided")}</p>
        <p>Sign in to the Executive Admin Portal → Members to verify dues and approve this account.</p>
        <div style="margin-top:24px;padding:14px 16px;background:#f9f7f2;border:1px solid #e4dccb;border-left:4px solid #825d1a;border-radius:6px;font-size:13px;line-height:1.55;color:#334150;">
          <p style="margin:0 0 6px 0;font-weight:700;color:#102136;">Please do not reply to this automated email.</p>
          <p style="margin:0;">
            This no-reply address is not monitored. Instead, please email
            <a href="mailto:coins@jacksongordon.ca" style="color:#6b4c14;font-weight:600;">coins@jacksongordon.ca</a>,
            <a href="mailto:president@manitobacoinclub.org" style="color:#6b4c14;font-weight:600;">president@manitobacoinclub.org</a>,
            or reach us via our
            <a href="${safeContactUrl}" style="color:#102136;font-weight:700;">online Contact Form</a>.
          </p>
        </div>
      </div>
    `.trim();

    const text = `New Member Account Pending Approval\nName: ${displayName}\nUsername: @${username}\nEmail: ${contactEmail || "Not provided"}\n\n---\nPlease do not reply to this automated email — this no-reply address is not monitored.\nInstead, please email coins@jacksongordon.ca, president@manitobacoinclub.org, or use our Contact Form:\n${contactUrl}`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: "new_member_signup",
      recipient_email: to,
      subject,
      status: res.ok ? "sent" : "failed",
      provider_message_id: res.ok ? (data?.id ?? null) : null,
      error_message: res.ok ? null : (data?.message || `HTTP ${res.status}`),
    });
  } catch {
    // Non-blocking alert failure
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateSixDigitCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

async function sendResetCodeEmail(
  supabaseAdmin: ReturnType<typeof createClient>,
  to: string,
  displayName: string,
  username: string,
  code: string
) {
  const subject = "Manitoba Coin Club — Password Reset Code";
  const apiKey = Deno.env.get("RESEND_API_KEY")?.trim() || "";
  const fromEmail = formatFromEmail(Deno.env.get("MCC_FROM_EMAIL"));
  const contactUrl = getContactFormUrl();
  const safeContactUrl = escapeHtml(contactUrl);

  if (!apiKey) {
    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: "password_reset_code",
      recipient_email: to,
      subject,
      status: "queued_no_provider",
      error_message: "RESEND_API_KEY secret is not configured yet in Supabase Edge Function secrets.",
    });
    return;
  }

  const html = `
    <div style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1c2733;font-size:15px;line-height:1.6;max-width:600px;">
      <p>Hello ${escapeHtml(displayName)},</p>
      <p>We received a request to reset the password for your Manitoba Coin Club Members Area account (<strong>@${escapeHtml(username)}</strong>).</p>
      <p style="margin:20px 0;">Enter this 6-digit verification code on the Members Area sign-in page:</p>
      <div style="display:inline-block;padding:12px 24px;background:#102136;color:#dfc075;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.25em;border-radius:8px;">
        ${escapeHtml(code)}
      </div>
      <p style="margin-top:20px;font-size:14px;color:#4c5a69;">This code expires in <strong>15 minutes</strong>. If you did not request a password reset, you can safely ignore this email—your password will remain unchanged.</p>
      <div style="margin-top:24px;padding:14px 16px;background:#f9f7f2;border:1px solid #e4dccb;border-left:4px solid #825d1a;border-radius:6px;font-size:13px;line-height:1.55;color:#334150;">
        <p style="margin:0 0 6px 0;font-weight:700;color:#102136;">Please do not reply to this automated email.</p>
        <p style="margin:0;">
          This no-reply address is not monitored. Instead, please email
          <a href="mailto:coins@jacksongordon.ca" style="color:#6b4c14;font-weight:600;">coins@jacksongordon.ca</a>,
          <a href="mailto:president@manitobacoinclub.org" style="color:#6b4c14;font-weight:600;">president@manitobacoinclub.org</a>,
          or reach us via our
          <a href="${safeContactUrl}" style="color:#102136;font-weight:700;">online Contact Form</a>.
        </p>
      </div>
    </div>
  `.trim();

  const text = `Hello ${displayName},\n\nWe received a request to reset the password for your Manitoba Coin Club account (@${username}).\n\nYour 6-digit verification code: ${code}\n\nThis code expires in 15 minutes. If you did not request this, you can safely ignore this email.\n\n---\nPlease do not reply to this automated email — this no-reply address is not monitored.\nInstead, please email coins@jacksongordon.ca, president@manitobacoinclub.org, or use our Contact Form:\n${contactUrl}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [to],
      subject,
      html,
      text,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  await supabaseAdmin.from("email_notifications_log").insert({
    event_type: "password_reset_code",
    recipient_email: to,
    subject,
    status: res.ok ? "sent" : "failed",
    provider_message_id: res.ok ? (data?.id ?? null) : null,
    error_message: res.ok ? null : (data?.message || `HTTP ${res.status}`),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration missing." }, 500);
    }

    const payload = await req.json().catch(() => null);
    const action = typeof payload?.action === "string" ? payload.action : "";

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const supabaseAnon = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // =========================================================================
    // SIGN UP (Creates individual member account with status = 'pending')
    // =========================================================================
    if (action === "signup") {
      const honeypot = typeof payload?.website === "string" ? payload.website.trim() : "";
      const elapsedMs = typeof payload?.elapsedMs === "number" ? payload.elapsedMs : 5000;
      if (honeypot.length > 0 || elapsedMs < 1500) {
        return jsonResponse(
          { error: "Please take a moment before submitting your registration." },
          400
        );
      }

      const username =
        typeof payload?.username === "string" ? normalizeUsername(payload.username) : "";
      const displayName =
        typeof payload?.displayName === "string" ? payload.displayName.trim() : "";
      const contactEmail =
        typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
      const password = typeof payload?.password === "string" ? payload.password : "";

      if (!USERNAME_RE.test(username)) {
        return jsonResponse(
          {
            error:
              "Username must be 3–30 characters, start with a letter or number, and use only lowercase letters, numbers, dots, hyphens, or underscores.",
          },
          400
        );
      }

      if (RESERVED_USERNAMES.has(username)) {
        return jsonResponse(
          { error: "That username is reserved. Please choose another username." },
          400
        );
      }

      if (displayName.length < 2 || displayName.length > 80) {
        return jsonResponse(
          { error: "Please enter your full name or display name (2–80 characters)." },
          400
        );
      }

      if (contactEmail && !EMAIL_RE.test(contactEmail)) {
        return jsonResponse({ error: "Please enter a valid email address (or leave it blank)." }, 400);
      }

      if (password.length < 8 || password.length > 128) {
        return jsonResponse(
          { error: "Password must be between 8 and 128 characters long." },
          400
        );
      }

      const { data: existingUsername } = await supabaseAdmin
        .from("member_profiles")
        .select("user_id")
        .ilike("username", username)
        .maybeSingle();

      if (existingUsername) {
        return jsonResponse(
          { error: "That username is already taken. Please choose a different username." },
          409
        );
      }

      const uniqueSuffix = crypto.randomUUID().slice(0, 8);
      const internalAuthEmail = `u.${username}.${uniqueSuffix}@members.manitobacoinclub.org`;

      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: internalAuthEmail,
        password,
        email_confirm: true,
        user_metadata: {
          username,
          display_name: displayName,
        },
      });

      if (createError || !created.user) {
        return jsonResponse(
          { error: createError?.message || "Could not create account right now." },
          500
        );
      }

      const newUserId = created.user.id;

      const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
        user_id: newUserId,
        role: "member",
        display_name: displayName,
      });

      if (roleErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: "Could not initialize member role." }, 500);
      }

      const { error: profileErr } = await supabaseAdmin.from("member_profiles").insert({
        user_id: newUserId,
        username,
        display_name: displayName,
        contact_email: contactEmail || null,
        status: "pending",
      });

      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        const dupMsg = profileErr.code === "23505"
          ? "That username is already taken. Please choose another."
          : "Could not create member profile.";
        return jsonResponse({ error: dupMsg }, profileErr.code === "23505" ? 409 : 500);
      }

      // Send/log admin alert for the new signup
      await notifyAdminNewSignup(supabaseAdmin, username, displayName, contactEmail);

      const { data: signInData } = await supabaseAnon.auth.signInWithPassword({
        email: internalAuthEmail,
        password,
      });

      return jsonResponse(
        {
          success: true,
          status: "pending",
          username,
          displayName,
          session: signInData.session
            ? {
                access_token: signInData.session.access_token,
                refresh_token: signInData.session.refresh_token,
              }
            : null,
        },
        201
      );
    }

    // =========================================================================
    // LOGIN (By username OR email + password)
    // =========================================================================
    if (action === "login") {
      const identifierRaw =
        typeof payload?.identifier === "string" ? payload.identifier.trim() : "";
      const password = typeof payload?.password === "string" ? payload.password : "";

      if (!identifierRaw || !password) {
        return jsonResponse({ error: "Please enter both your username and password." }, 400);
      }

      let resolvedAuthEmail: string | null = null;
      let profileStatus: string | null = null;
      let resolvedUsername: string | null = null;

      if (identifierRaw.includes("@")) {
        const lowerEmail = identifierRaw.toLowerCase();
        const { data: profileByEmail } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, status")
          .ilike("contact_email", lowerEmail)
          .limit(1)
          .maybeSingle();

        if (profileByEmail?.user_id) {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
            profileByEmail.user_id
          );
          resolvedAuthEmail = authUser?.user?.email ?? null;
          profileStatus = profileByEmail.status;
          resolvedUsername = profileByEmail.username;
        } else {
          resolvedAuthEmail = lowerEmail;
        }
      } else {
        const normalized = normalizeUsername(identifierRaw);
        const { data: profileByUsername } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, status")
          .ilike("username", normalized)
          .maybeSingle();

        if (profileByUsername?.user_id) {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
            profileByUsername.user_id
          );
          resolvedAuthEmail = authUser?.user?.email ?? null;
          profileStatus = profileByUsername.status;
          resolvedUsername = profileByUsername.username;
        }
      }

      if (!resolvedAuthEmail) {
        return jsonResponse({ error: "Invalid username or password." }, 401);
      }

      const { data: authData, error: signInError } = await supabaseAnon.auth.signInWithPassword({
        email: resolvedAuthEmail,
        password,
      });

      if (signInError || !authData.session) {
        return jsonResponse({ error: "Invalid username or password." }, 401);
      }

      return jsonResponse(
        {
          success: true,
          username: resolvedUsername,
          status: profileStatus,
          session: {
            access_token: authData.session.access_token,
            refresh_token: authData.session.refresh_token,
          },
        },
        200
      );
    }

    // =========================================================================
    // SELF-SERVICE: UPDATE MY PROFILE (Display Name & Contact Email)
    // =========================================================================
    if (action === "update_my_profile") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return jsonResponse({ error: "Authentication required." }, 401);
      }
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const {
        data: { user: caller },
        error: userError,
      } = await supabaseAdmin.auth.getUser(token);

      if (userError || !caller) {
        return jsonResponse({ error: "Invalid or expired session." }, 401);
      }

      const displayName =
        typeof payload?.displayName === "string" ? payload.displayName.trim() : "";
      const contactEmail =
        typeof payload?.contactEmail === "string" ? payload.contactEmail.trim().toLowerCase() : "";
      const hasBroadcastOptIn = typeof payload?.emailBroadcastOptIn === "boolean";

      if (displayName.length < 2 || displayName.length > 80) {
        return jsonResponse({ error: "Display name must be 2–80 characters." }, 400);
      }
      if (contactEmail && !EMAIL_RE.test(contactEmail)) {
        return jsonResponse({ error: "Please enter a valid email address (or leave it blank)." }, 400);
      }

      const profilePatch: Record<string, unknown> = {
        display_name: displayName,
        contact_email: contactEmail || null,
      };
      if (hasBroadcastOptIn) {
        profilePatch.email_broadcast_opt_in = payload.emailBroadcastOptIn;
      }

      const { error: updateErr } = await supabaseAdmin
        .from("member_profiles")
        .update(profilePatch)
        .eq("user_id", caller.id);

      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 500);
      }

      await Promise.all([
        supabaseAdmin
          .from("user_roles")
          .update({ display_name: displayName })
          .eq("user_id", caller.id),
        supabaseAdmin.auth.admin.updateUserById(caller.id, {
          user_metadata: {
            ...(caller.user_metadata ?? {}),
            display_name: displayName,
          },
        }),
        supabaseAdmin
          .from("bulletin_posts")
          .update({ author_display_name: displayName })
          .eq("author_id", caller.id),
        supabaseAdmin
          .from("library_requests")
          .update({ requester_display_name: displayName })
          .eq("requester_id", caller.id),
      ]);

      return jsonResponse(
        {
          success: true,
          displayName,
          contactEmail: contactEmail || null,
          ...(hasBroadcastOptIn ? { emailBroadcastOptIn: payload.emailBroadcastOptIn } : {}),
        },
        200
      );
    }

    // =========================================================================
    // SELF-SERVICE: REQUEST PASSWORD RESET CODE (#1)
    // =========================================================================
    if (action === "request_password_reset") {
      const genericMessage =
        "If an account with a contact email matches what you entered, a 6-digit reset code has been sent.";
      const identifierRaw =
        typeof payload?.identifier === "string" ? payload.identifier.trim() : "";

      if (!identifierRaw) {
        return jsonResponse({ error: "Please enter your username or email address." }, 400);
      }

      let profile: {
        user_id: string;
        username: string;
        display_name: string;
        contact_email: string | null;
      } | null = null;

      if (identifierRaw.includes("@")) {
        const { data } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, display_name, contact_email")
          .ilike("contact_email", identifierRaw.toLowerCase())
          .limit(1)
          .maybeSingle();
        profile = data;
      } else {
        const { data } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, display_name, contact_email")
          .ilike("username", normalizeUsername(identifierRaw))
          .limit(1)
          .maybeSingle();
        profile = data;
      }

      if (profile && profile.contact_email && EMAIL_RE.test(profile.contact_email)) {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { data: recentCodes } = await supabaseAdmin
          .from("password_reset_codes")
          .select("id, created_at")
          .eq("user_id", profile.user_id)
          .gte("created_at", oneHourAgo)
          .order("created_at", { ascending: false });

        const list = recentCodes ?? [];
        const tooSoon =
          list.length > 0 && Date.now() - new Date(list[0].created_at).getTime() < 60 * 1000;
        const tooMany = list.length >= 5;

        if (!tooSoon && !tooMany) {
          const code = generateSixDigitCode();
          const codeHash = await sha256Hex(`${code}:${profile.user_id}:${serviceRoleKey}`);
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

          await supabaseAdmin
            .from("password_reset_codes")
            .update({ used_at: new Date().toISOString() })
            .eq("user_id", profile.user_id)
            .is("used_at", null);

          const { error: insertErr } = await supabaseAdmin.from("password_reset_codes").insert({
            user_id: profile.user_id,
            code_hash: codeHash,
            expires_at: expiresAt,
          });

          if (!insertErr) {
            await sendResetCodeEmail(
              supabaseAdmin,
              profile.contact_email,
              profile.display_name,
              profile.username,
              code
            );
          }
        }
      }

      return jsonResponse({ success: true, message: genericMessage }, 200);
    }

    // =========================================================================
    // SELF-SERVICE: CONFIRM PASSWORD RESET WITH 6-DIGIT CODE (#1)
    // =========================================================================
    if (action === "confirm_password_reset") {
      const identifierRaw =
        typeof payload?.identifier === "string" ? payload.identifier.trim() : "";
      const code = typeof payload?.code === "string" ? payload.code.trim() : "";
      const newPassword = typeof payload?.newPassword === "string" ? payload.newPassword : "";

      if (!identifierRaw) {
        return jsonResponse({ error: "Please enter your username or email address." }, 400);
      }
      if (!/^\d{6}$/.test(code)) {
        return jsonResponse({ error: "Please enter the 6-digit verification code from your email." }, 400);
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse(
          { error: "New password must be between 8 and 128 characters long." },
          400
        );
      }

      let profile: { user_id: string } | null = null;
      if (identifierRaw.includes("@")) {
        const { data } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id")
          .ilike("contact_email", identifierRaw.toLowerCase())
          .limit(1)
          .maybeSingle();
        profile = data;
      } else {
        const { data } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id")
          .ilike("username", normalizeUsername(identifierRaw))
          .limit(1)
          .maybeSingle();
        profile = data;
      }

      if (!profile) {
        return jsonResponse(
          { error: "Reset code is invalid or has expired. Please request a new code." },
          400
        );
      }

      const nowIso = new Date().toISOString();
      const { data: codeRow } = await supabaseAdmin
        .from("password_reset_codes")
        .select("*")
        .eq("user_id", profile.user_id)
        .is("used_at", null)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!codeRow) {
        return jsonResponse(
          { error: "Reset code is invalid or has expired. Please request a new code." },
          400
        );
      }

      const nextAttempts = (codeRow.attempts ?? 0) + 1;
      const expectedHash = await sha256Hex(`${code}:${profile.user_id}:${serviceRoleKey}`);

      if (expectedHash !== codeRow.code_hash) {
        if (nextAttempts >= 5) {
          await supabaseAdmin
            .from("password_reset_codes")
            .update({ attempts: nextAttempts, used_at: nowIso })
            .eq("id", codeRow.id);
          return jsonResponse(
            { error: "Too many incorrect attempts. Please request a new code." },
            429
          );
        }
        await supabaseAdmin
          .from("password_reset_codes")
          .update({ attempts: nextAttempts })
          .eq("id", codeRow.id);
        return jsonResponse({ error: "Incorrect verification code." }, 400);
      }

      await supabaseAdmin
        .from("password_reset_codes")
        .update({ used_at: nowIso })
        .eq("id", codeRow.id);

      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(profile.user_id, {
        password: newPassword,
      });

      if (pwErr) {
        return jsonResponse({ error: pwErr.message }, 500);
      }

      return jsonResponse({ success: true }, 200);
    }

    // =========================================================================
    // SELF-SERVICE: CHANGE MY PASSWORD (Verifies Current Password First)
    // =========================================================================
    if (action === "change_my_password") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return jsonResponse({ error: "Authentication required." }, 401);
      }
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const {
        data: { user: caller },
        error: userError,
      } = await supabaseAdmin.auth.getUser(token);

      if (userError || !caller || !caller.email) {
        return jsonResponse({ error: "Invalid or expired session." }, 401);
      }

      const currentPassword =
        typeof payload?.currentPassword === "string" ? payload.currentPassword : "";
      const newPassword = typeof payload?.newPassword === "string" ? payload.newPassword : "";

      if (!currentPassword) {
        return jsonResponse({ error: "Please enter your current password." }, 400);
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse({ error: "New password must be between 8 and 128 characters." }, 400);
      }

      // Verify current password first
      const { error: verifyErr } = await supabaseAnon.auth.signInWithPassword({
        email: caller.email,
        password: currentPassword,
      });

      if (verifyErr) {
        return jsonResponse({ error: "Current password is incorrect." }, 401);
      }

      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(caller.id, {
        password: newPassword,
      });

      if (pwErr) {
        return jsonResponse({ error: pwErr.message }, 500);
      }

      // Issue a fresh session so the member stays seamlessly signed in after password rotation
      const { data: freshSignIn } = await supabaseAnon.auth.signInWithPassword({
        email: caller.email,
        password: newPassword,
      });

      return jsonResponse(
        {
          success: true,
          session: freshSignIn.session
            ? {
                access_token: freshSignIn.session.access_token,
                refresh_token: freshSignIn.session.refresh_token,
              }
            : null,
        },
        200
      );
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
