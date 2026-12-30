import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = new Set(["member", "admin", "treasurer", "librarian", "editor"]);
const OFFICER_ROLES = new Set(["admin", "treasurer", "librarian", "editor"]);

async function writeAuditLog(
  supabaseAdmin: ReturnType<typeof createClient>,
  actorUserId: string,
  actorUsername: string,
  actorRole: string,
  actionType: string,
  targetType: string,
  targetLabel: string,
  details: Record<string, unknown> = {}
) {
  try {
    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: actorUserId,
      actor_username: actorUsername,
      actor_role: actorRole,
      action_type: actionType,
      target_type: targetType,
      target_label: targetLabel.slice(0, 200),
      details,
    });
  } catch {
    // Non-blocking audit log write
  }
}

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

function getWinnipegYear(): number {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Winnipeg",
    year: "numeric",
  }).format(new Date());
  const parsed = Number.parseInt(formatted, 10);
  return Number.isNaN(parsed) ? new Date().getUTCFullYear() : parsed;
}

function parseOptionalYear(raw: unknown): { provided: boolean; value: number | null; valid: boolean } {
  if (raw === undefined) return { provided: false, value: null, valid: true };
  if (raw === null || raw === "") return { provided: true, value: null, valid: true };
  const num = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  if (!Number.isInteger(num) || num < 1954 || num > 2150) {
    return { provided: true, value: null, valid: false };
  }
  return { provided: true, value: num, valid: true };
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

async function notifyMemberActivated(
  supabaseAdmin: ReturnType<typeof createClient>,
  contactEmail: string | null,
  displayName: string,
  username: string,
  paidThroughYear: number | null
) {
  if (!contactEmail || !EMAIL_RE.test(contactEmail)) return;
  try {
    const { data: settings } = await supabaseAdmin
      .from("email_alert_settings")
      .select("notify_member_on_approval")
      .eq("id", 1)
      .maybeSingle();

    if (!settings?.notify_member_on_approval) return;

    const subject = "Welcome to Manitoba Coin Club — Your Members Area Account Is Active!";
    const apiKey = Deno.env.get("RESEND_API_KEY")?.trim() || "";
    const fromEmail = formatFromEmail(Deno.env.get("MCC_FROM_EMAIL"));
    const contactUrl = getContactFormUrl();
    const safeContactUrl = escapeHtml(contactUrl);

    if (!apiKey) {
      await supabaseAdmin.from("email_notifications_log").insert({
        event_type: "member_account_approved",
        recipient_email: contactEmail,
        subject,
        status: "queued_no_provider",
        error_message: "RESEND_API_KEY secret is not configured yet in Supabase Edge Function secrets.",
      });
      return;
    }

    const duesNote = paidThroughYear
      ? `<p>Your annual membership dues are recorded as paid through <strong>${paidThroughYear}</strong>.</p>`
      : "";

    const html = `
      <div style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1c2733;font-size:15px;line-height:1.6;max-width:600px;">
        <p>Hello ${escapeHtml(displayName)},</p>
        <p>Your Manitoba Coin Club Members Area account (<strong>@${escapeHtml(username)}</strong>) is now active! Sign in anytime to read <em>Bison Tales</em>, browse the Club Reference Library, and participate in the Community Bulletin Board.</p>
        ${duesNote}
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

    const text = `Hello ${displayName}, your Manitoba Coin Club Members Area account (@${username}) is now active!${paidThroughYear ? ` Your annual dues are recorded as paid through ${paidThroughYear}.` : ""}\n\n---\nPlease do not reply to this automated email — this no-reply address is not monitored.\nInstead, please email coins@jacksongordon.ca, president@manitobacoinclub.org, or use our Contact Form:\n${contactUrl}`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [contactEmail],
        subject,
        html,
        text,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: "member_account_approved",
      recipient_email: contactEmail,
      subject,
      status: res.ok ? "sent" : "failed",
      provider_message_id: res.ok ? (data?.id ?? null) : null,
      error_message: res.ok ? null : (data?.message || `HTTP ${res.status}`),
    });
  } catch {
    // Non-blocking alert failure
  }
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
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration missing." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing authorization token." }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user: caller },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !caller) {
      return jsonResponse({ error: "Invalid or expired session." }, 401);
    }

    const [callerRoleRes, callerProfileRes] = await Promise.all([
      supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", caller.id)
        .maybeSingle(),
      supabaseAdmin
        .from("member_profiles")
        .select("username")
        .eq("user_id", caller.id)
        .maybeSingle(),
    ]);

    const callerRoleName = callerRoleRes.data?.role ?? "";
    const callerUsername = callerProfileRes.data?.username ?? (callerRoleName || "officer");
    const isFullAdmin = callerRoleName === "admin";

    if (callerRoleRes.error || (callerRoleName !== "admin" && callerRoleName !== "treasurer")) {
      return jsonResponse({ error: "Forbidden: administrator or treasurer privileges required." }, 403);
    }

    const payload = await req.json().catch(() => null);
    const action = typeof payload?.action === "string" ? payload.action : "";
    const currentWinnipegYear = getWinnipegYear();

    // =========================================================================
    // LIST ALL MEMBER ACCOUNTS + RECENT DUES ENFORCEMENT RUNS
    // =========================================================================
    if (action === "list") {
      const [profilesRes, rolesRes, postsRes, runsRes, authListRes] = await Promise.all([
        supabaseAdmin
          .from("member_profiles")
          .select("*")
          .order("created_at", { ascending: false }),
        supabaseAdmin.from("user_roles").select("user_id, role"),
        supabaseAdmin.from("bulletin_posts").select("author_id, created_at"),
        supabaseAdmin
          .from("dues_enforcement_runs")
          .select("*")
          .order("run_at", { ascending: false })
          .limit(5),
        supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

      if (profilesRes.error) {
        return jsonResponse({ error: profilesRes.error.message }, 500);
      }

      const roleMap = new Map<string, string>();
      for (const r of rolesRes.data ?? []) {
        roleMap.set(r.user_id, r.role);
      }

      const authMap = new Map<string, { email: string | null; last_sign_in_at: string | null }>();
      for (const u of authListRes.data?.users ?? []) {
        authMap.set(u.id, {
          email: u.email ?? null,
          last_sign_in_at: u.last_sign_in_at ?? null,
        });
      }

      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const weeklyPostsMap = new Map<string, number>();
      const totalPostsMap = new Map<string, number>();

      for (const p of postsRes.data ?? []) {
        totalPostsMap.set(p.author_id, (totalPostsMap.get(p.author_id) ?? 0) + 1);
        if (new Date(p.created_at).getTime() >= sevenDaysAgo) {
          weeklyPostsMap.set(p.author_id, (weeklyPostsMap.get(p.author_id) ?? 0) + 1);
        }
      }

      const members = (profilesRes.data ?? []).map((mp) => {
        const authInfo = authMap.get(mp.user_id);
        return {
          user_id: mp.user_id,
          username: mp.username,
          display_name: mp.display_name,
          contact_email: mp.contact_email,
          status: mp.status,
          role: (roleMap.get(mp.user_id) ?? "member") as "member" | "admin" | "treasurer" | "librarian" | "editor",
          approved_at: mp.approved_at,
          admin_notes: mp.admin_notes,
          dues_paid_through_year: mp.dues_paid_through_year ?? null,
          dues_tier: mp.dues_tier ?? null,
          dues_paid_at: mp.dues_paid_at ?? null,
          dues_payment_method: mp.dues_payment_method ?? null,
          dues_exempt: Boolean(mp.dues_exempt),
          auto_suspended_for_year: mp.auto_suspended_for_year ?? null,
          member_number: mp.member_number ?? null,
          email_broadcast_opt_in: mp.email_broadcast_opt_in !== false,
          created_at: mp.created_at,
          last_sign_in_at: authInfo?.last_sign_in_at ?? null,
          posts_last_7_days: weeklyPostsMap.get(mp.user_id) ?? 0,
          posts_total: totalPostsMap.get(mp.user_id) ?? 0,
        };
      });

      const statusRank: Record<string, number> = { pending: 0, active: 1, suspended: 2 };
      members.sort((a, b) => {
        const diff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      return jsonResponse(
        {
          members,
          currentWinnipegYear,
          enforcementRuns: runsRes.error ? [] : (runsRes.data ?? []),
        },
        200
      );
    }

    // =========================================================================
    // CREATE MEMBER ACCOUNT DIRECTLY
    // =========================================================================
    if (action === "create") {
      const username =
        typeof payload?.username === "string" ? normalizeUsername(payload.username) : "";
      const displayName =
        typeof payload?.displayName === "string" ? payload.displayName.trim() : "";
      const contactEmail =
        typeof payload?.contactEmail === "string" ? payload.contactEmail.trim().toLowerCase() : "";
      const password = typeof payload?.password === "string" ? payload.password : "";
      const rawRole = typeof payload?.role === "string" ? payload.role.trim().toLowerCase() : "member";
      const role = VALID_ROLES.has(rawRole) ? rawRole : "member";
      if (!isFullAdmin && role !== "member") {
        return jsonResponse({ error: "Only Full Admins can assign Executive officer roles." }, 403);
      }
      const status =
        payload?.status === "pending" || payload?.status === "suspended"
          ? payload.status
          : "active";
      const adminNotes =
        typeof payload?.adminNotes === "string" ? payload.adminNotes.trim() : "";
      const memberNumber =
        typeof payload?.memberNumber === "string"
          ? payload.memberNumber.trim().slice(0, 30) || null
          : null;

      const parsedPaidYear = parseOptionalYear(payload?.duesPaidThroughYear);
      if (!parsedPaidYear.valid) {
        return jsonResponse({ error: "Dues paid-through year must be between 1954 and 2150." }, 400);
      }
      const duesTier = typeof payload?.duesTier === "string" ? payload.duesTier.trim().slice(0, 40) : "";
      const duesPaymentMethod =
        typeof payload?.duesPaymentMethod === "string"
          ? payload.duesPaymentMethod.trim().slice(0, 60)
          : "";
      const duesExempt =
        typeof payload?.duesExempt === "boolean" ? payload.duesExempt : OFFICER_ROLES.has(role);

      if (!USERNAME_RE.test(username)) {
        return jsonResponse(
          {
            error:
              "Username must be 3–30 characters, start with a letter or number, and contain only lowercase letters, numbers, dots, hyphens, or underscores.",
          },
          400
        );
      }
      if (displayName.length < 2 || displayName.length > 80) {
        return jsonResponse({ error: "Display name must be 2–80 characters." }, 400);
      }
      if (contactEmail && !EMAIL_RE.test(contactEmail)) {
        return jsonResponse({ error: "Contact email is not valid." }, 400);
      }
      if (password.length < 8 || password.length > 128) {
        return jsonResponse({ error: "Password must be 8–128 characters." }, 400);
      }

      const { data: existingUsername } = await supabaseAdmin
        .from("member_profiles")
        .select("user_id")
        .ilike("username", username)
        .maybeSingle();

      if (existingUsername) {
        return jsonResponse({ error: `Username "${username}" is already in use.` }, 409);
      }

      const uniqueSuffix = crypto.randomUUID().slice(0, 8);
      const internalAuthEmail = `u.${username}.${uniqueSuffix}@members.manitobacoinclub.org`;

      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: internalAuthEmail,
        password,
        email_confirm: true,
        user_metadata: { username, display_name: displayName },
      });

      if (createError || !created.user) {
        return jsonResponse({ error: createError?.message || "Failed to create account." }, 500);
      }

      const newUserId = created.user.id;
      const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
        user_id: newUserId,
        role,
        display_name: displayName,
      });

      if (roleErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: roleErr.message }, 500);
      }

      const { error: profileErr } = await supabaseAdmin.from("member_profiles").insert({
        user_id: newUserId,
        username,
        display_name: displayName,
        contact_email: contactEmail || null,
        status,
        approved_at: status === "active" ? new Date().toISOString() : null,
        approved_by: status === "active" ? caller.id : null,
        admin_notes: adminNotes || null,
        dues_paid_through_year: parsedPaidYear.value,
        dues_tier: duesTier || null,
        dues_payment_method: duesPaymentMethod || null,
        dues_paid_at: parsedPaidYear.value ? new Date().toISOString() : null,
        dues_exempt: duesExempt,
        auto_suspended_for_year: null,
        member_number: memberNumber,
      });

      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: profileErr.message }, 500);
      }

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "create_member",
        "member",
        `@${username} (${displayName})`,
        { role, status, member_number: memberNumber, dues_paid_through_year: parsedPaidYear.value }
      );

      return jsonResponse({ success: true, userId: newUserId, username }, 201);
    }

    // =========================================================================
    // RECORD SINGLE DUES PAYMENT
    // =========================================================================
    if (action === "record_payment") {
      const targetUserId = typeof payload?.userId === "string" ? payload.userId.trim() : "";
      if (!targetUserId) {
        return jsonResponse({ error: "Missing userId." }, 400);
      }

      const parsedPaidYear = parseOptionalYear(payload?.paidThroughYear);
      if (!parsedPaidYear.valid || parsedPaidYear.value === null) {
        return jsonResponse(
          { error: "Please select a valid paid-through year (e.g., 2026 or 2027)." },
          400
        );
      }

      const { data: existingProfile, error: lookupErr } = await supabaseAdmin
        .from("member_profiles")
        .select("*")
        .eq("user_id", targetUserId)
        .maybeSingle();

      if (lookupErr || !existingProfile) {
        return jsonResponse({ error: "Member account not found." }, 404);
      }

      const duesTier =
        typeof payload?.tier === "string"
          ? payload.tier.trim().slice(0, 40) || null
          : existingProfile.dues_tier;
      const paymentMethod =
        typeof payload?.paymentMethod === "string"
          ? payload.paymentMethod.trim().slice(0, 60) || null
          : existingProfile.dues_payment_method;
      const activateAccount = payload?.activateAccount !== false;
      const becomingActive = activateAccount && existingProfile.status !== "active";

      const { error: updateErr } = await supabaseAdmin
        .from("member_profiles")
        .update({
          dues_paid_through_year: parsedPaidYear.value,
          dues_tier: duesTier,
          dues_payment_method: paymentMethod,
          dues_paid_at: new Date().toISOString(),
          auto_suspended_for_year: null,
          status: activateAccount ? "active" : existingProfile.status,
          approved_at: becomingActive
            ? existingProfile.approved_at ?? new Date().toISOString()
            : existingProfile.approved_at,
          approved_by: becomingActive
            ? existingProfile.approved_by ?? caller.id
            : existingProfile.approved_by,
        })
        .eq("user_id", targetUserId);

      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 500);
      }

      if (becomingActive) {
        await notifyMemberActivated(
          supabaseAdmin,
          existingProfile.contact_email,
          existingProfile.display_name,
          existingProfile.username,
          parsedPaidYear.value
        );
      }

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "record_dues_payment",
        "member",
        `@${existingProfile.username} (${existingProfile.display_name})`,
        { paid_through_year: parsedPaidYear.value, tier: duesTier, method: paymentMethod }
      );

      return jsonResponse(
        {
          success: true,
          paidThroughYear: parsedPaidYear.value,
          activated: becomingActive,
        },
        200
      );
    }

    // =========================================================================
    // BULK RECORD DUES PAYMENT (TREASURER SATURDAY MEETING TIME-SAVER)
    // =========================================================================
    if (action === "bulk_record_payment") {
      const userIds = Array.isArray(payload?.userIds)
        ? payload.userIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
        : [];
      if (userIds.length === 0) {
        return jsonResponse({ error: "Select at least one member account." }, 400);
      }

      const parsedPaidYear = parseOptionalYear(payload?.paidThroughYear);
      if (!parsedPaidYear.valid || parsedPaidYear.value === null) {
        return jsonResponse({ error: "Please select a valid paid-through year." }, 400);
      }

      const paymentMethod =
        typeof payload?.paymentMethod === "string" && payload.paymentMethod.trim()
          ? payload.paymentMethod.trim().slice(0, 60)
          : null;
      const tier =
        typeof payload?.tier === "string" && payload.tier.trim()
          ? payload.tier.trim().slice(0, 40)
          : null;
      const activateAccounts = payload?.activateAccounts !== false;

      const { data: targets, error: fetchErr } = await supabaseAdmin
        .from("member_profiles")
        .select("*")
        .in("user_id", userIds);

      if (fetchErr) {
        return jsonResponse({ error: fetchErr.message }, 500);
      }

      const nowIso = new Date().toISOString();
      let updatedCount = 0;

      for (const m of targets ?? []) {
        const becomingActive = activateAccounts && m.status !== "active";
        const { error: uErr } = await supabaseAdmin
          .from("member_profiles")
          .update({
            dues_paid_through_year: parsedPaidYear.value,
            dues_tier: tier ?? m.dues_tier,
            dues_payment_method: paymentMethod ?? m.dues_payment_method,
            dues_paid_at: nowIso,
            auto_suspended_for_year: null,
            status: activateAccounts ? "active" : m.status,
            approved_at: becomingActive ? (m.approved_at ?? nowIso) : m.approved_at,
            approved_by: becomingActive ? (m.approved_by ?? caller.id) : m.approved_by,
          })
          .eq("user_id", m.user_id);

        if (!uErr) {
          updatedCount += 1;
          if (becomingActive) {
            await notifyMemberActivated(
              supabaseAdmin,
              m.contact_email,
              m.display_name,
              m.username,
              parsedPaidYear.value
            );
          }
        }
      }

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "bulk_mark_paid",
        "member",
        `${updatedCount} member account(s)`,
        { paid_through_year: parsedPaidYear.value, tier, method: paymentMethod }
      );

      return jsonResponse(
        { success: true, updatedCount, paidThroughYear: parsedPaidYear.value },
        200
      );
    }

    // =========================================================================
    // RUN ANNUAL UNPAID SUSPENSION CHECK
    // =========================================================================
    if (action === "run_dues_suspension") {
      const parsedTarget = parseOptionalYear(payload?.targetYear);
      if (!parsedTarget.valid) {
        return jsonResponse({ error: "Target year must be a valid calendar year." }, 400);
      }
      const targetYear = parsedTarget.value ?? currentWinnipegYear;

      const [rolesRes, activeMembersRes] = await Promise.all([
        supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .in("role", ["admin", "treasurer", "librarian", "editor"]),
        supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, dues_paid_through_year, dues_exempt")
          .eq("status", "active")
          .eq("dues_exempt", false),
      ]);

      if (rolesRes.error || activeMembersRes.error) {
        return jsonResponse(
          { error: rolesRes.error?.message || activeMembersRes.error?.message || "Query failed." },
          500
        );
      }

      const adminIds = new Set((rolesRes.data ?? []).map((r) => r.user_id));
      const toSuspend = (activeMembersRes.data ?? []).filter(
        (m) => !adminIds.has(m.user_id) && (m.dues_paid_through_year ?? 0) < targetYear
      );

      const suspendedIds = toSuspend.map((m) => m.user_id);
      const suspendedUsernames = toSuspend.map((m) => m.username).sort();

      if (suspendedIds.length > 0) {
        const { error: suspErr } = await supabaseAdmin
          .from("member_profiles")
          .update({
            status: "suspended",
            auto_suspended_for_year: targetYear,
          })
          .in("user_id", suspendedIds);

        if (suspErr) {
          return jsonResponse({ error: suspErr.message }, 500);
        }
      }

      const runAt = new Date().toISOString();
      await supabaseAdmin.from("dues_enforcement_runs").insert({
        target_year: targetYear,
        suspended_count: suspendedUsernames.length,
        suspended_usernames: suspendedUsernames,
        triggered_by: "manual_admin",
        triggered_by_user_id: caller.id,
        run_at: runAt,
      });

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "enforce_unpaid_suspension",
        "dues",
        `${targetYear} suspension run`,
        { suspended_count: suspendedUsernames.length }
      );

      return jsonResponse(
        {
          success: true,
          targetYear,
          suspendedCount: suspendedUsernames.length,
          suspendedUsernames,
          runAt,
        },
        200
      );
    }

    // =========================================================================
    // UPDATE MEMBER ACCOUNT
    // =========================================================================
    if (action === "update") {
      const targetUserId = typeof payload?.userId === "string" ? payload.userId.trim() : "";
      if (!targetUserId) {
        return jsonResponse({ error: "Missing userId." }, 400);
      }

      const { data: existingProfile, error: lookupErr } = await supabaseAdmin
        .from("member_profiles")
        .select("*")
        .eq("user_id", targetUserId)
        .maybeSingle();

      if (lookupErr || !existingProfile) {
        return jsonResponse({ error: "Member account not found." }, 404);
      }

      const nextStatus =
        typeof payload?.status === "string" &&
        ["pending", "active", "suspended"].includes(payload.status)
          ? payload.status
          : existingProfile.status;

      const { data: targetRoleRow } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", targetUserId)
        .maybeSingle();
      const existingRole = targetRoleRow?.role ?? "member";

      const rawNextRole = typeof payload?.role === "string" ? payload.role.trim().toLowerCase() : "";
      const nextRole = rawNextRole && VALID_ROLES.has(rawNextRole) ? rawNextRole : undefined;

      if (nextRole && nextRole !== existingRole && !isFullAdmin) {
        return jsonResponse({ error: "Only Full Admins can change Executive officer roles." }, 403);
      }
      if (!isFullAdmin && existingRole === "admin") {
        return jsonResponse({ error: "Treasurers cannot modify Full Admin accounts." }, 403);
      }

      if (targetUserId === caller.id) {
        if (nextRole && nextRole !== "admin" && isFullAdmin) {
          return jsonResponse(
            { error: "You cannot remove Full Admin privileges from your own account." },
            400
          );
        }
        if (nextStatus !== "active") {
          return jsonResponse({ error: "You cannot suspend your own account." }, 400);
        }
      }

      if (existingRole === "admin" && nextRole && nextRole !== "admin") {
        const { count: adminCount } = await supabaseAdmin
          .from("user_roles")
          .select("user_id", { count: "exact", head: true })
          .eq("role", "admin");
        if ((adminCount ?? 0) <= 1) {
          return jsonResponse(
            { error: "Cannot remove Full Admin privileges from the last Full Admin." },
            400
          );
        }
      }

      const nextMemberNumber =
        payload?.memberNumber !== undefined
          ? (typeof payload.memberNumber === "string"
              ? payload.memberNumber.trim().slice(0, 30) || null
              : null)
          : existingProfile.member_number;

      const nextUsername =
        typeof payload?.username === "string" && payload.username.trim().length > 0
          ? normalizeUsername(payload.username)
          : existingProfile.username;

      if (!USERNAME_RE.test(nextUsername)) {
        return jsonResponse(
          {
            error:
              "Username must be 3–30 characters, start with a letter or number, and contain only lowercase letters, numbers, dots, hyphens, or underscores.",
          },
          400
        );
      }

      if (nextUsername !== existingProfile.username.toLowerCase()) {
        const { data: dup } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id")
          .ilike("username", nextUsername)
          .neq("user_id", targetUserId)
          .maybeSingle();

        if (dup) {
          return jsonResponse({ error: `Username "${nextUsername}" is already taken.` }, 409);
        }
      }

      const nextDisplayName =
        typeof payload?.displayName === "string"
          ? payload.displayName.trim()
          : existingProfile.display_name;

      if (nextDisplayName.length < 2 || nextDisplayName.length > 80) {
        return jsonResponse({ error: "Display name must be 2–80 characters." }, 400);
      }

      const nextContactEmail =
        typeof payload?.contactEmail === "string"
          ? payload.contactEmail.trim().toLowerCase() || null
          : existingProfile.contact_email;

      if (nextContactEmail && !EMAIL_RE.test(nextContactEmail)) {
        return jsonResponse({ error: "Contact email is not valid." }, 400);
      }

      const nextAdminNotes =
        typeof payload?.adminNotes === "string"
          ? payload.adminNotes.trim() || null
          : existingProfile.admin_notes;

      const parsedPaidYear = parseOptionalYear(payload?.duesPaidThroughYear);
      if (!parsedPaidYear.valid) {
        return jsonResponse({ error: "Dues paid-through year must be between 1954 and 2150." }, 400);
      }

      const nextPaidYear = parsedPaidYear.provided
        ? parsedPaidYear.value
        : existingProfile.dues_paid_through_year;
      const nextDuesTier =
        typeof payload?.duesTier === "string"
          ? payload.duesTier.trim().slice(0, 40) || null
          : existingProfile.dues_tier;
      const nextPaymentMethod =
        typeof payload?.duesPaymentMethod === "string"
          ? payload.duesPaymentMethod.trim().slice(0, 60) || null
          : existingProfile.dues_payment_method;
      const nextDuesExempt =
        typeof payload?.duesExempt === "boolean"
          ? payload.duesExempt
          : Boolean(existingProfile.dues_exempt);

      let nextDuesPaidAt = existingProfile.dues_paid_at;
      if (parsedPaidYear.provided) {
        if (nextPaidYear === null) {
          nextDuesPaidAt = null;
        } else if (nextPaidYear !== existingProfile.dues_paid_through_year || !existingProfile.dues_paid_at) {
          nextDuesPaidAt = new Date().toISOString();
        }
      }

      const becomingActive = nextStatus === "active" && existingProfile.status !== "active";
      const nextAutoSuspendedYear =
        nextStatus === "active" ? null : existingProfile.auto_suspended_for_year;

      const { error: updateErr } = await supabaseAdmin
        .from("member_profiles")
        .update({
          username: nextUsername,
          display_name: nextDisplayName,
          contact_email: nextContactEmail,
          status: nextStatus,
          admin_notes: nextAdminNotes,
          dues_paid_through_year: nextPaidYear,
          dues_tier: nextDuesTier,
          dues_payment_method: nextPaymentMethod,
          dues_paid_at: nextDuesPaidAt,
          dues_exempt: nextDuesExempt,
          auto_suspended_for_year: nextAutoSuspendedYear,
          member_number: nextMemberNumber,
          approved_at: becomingActive
            ? existingProfile.approved_at ?? new Date().toISOString()
            : existingProfile.approved_at,
          approved_by: becomingActive
            ? existingProfile.approved_by ?? caller.id
            : existingProfile.approved_by,
        })
        .eq("user_id", targetUserId);

      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 500);
      }

      if (nextRole) {
        const { error: roleUpsertErr } = await supabaseAdmin.from("user_roles").upsert(
          {
            user_id: targetUserId,
            role: nextRole,
            display_name: nextDisplayName,
          },
          { onConflict: "user_id" }
        );
        if (roleUpsertErr) {
          return jsonResponse({ error: roleUpsertErr.message }, 500);
        }
      } else {
        await supabaseAdmin
          .from("user_roles")
          .update({ display_name: nextDisplayName })
          .eq("user_id", targetUserId);
      }

      await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        user_metadata: { username: nextUsername, display_name: nextDisplayName },
      });

      if (
        nextUsername !== existingProfile.username ||
        nextDisplayName !== existingProfile.display_name
      ) {
        await Promise.all([
          supabaseAdmin
            .from("bulletin_posts")
            .update({
              author_username: nextUsername,
              author_display_name: nextDisplayName,
            })
            .eq("author_id", targetUserId),
          supabaseAdmin
            .from("library_requests")
            .update({
              requester_username: nextUsername,
              requester_display_name: nextDisplayName,
            })
            .eq("requester_id", targetUserId),
        ]);
      }

      if (becomingActive) {
        await notifyMemberActivated(
          supabaseAdmin,
          nextContactEmail,
          nextDisplayName,
          nextUsername,
          nextPaidYear
        );
      }

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "update_member",
        "member",
        `@${nextUsername} (${nextDisplayName})`,
        {
          status: nextStatus,
          role: nextRole ?? existingRole,
          member_number: nextMemberNumber,
          dues_paid_through_year: nextPaidYear,
        }
      );

      return jsonResponse({ success: true }, 200);
    }

    // =========================================================================
    // RESET MEMBER PASSWORD
    // =========================================================================
    if (action === "reset_password") {
      const targetUserId = typeof payload?.userId === "string" ? payload.userId.trim() : "";
      const newPassword = typeof payload?.newPassword === "string" ? payload.newPassword : "";

      if (!targetUserId) {
        return jsonResponse({ error: "Missing userId." }, 400);
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse({ error: "New password must be 8–128 characters long." }, 400);
      }

      if (!isFullAdmin) {
        const { data: targetRole } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", targetUserId)
          .maybeSingle();
        if (targetRole?.role === "admin") {
          return jsonResponse({ error: "Treasurers cannot reset a Full Admin password." }, 403);
        }
      }

      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        password: newPassword,
      });

      if (pwErr) {
        return jsonResponse({ error: pwErr.message }, 500);
      }

      const { data: targetProf } = await supabaseAdmin
        .from("member_profiles")
        .select("username, display_name")
        .eq("user_id", targetUserId)
        .maybeSingle();

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "reset_password",
        "member",
        targetProf ? `@${targetProf.username} (${targetProf.display_name})` : targetUserId
      );

      return jsonResponse({ success: true }, 200);
    }

    // =========================================================================
    // DELETE MEMBER ACCOUNT (Full Admin ONLY)
    // =========================================================================
    if (action === "delete") {
      if (!isFullAdmin) {
        return jsonResponse({ error: "Only Full Admins can permanently delete accounts." }, 403);
      }
      const targetUserId = typeof payload?.userId === "string" ? payload.userId.trim() : "";
      if (!targetUserId) {
        return jsonResponse({ error: "Missing userId." }, 400);
      }
      if (targetUserId === caller.id) {
        return jsonResponse({ error: "You cannot delete your own administrator account." }, 400);
      }

      const { data: targetProf } = await supabaseAdmin
        .from("member_profiles")
        .select("username, display_name")
        .eq("user_id", targetUserId)
        .maybeSingle();

      const { data: userPosts } = await supabaseAdmin
        .from("bulletin_posts")
        .select("photo_paths")
        .eq("author_id", targetUserId);

      const allPhotos = (userPosts ?? []).flatMap((p) => p.photo_paths ?? []).filter(Boolean);
      if (allPhotos.length > 0) {
        await supabaseAdmin.storage.from("bulletin-photos").remove(allPhotos);
      }

      const { error: deleteErr } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
      if (deleteErr) {
        return jsonResponse({ error: deleteErr.message }, 500);
      }

      await writeAuditLog(
        supabaseAdmin,
        caller.id,
        callerUsername,
        callerRoleName,
        "delete_member",
        "member",
        targetProf ? `@${targetProf.username} (${targetProf.display_name})` : targetUserId
      );

      return jsonResponse({ success: true }, 200);
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
