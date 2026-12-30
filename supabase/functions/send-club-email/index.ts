import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-renewal-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getWinnipegDateParts(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Winnipeg",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = Number.parseInt(parts.find((p) => p.type === "year")?.value ?? "", 10);
  const month = Number.parseInt(parts.find((p) => p.type === "month")?.value ?? "", 10);
  return {
    year: Number.isNaN(year) ? new Date().getUTCFullYear() : year,
    month: Number.isNaN(month) ? new Date().getUTCMonth() + 1 : month,
  };
}

interface AlertSettings {
  admin_alert_email: string;
  notify_admin_on_inquiry: boolean;
  notify_admin_on_signup: boolean;
  notify_admin_on_bulletin: boolean;
  notify_admin_on_library_request: boolean;
  notify_member_on_approval: boolean;
  notify_member_on_bulletin_decision: boolean;
  enable_dec_renewal_reminders: boolean;
}

const DEFAULT_SETTINGS: AlertSettings = {
  admin_alert_email: "coins@jacksongordon.ca",
  notify_admin_on_inquiry: true,
  notify_admin_on_signup: true,
  notify_admin_on_bulletin: true,
  notify_admin_on_library_request: true,
  notify_member_on_approval: true,
  notify_member_on_bulletin_decision: true,
  enable_dec_renewal_reminders: true,
};

function formatFromEmail(raw: string | undefined): string {
  const val = raw?.trim() || "";
  if (!val) return "Manitoba Coin Club <onboarding@resend.dev>";
  if (val.includes("<") && val.includes(">")) return val;
  return `Manitoba Coin Club <${val}>`;
}

function getSiteBaseUrl(): string {
  return (
    Deno.env.get("MCC_SITE_URL")?.trim() ||
    "https://jdog2004g-max.github.io/manitoba-coin-club"
  ).replace(/\/+$/, "");
}

function getContactFormUrl(): string {
  return `${getSiteBaseUrl()}/about#contact`;
}

async function writeAuditLog(
  supabaseAdmin: ReturnType<typeof createClient>,
  actorUserId: string | null,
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

function withNoReplyFooter(htmlBody: string, textBody: string): { html: string; text: string } {
  const contactUrl = getContactFormUrl();
  const safeUrl = escapeHtml(contactUrl);
  const html = `
    <div style="font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1c2733;font-size:15px;line-height:1.6;max-width:600px;">
      ${htmlBody}
      <div style="margin-top:24px;padding:14px 16px;background:#f9f7f2;border:1px solid #e4dccb;border-left:4px solid #825d1a;border-radius:6px;font-size:13px;line-height:1.55;color:#334150;">
        <p style="margin:0 0 6px 0;font-weight:700;color:#102136;">Please do not reply to this automated email.</p>
        <p style="margin:0;">
          This no-reply address is not monitored. Instead, please email
          <a href="mailto:coins@jacksongordon.ca" style="color:#6b4c14;font-weight:600;">coins@jacksongordon.ca</a>,
          <a href="mailto:president@manitobacoinclub.org" style="color:#6b4c14;font-weight:600;">president@manitobacoinclub.org</a>,
          or reach us via our
          <a href="${safeUrl}" style="color:#102136;font-weight:700;">online Contact Form</a>.
        </p>
      </div>
    </div>
  `.trim();

  const text = `${textBody.trim()}\n\n---\nPlease do not reply to this automated email — this no-reply address is not monitored.\nInstead, please email coins@jacksongordon.ca, president@manitobacoinclub.org, or use our Contact Form:\n${contactUrl}`;

  return { html, text };
}

const OFFICER_ROLES = new Set(["admin", "treasurer", "librarian", "editor"]);

async function deliverEmail(
  supabaseAdmin: ReturnType<typeof createClient>,
  params: {
    eventType: string;
    to: string;
    subject: string;
    html: string;
    text: string;
    extraFooterHtml?: string;
    extraFooterText?: string;
  }
): Promise<{ status: "sent" | "queued_no_provider" | "failed"; error?: string; id?: string }> {
  const apiKey = Deno.env.get("RESEND_API_KEY")?.trim() || "";
  const fromEmail = formatFromEmail(Deno.env.get("MCC_FROM_EMAIL"));
  const formatted = withNoReplyFooter(
    params.html + (params.extraFooterHtml ?? ""),
    params.text + (params.extraFooterText ?? "")
  );

  if (!apiKey) {
    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: params.eventType,
      recipient_email: params.to,
      subject: params.subject,
      status: "queued_no_provider",
      error_message: "RESEND_API_KEY secret is not configured yet in Supabase Edge Function secrets.",
    });
    return { status: "queued_no_provider" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject: params.subject,
        html: formatted.html,
        text: formatted.text,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };

    if (!res.ok) {
      const errMsg = data?.message || `Resend returned HTTP ${res.status}`;
      await supabaseAdmin.from("email_notifications_log").insert({
        event_type: params.eventType,
        recipient_email: params.to,
        subject: params.subject,
        status: "failed",
        error_message: errMsg,
      });
      return { status: "failed", error: errMsg };
    }

    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: params.eventType,
      recipient_email: params.to,
      subject: params.subject,
      status: "sent",
      provider_message_id: data?.id ?? null,
    });
    return { status: "sent", id: data?.id };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network error sending email";
    await supabaseAdmin.from("email_notifications_log").insert({
      event_type: params.eventType,
      recipient_email: params.to,
      subject: params.subject,
      status: "failed",
      error_message: errMsg,
    });
    return { status: "failed", error: errMsg };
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

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const payload = await req.json().catch(() => null);
    const action = typeof payload?.action === "string" ? payload.action : "";

    const { data: settingsRow } = await supabaseAdmin
      .from("email_alert_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    const settings: AlertSettings = {
      ...DEFAULT_SETTINGS,
      ...(settingsRow ?? {}),
    };

    const providerConfigured = Boolean(Deno.env.get("RESEND_API_KEY")?.trim());
    const fromEmail = formatFromEmail(Deno.env.get("MCC_FROM_EMAIL"));

    async function getCallerAuth(): Promise<{
      userId: string | null;
      role: string | null;
      username: string;
      contactEmail: string | null;
      isOfficer: boolean;
      isActiveMember: boolean;
    }> {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return {
          userId: null,
          role: null,
          username: "",
          contactEmail: null,
          isOfficer: false,
          isActiveMember: false,
        };
      }
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const { data } = await supabaseAdmin.auth.getUser(token);
      const user = data?.user;
      if (!user) {
        return {
          userId: null,
          role: null,
          username: "",
          contactEmail: null,
          isOfficer: false,
          isActiveMember: false,
        };
      }

      const [roleRes, profRes] = await Promise.all([
        supabaseAdmin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
        supabaseAdmin
          .from("member_profiles")
          .select("status, username, contact_email")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      const role = roleRes.data?.role ?? null;
      const isOfficer = Boolean(role && OFFICER_ROLES.has(role));
      const isActiveMember =
        isOfficer || (role === "member" && profRes.data?.status === "active");
      return {
        userId: user.id,
        role,
        username: profRes.data?.username ?? (role || "officer"),
        contactEmail: profRes.data?.contact_email ?? null,
        isOfficer,
        isActiveMember,
      };
    }

    // =========================================================================
    // 1. OFFICER STATUS CHECK
    // =========================================================================
    if (action === "status") {
      const caller = await getCallerAuth();
      if (!caller.role || !["admin", "treasurer", "editor"].includes(caller.role)) {
        return jsonResponse({ error: "Forbidden: officer privileges required." }, 403);
      }
      const { data: logs } = await supabaseAdmin
        .from("email_notifications_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);

      return jsonResponse(
        {
          providerConfigured,
          fromEmail,
          settings,
          logs: logs ?? [],
        },
        200
      );
    }

    // =========================================================================
    // 2. ADMIN / TREASURER TEST EMAIL
    // =========================================================================
    if (action === "test_email") {
      const caller = await getCallerAuth();
      if (!caller.role || !["admin", "treasurer"].includes(caller.role)) {
        return jsonResponse({ error: "Forbidden: administrator or treasurer privileges required." }, 403);
      }
      const to =
        typeof payload?.toEmail === "string" && EMAIL_RE.test(payload.toEmail.trim())
          ? payload.toEmail.trim()
          : settings.admin_alert_email;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: "test_email",
        to,
        subject: "Manitoba Coin Club — Test Email Notification",
        html: `<p>Hello from <strong>Manitoba Coin Club, Incorporated</strong>!</p><p>Your automated website email alert pipeline is working properly.</p>`,
        text: "Hello from Manitoba Coin Club, Incorporated! Your automated website email alert pipeline is working properly.",
      });

      return jsonResponse({ success: true, providerConfigured, result }, 200);
    }

    // =========================================================================
    // 3. PUBLIC CONTACT / DEALER TABLE INQUIRY ALERT -> ADMIN
    // =========================================================================
    if (action === "new_inquiry") {
      if (!settings.notify_admin_on_inquiry || !EMAIL_RE.test(settings.admin_alert_email)) {
        return jsonResponse({ skipped: true }, 200);
      }

      const inquiryId = Number(payload?.inquiryId);
      const senderEmail =
        typeof payload?.senderEmail === "string" ? payload.senderEmail.trim() : "";
      const subjectHint =
        typeof payload?.subject === "string" ? payload.subject.trim() : "";

      let inq = null;
      if (Number.isInteger(inquiryId) && inquiryId > 0) {
        const { data } = await supabaseAdmin
          .from("inquiries")
          .select("*")
          .eq("id", inquiryId)
          .maybeSingle();
        inq = data;
      } else if (senderEmail && subjectHint) {
        const threeMinAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        const { data } = await supabaseAdmin
          .from("inquiries")
          .select("*")
          .eq("sender_email", senderEmail)
          .eq("subject", subjectHint)
          .gte("created_at", threeMinAgo)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        inq = data;
      } else {
        return jsonResponse({ error: "Missing inquiry identifier." }, 400);
      }

      if (!inq) return jsonResponse({ error: "Inquiry not found." }, 404);
      const ageMs = Date.now() - new Date(inq.created_at).getTime();
      if (ageMs > 15 * 60 * 1000) {
        return jsonResponse({ skipped: true, reason: "stale" }, 200);
      }

      const label = inq.inquiry_type === "dealer_table" ? "Dealer Table Request" : "Website Inquiry";
      const subject = `[MCC ${label}] ${inq.subject}`;
      const html = `
        <h2>New ${escapeHtml(label)}</h2>
        <p><strong>From:</strong> ${escapeHtml(inq.sender_name)} (${escapeHtml(inq.sender_email)})</p>
        <p><strong>Topic:</strong> ${escapeHtml(inq.inquiry_type)}</p>
        <p><strong>Subject:</strong> ${escapeHtml(inq.subject)}</p>
        <hr />
        <p style="white-space:pre-line">${escapeHtml(inq.message)}</p>
        <hr />
        <p>Review and manage this message in the Executive Admin Portal Inbox.</p>
      `;
      const text = `New ${label}\nFrom: ${inq.sender_name} (${inq.sender_email})\nTopic: ${inq.inquiry_type}\nSubject: ${inq.subject}\n\n${inq.message}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: inq.inquiry_type === "dealer_table" ? "new_dealer_table_request" : "new_inquiry",
        to: settings.admin_alert_email,
        subject,
        html,
        text,
      });

      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 4. MEMBER BULLETIN SUBMISSION ALERT -> ADMIN
    // =========================================================================
    if (action === "new_bulletin_post") {
      const caller = await getCallerAuth();
      if (!caller.isActiveMember) {
        return jsonResponse({ error: "Authentication required." }, 401);
      }
      if (!settings.notify_admin_on_bulletin || !EMAIL_RE.test(settings.admin_alert_email)) {
        return jsonResponse({ skipped: true }, 200);
      }

      const postId = Number(payload?.postId);
      if (!Number.isInteger(postId)) {
        return jsonResponse({ error: "Invalid postId." }, 400);
      }

      const { data: post } = await supabaseAdmin
        .from("bulletin_posts")
        .select("*")
        .eq("id", postId)
        .maybeSingle();

      if (!post) return jsonResponse({ error: "Bulletin post not found." }, 404);

      const subject = `[MCC Bulletin Pending Approval] ${post.title}`;
      const html = `
        <h2>New Community Bulletin Post Awaiting Approval</h2>
        <p><strong>Author:</strong> ${escapeHtml(post.author_display_name)} (@${escapeHtml(post.author_username)})</p>
        <p><strong>Category:</strong> ${escapeHtml(post.category)}</p>
        <p><strong>Title:</strong> ${escapeHtml(post.title)}</p>
        ${post.price_label ? `<p><strong>Price / Note:</strong> ${escapeHtml(post.price_label)}</p>` : ""}
        <p style="white-space:pre-line">${escapeHtml(post.body)}</p>
        <p>Sign in to the Executive Admin Portal → Bulletin Board to approve, set duration, or reject.</p>
      `;
      const text = `New Bulletin Post Pending Approval\nAuthor: ${post.author_display_name} (@${post.author_username})\nTitle: ${post.title}\n\n${post.body}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: "new_bulletin_post",
        to: settings.admin_alert_email,
        subject,
        html,
        text,
      });
      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 5. MEMBER LIBRARY BORROW REQUEST ALERT -> ADMIN / LIBRARIAN
    // =========================================================================
    if (action === "new_library_request") {
      const caller = await getCallerAuth();
      if (!caller.isActiveMember) {
        return jsonResponse({ error: "Authentication required." }, 401);
      }
      if (!settings.notify_admin_on_library_request || !EMAIL_RE.test(settings.admin_alert_email)) {
        return jsonResponse({ skipped: true }, 200);
      }

      const requestId = Number(payload?.requestId);
      if (!Number.isInteger(requestId)) {
        return jsonResponse({ error: "Invalid requestId." }, 400);
      }

      const { data: reqRow } = await supabaseAdmin
        .from("library_requests")
        .select("*")
        .eq("id", requestId)
        .maybeSingle();

      if (!reqRow) return jsonResponse({ error: "Library request not found." }, 404);

      const { data: book } = await supabaseAdmin
        .from("library_books")
        .select("title, call_number")
        .eq("id", reqRow.book_id)
        .maybeSingle();

      const bookTitle = book?.title ?? `Book #${reqRow.book_id}`;
      const subject = `[MCC Library Request] Bring "${bookTitle}" to Next Meeting`;
      const html = `
        <h2>Club Library Borrow Request</h2>
        <p><strong>Member:</strong> ${escapeHtml(reqRow.requester_display_name)} (@${escapeHtml(reqRow.requester_username)})</p>
        <p><strong>Book:</strong> ${escapeHtml(bookTitle)}${book?.call_number ? ` (${escapeHtml(book.call_number)})` : ""}</p>
        ${reqRow.target_meeting_label ? `<p><strong>Target Meeting:</strong> ${escapeHtml(reqRow.target_meeting_label)}</p>` : ""}
        ${reqRow.member_note ? `<p><strong>Member Note:</strong> ${escapeHtml(reqRow.member_note)}</p>` : ""}
        <p>Manage this request in Admin Portal → Club Library.</p>
      `;
      const text = `Club Library Request\nMember: ${reqRow.requester_display_name} (@${reqRow.requester_username})\nBook: ${bookTitle}\nMeeting: ${reqRow.target_meeting_label ?? "Next Monthly Meeting"}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: "new_library_request",
        to: settings.admin_alert_email,
        subject,
        html,
        text,
      });
      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 5b. MEMBER LIBRARY BOOK SUGGESTION ALERT -> ADMIN / LIBRARIAN
    // =========================================================================
    if (action === "new_library_suggestion") {
      const caller = await getCallerAuth();
      if (!caller.isActiveMember) {
        return jsonResponse({ error: "Authentication required." }, 401);
      }
      if (!settings.notify_admin_on_library_request || !EMAIL_RE.test(settings.admin_alert_email)) {
        return jsonResponse({ skipped: true }, 200);
      }

      const suggestionId = Number(payload?.suggestionId);
      if (!Number.isInteger(suggestionId)) {
        return jsonResponse({ error: "Invalid suggestionId." }, 400);
      }

      const { data: sug } = await supabaseAdmin
        .from("library_book_suggestions")
        .select("*")
        .eq("id", suggestionId)
        .maybeSingle();

      if (!sug) return jsonResponse({ error: "Book suggestion not found." }, 404);

      const subject = `[MCC Library Book Suggestion] "${sug.title}"`;
      const html = `
        <h2>New Club Library Book Suggestion</h2>
        <p><strong>Suggested by:</strong> ${escapeHtml(sug.suggester_display_name)} (@${escapeHtml(sug.suggester_username)})</p>
        <p><strong>Book Title:</strong> ${escapeHtml(sug.title)}</p>
        ${sug.author ? `<p><strong>Author / Publisher:</strong> ${escapeHtml(sug.author)}</p>` : ""}
        <p><strong>Category:</strong> ${escapeHtml(sug.category)}${sug.edition_year ? ` · ${escapeHtml(sug.edition_year)}` : ""}</p>
        ${sug.isbn ? `<p><strong>ISBN / ISSN:</strong> ${escapeHtml(sug.isbn)}</p>` : ""}
        ${sug.estimated_price ? `<p><strong>Estimated Price:</strong> ${escapeHtml(sug.estimated_price)}</p>` : ""}
        ${sug.reference_url ? `<p><strong>Reference Link:</strong> <a href="${escapeHtml(sug.reference_url)}">${escapeHtml(sug.reference_url)}</a></p>` : ""}
        <p><strong>Why MCC should get this book:</strong><br />${escapeHtml(sug.reason)}</p>
        <p>Review, approve, or add this book directly to the library catalog in Admin Portal → Club Library.</p>
      `;
      const text = `New Club Library Book Suggestion\nSuggested by: ${sug.suggester_display_name} (@${sug.suggester_username})\nTitle: ${sug.title}${sug.author ? `\nAuthor: ${sug.author}` : ""}\nCategory: ${sug.category}\nReason: ${sug.reason}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: "new_library_suggestion",
        to: settings.admin_alert_email,
        subject,
        html,
        text,
      });
      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 3b. MEMBERSHIP APPLICATION / RENEWAL ALERT -> ADMIN / TREASURER (#10)
    // =========================================================================
    if (action === "new_membership_application") {
      if (!settings.notify_admin_on_signup || !EMAIL_RE.test(settings.admin_alert_email)) {
        return jsonResponse({ skipped: true }, 200);
      }

      const applicationId = Number(payload?.applicationId);
      const emailHint =
        typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";

      let app = null;
      if (Number.isInteger(applicationId) && applicationId > 0) {
        const { data } = await supabaseAdmin
          .from("membership_applications")
          .select("*")
          .eq("id", applicationId)
          .maybeSingle();
        app = data;
      } else if (emailHint) {
        const threeMinAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        const { data } = await supabaseAdmin
          .from("membership_applications")
          .select("*")
          .ilike("email", emailHint)
          .gte("created_at", threeMinAgo)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        app = data;
      } else {
        return jsonResponse({ error: "Missing application identifier." }, 400);
      }

      if (!app) return jsonResponse({ error: "Application not found." }, 404);
      const ageMs = Date.now() - new Date(app.created_at).getTime();
      if (ageMs > 15 * 60 * 1000) {
        return jsonResponse({ skipped: true, reason: "stale" }, 200);
      }

      const kindLabel = app.application_type === "renewal" ? "Renewal" : "New Membership";
      const subject = `[MCC ${kindLabel}] ${app.full_name} — ${app.membership_tier} ($${app.dues_amount_cad} CAD)`;
      const html = `
        <h2>Online Membership ${escapeHtml(kindLabel)}</h2>
        <p><strong>Applicant:</strong> ${escapeHtml(app.full_name)} (${escapeHtml(app.email)})</p>
        <p><strong>Tier &amp; Dues:</strong> ${escapeHtml(app.membership_tier)} — $${escapeHtml(String(app.dues_amount_cad))} CAD</p>
        ${app.household_names ? `<p><strong>Household Members:</strong> ${escapeHtml(app.household_names)}</p>` : ""}
        ${app.existing_username ? `<p><strong>Portal Username:</strong> @${escapeHtml(app.existing_username)}</p>` : ""}
        <p><strong>Payment Method:</strong> ${escapeHtml(app.payment_method)}${app.payment_reference ? ` · Ref: ${escapeHtml(app.payment_reference)}` : ""}</p>
        <p><strong>Newsletter Delivery:</strong> ${escapeHtml(app.delivery_preference)}</p>
        ${app.phone ? `<p><strong>Phone:</strong> ${escapeHtml(app.phone)}</p>` : ""}
        ${app.city_province ? `<p><strong>Location:</strong> ${escapeHtml(app.city_province)}</p>` : ""}
        ${app.notes ? `<p style="white-space:pre-line"><strong>Notes:</strong> ${escapeHtml(app.notes)}</p>` : ""}
        <p>Review and record dues in Admin Portal → Applications.</p>
      `;
      const text = `Online Membership ${kindLabel}\nApplicant: ${app.full_name} (${app.email})\nTier: ${app.membership_tier} ($${app.dues_amount_cad} CAD)\nPayment: ${app.payment_method}${app.payment_reference ? ` (Ref: ${app.payment_reference})` : ""}\nDelivery: ${app.delivery_preference}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: "new_membership_application",
        to: settings.admin_alert_email,
        subject,
        html,
        text,
      });

      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 6. BULLETIN MODERATION DECISION -> MEMBER
    // =========================================================================
    if (action === "bulletin_decision") {
      const caller = await getCallerAuth();
      if (!caller.role || !["admin", "editor"].includes(caller.role)) {
        return jsonResponse({ error: "Forbidden: administrator or editor privileges required." }, 403);
      }
      if (!settings.notify_member_on_bulletin_decision) {
        return jsonResponse({ skipped: true }, 200);
      }

      const postId = Number(payload?.postId);
      if (!Number.isInteger(postId)) {
        return jsonResponse({ error: "Invalid postId." }, 400);
      }

      const { data: post } = await supabaseAdmin
        .from("bulletin_posts")
        .select("*")
        .eq("id", postId)
        .maybeSingle();

      if (!post) return jsonResponse({ error: "Post not found." }, 404);

      const { data: author } = await supabaseAdmin
        .from("member_profiles")
        .select("contact_email, display_name")
        .eq("user_id", post.author_id)
        .maybeSingle();

      if (!author?.contact_email || !EMAIL_RE.test(author.contact_email)) {
        return jsonResponse({ skipped: true, reason: "no_member_email" }, 200);
      }

      const approved = post.status === "approved";
      const subject = approved
        ? `Your MCC Bulletin Post Is Now Live: "${post.title}"`
        : `Update on Your MCC Bulletin Post: "${post.title}"`;
      const expiryStr = post.expires_at
        ? new Date(post.expires_at).toLocaleDateString("en-CA", {
            year: "numeric",
            month: "short",
            day: "numeric",
          })
        : null;

      const html = approved
        ? `<p>Hi ${escapeHtml(author.display_name)},</p><p>Your Manitoba Coin Club Community Bulletin Board post <strong>“${escapeHtml(post.title)}”</strong> has been approved and is now live in the Members Area${expiryStr ? ` through <strong>${escapeHtml(expiryStr)}</strong>` : ""}.</p>${post.moderation_notes ? `<p><strong>Executive Note:</strong> ${escapeHtml(post.moderation_notes)}</p>` : ""}`
        : `<p>Hi ${escapeHtml(author.display_name)},</p><p>Your Community Bulletin Board submission <strong>“${escapeHtml(post.title)}”</strong> was not approved for publication at this time.</p>${post.moderation_notes ? `<p><strong>Executive Note:</strong> ${escapeHtml(post.moderation_notes)}</p>` : ""}`;

      const text = approved
        ? `Hi ${author.display_name}, your MCC Bulletin Board post "${post.title}" has been approved and is now live in the Members Area${expiryStr ? ` through ${expiryStr}` : ""}.`
        : `Hi ${author.display_name}, your MCC Bulletin Board submission "${post.title}" was not approved.${post.moderation_notes ? ` Note: ${post.moderation_notes}` : ""}`;

      const result = await deliverEmail(supabaseAdmin, {
        eventType: approved ? "bulletin_approved" : "bulletin_rejected",
        to: author.contact_email,
        subject,
        html,
        text,
      });

      return jsonResponse({ success: true, result }, 200);
    }

    // =========================================================================
    // 7. DECEMBER / ANNUAL RENEWAL REMINDERS (ADMIN/TREASURER OR CRON SECRET)
    // =========================================================================
    if (action === "send_renewal_reminders") {
      const cronHeader = req.headers.get("x-renewal-cron-secret")?.trim() || "";
      const expectedCronSecret = Deno.env.get("RENEWAL_CRON_SECRET")?.trim() || "";
      const authorizedByCron = Boolean(expectedCronSecret && cronHeader === expectedCronSecret);
      let callerInfo: { userId: string | null; username: string; role: string } = {
        userId: null,
        username: "scheduled_cron",
        role: "system",
      };

      if (!authorizedByCron) {
        const caller = await getCallerAuth();
        if (!caller.role || !["admin", "treasurer"].includes(caller.role)) {
          return jsonResponse({ error: "Forbidden: administrator or treasurer privileges required." }, 403);
        }
        callerInfo = { userId: caller.userId, username: caller.username, role: caller.role };
      } else if (!settings.enable_dec_renewal_reminders) {
        return jsonResponse({ skipped: true, reason: "disabled_in_settings" }, 200);
      }

      const { year: wpgYear, month: wpgMonth } = getWinnipegDateParts();
      const defaultTargetYear = wpgMonth >= 11 ? wpgYear + 1 : wpgYear;
      const requestedYear =
        typeof payload?.targetYear === "number" &&
        payload.targetYear >= 1954 &&
        payload.targetYear <= 2150
          ? payload.targetYear
          : defaultTargetYear;

      const [adminsRes, activeMembersRes] = await Promise.all([
        supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .in("role", ["admin", "treasurer", "librarian", "editor"]),
        supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, display_name, contact_email, dues_paid_through_year, dues_exempt")
          .eq("status", "active")
          .eq("dues_exempt", false),
      ]);

      const adminIds = new Set((adminsRes.data ?? []).map((r) => r.user_id));
      const targets = (activeMembersRes.data ?? []).filter(
        (m) =>
          !adminIds.has(m.user_id) &&
          (m.dues_paid_through_year ?? 0) < requestedYear &&
          typeof m.contact_email === "string" &&
          EMAIL_RE.test(m.contact_email)
      );

      let sent = 0;
      let queued = 0;
      let failed = 0;

      for (const m of targets) {
        const subject = `Manitoba Coin Club — ${requestedYear} Annual Membership Renewal Reminder`;
        const html = `
          <p>Hello ${escapeHtml(m.display_name)},</p>
          <p>This is a friendly reminder from the <strong>Manitoba Coin Club, Incorporated</strong> that <strong>${requestedYear} annual membership dues</strong> are due before <strong>January 1, ${requestedYear}</strong>.</p>
          <p>Member portal accounts without ${requestedYear} dues recorded are automatically paused on January 1 (Winnipeg time) until renewal dues are received. Renewing keeps uninterrupted access to <em>Bison Tales</em>, the Club Reference Library, and the Community Bulletin Board.</p>
          <p><strong>Annual Dues:</strong> Youth $5 · Regular $15 · Family $20 · Corporate $25 (CAD)</p>
          <p><strong>How to Renew:</strong> Send an Interac e-Transfer to <strong>treasurer@manitobacoinclub.org</strong> (please include your name or username <code>@${escapeHtml(m.username)}</code> in the memo) or pay at our next monthly meeting at the Winnipeg Royal Canadian Mint.</p>
          <p>Thank you for being part of the Manitoba Coin Club!</p>
        `;
        const text = `Hello ${m.display_name},\n\nFriendly reminder from Manitoba Coin Club Inc. that ${requestedYear} annual membership dues are due before January 1, ${requestedYear}. Accounts without ${requestedYear} dues recorded are automatically paused on Jan 1 until renewal is recorded.\n\nAnnual Dues: Youth $5, Regular $15, Family $20, Corporate $25 (CAD).\nRenew via Interac e-Transfer to treasurer@manitobacoinclub.org (include @${m.username} in the memo) or at the next monthly meeting.`;

        const res = await deliverEmail(supabaseAdmin, {
          eventType: `renewal_reminder_${requestedYear}`,
          to: m.contact_email!,
          subject,
          html,
          text,
        });
        if (res.status === "sent") sent += 1;
        else if (res.status === "queued_no_provider") queued += 1;
        else failed += 1;
      }

      await writeAuditLog(
        supabaseAdmin,
        callerInfo.userId,
        callerInfo.username,
        callerInfo.role,
        "send_renewal_reminders",
        "email",
        `${requestedYear} renewal reminders`,
        { attempted: targets.length, sent, queued, failed }
      );

      return jsonResponse(
        {
          success: true,
          targetYear: requestedYear,
          attempted: targets.length,
          sent,
          queued,
          failed,
          providerConfigured,
        },
        200
      );
    }

    // =========================================================================
    // 8. ONE-CLICK MEMBER EMAIL BROADCAST (#3)
    // =========================================================================
    if (action === "send_broadcast") {
      const caller = await getCallerAuth();
      if (!caller.role || !["admin", "treasurer", "editor"].includes(caller.role)) {
        return jsonResponse({ error: "Forbidden: officer privileges required." }, 403);
      }

      const subject = typeof payload?.subject === "string" ? payload.subject.trim() : "";
      const body = typeof payload?.body === "string" ? payload.body.trim() : "";
      const audience = payload?.audience === "test_self" ? "test_self" : "active_members";
      const templateType =
        typeof payload?.templateType === "string" ? payload.templateType.trim().slice(0, 40) : "custom";

      if (subject.length < 3 || subject.length > 180) {
        return jsonResponse({ error: "Broadcast subject must be between 3 and 180 characters." }, 400);
      }
      if (body.length < 10 || body.length > 5000) {
        return jsonResponse({ error: "Broadcast message must be between 10 and 5000 characters." }, 400);
      }

      const membersUrl = `${getSiteBaseUrl()}/members`;
      const safeMembersUrl = escapeHtml(membersUrl);
      const htmlBody = `
        <h2 style="margin:0 0 12px 0;color:#102136;font-size:20px;">${escapeHtml(subject)}</h2>
        <div style="white-space:pre-line;color:#1c2733;font-size:15px;line-height:1.65;">${escapeHtml(body)}</div>
        <p style="margin-top:20px;">
          <a href="${safeMembersUrl}" style="display:inline-block;padding:10px 18px;background:#102136;color:#ffffff;text-decoration:none;font-weight:700;border-radius:6px;font-size:14px;">
            Open Members Area
          </a>
        </p>
      `.trim();
      const textBody = `${subject}\n\n${body}\n\nMembers Area: ${membersUrl}`;
      const optOutHtml = `<p style="margin-top:14px;font-size:12px;color:#5c6a79;">You received this club announcement because you are opted in to Manitoba Coin Club member broadcasts. You can unsubscribe anytime in <a href="${safeMembersUrl}" style="color:#6b4c14;">Members Area → Account Settings</a>.</p>`;
      const optOutText = `\n\nTo opt out of club email broadcasts, visit Members Area → Account Settings (${membersUrl}).`;

      let recipientList: string[] = [];
      if (audience === "test_self") {
        const target =
          caller.contactEmail && EMAIL_RE.test(caller.contactEmail)
            ? caller.contactEmail
            : settings.admin_alert_email;
        if (!target || !EMAIL_RE.test(target)) {
          return jsonResponse({ error: "No valid email address found for your preview." }, 400);
        }
        recipientList = [target];
      } else {
        const { data: rows, error: rowsErr } = await supabaseAdmin
          .from("member_profiles")
          .select("contact_email")
          .eq("status", "active")
          .eq("email_broadcast_opt_in", true);

        if (rowsErr) {
          return jsonResponse({ error: rowsErr.message }, 500);
        }

        const seen = new Set<string>();
        for (const row of rows ?? []) {
          const email = typeof row.contact_email === "string" ? row.contact_email.trim().toLowerCase() : "";
          if (email && EMAIL_RE.test(email) && !seen.has(email)) {
            seen.add(email);
            recipientList.push(email);
          }
        }
      }

      let sent = 0;
      let queued = 0;
      let failed = 0;

      for (let i = 0; i < recipientList.length; i++) {
        if (recipientList.length > 5 && i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        const res = await deliverEmail(supabaseAdmin, {
          eventType: audience === "test_self" ? "club_broadcast_preview" : "club_broadcast",
          to: recipientList[i],
          subject: audience === "test_self" ? `[Preview] ${subject}` : subject,
          html: htmlBody,
          text: textBody,
          extraFooterHtml: optOutHtml,
          extraFooterText: optOutText,
        });
        if (res.status === "sent") sent += 1;
        else if (res.status === "queued_no_provider") queued += 1;
        else failed += 1;
      }

      if (audience === "active_members") {
        await writeAuditLog(
          supabaseAdmin,
          caller.userId,
          caller.username,
          caller.role,
          "send_broadcast",
          "email",
          subject,
          { template: templateType, attempted: recipientList.length, sent, queued, failed }
        );
      }

      return jsonResponse(
        {
          success: true,
          audience,
          attempted: recipientList.length,
          sent,
          queued,
          failed,
          providerConfigured,
        },
        200
      );
    }

    return jsonResponse({ error: "Unsupported email action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
