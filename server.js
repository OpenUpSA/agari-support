/*
 * AGARI support form server.
 *
 * Serves the static form (index.html, styles.css, app.js, config.js, assets/)
 * and implements the submission endpoint the form posts to:
 *
 *   POST /api/support/requests   multipart/form-data -> {"request_id": "AGARI-2026-00042"}
 *
 * Mail is sent the same way the platform sends it (see
 * agari-platform/config/settings/base.py), so one SendGrid key behaves
 * identically in both charts:
 *
 *   SENDGRID_API_KEY set  -> SendGrid's SMTP relay
 *                            (smtp.sendgrid.net:587, username "apikey")
 *   otherwise             -> the EMAIL_* SMTP relay (agari-mailpit:1025 in the
 *                            local stack, a real relay elsewhere)
 *   neither               -> the message is printed to the log, exactly like
 *                            Django's console backend
 *
 * The key arrives as SENDGRID_API_KEY from the chart's Secret. Never put a
 * real key in this repository - see .env.example and the chart's values.
 */
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import busboy from "busboy";
import nodemailer from "nodemailer";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

// Keep in step with config.js (maxFiles, maxFileSizeMb, allowedFileTypes).
const MAX_FILES = 3;
const MAX_FILE_MB = 10;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const MAX_FIELDS = 40;
const MAX_FIELD_BYTES = 64 * 1024;
const ALLOWED_FILE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/json",
]);

// --- configuration ----------------------------------------------------------
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || "";
const EMAIL_HOST = process.env.EMAIL_HOST || "";
const EMAIL_PORT = Number(process.env.EMAIL_PORT || 1025);
const EMAIL_HOST_USER = process.env.EMAIL_HOST_USER || "";
const EMAIL_HOST_PASSWORD = process.env.EMAIL_HOST_PASSWORD || "";
const EMAIL_USE_TLS = /^(1|true|yes)$/i.test(process.env.EMAIL_USE_TLS || "");
const EMAIL_USE_SSL = /^(1|true|yes)$/i.test(process.env.EMAIL_USE_SSL || "");
const DEFAULT_FROM =
  process.env.DEFAULT_FROM_EMAIL || "no-reply@agari.localhost";
const SUPPORT_TO = process.env.SUPPORT_TO || "agari-support@agari.localhost";

/** "sendgrid" | "smtp" | "console" - what actually happens to a request. */
function mailMode() {
  if (SENDGRID_API_KEY) return "sendgrid";
  if (EMAIL_HOST) return "smtp";
  return "console";
}

/** The relay for this process; null means console backend (log only). */
function mailTransport() {
  if (SENDGRID_API_KEY) {
    // Identical to the platform: SendGrid's SMTP relay, password = the key.
    return nodemailer.createTransport({
      host: "smtp.sendgrid.net",
      port: 587,
      secure: false,
      auth: { user: "apikey", pass: SENDGRID_API_KEY },
    });
  }
  if (EMAIL_HOST) {
    return nodemailer.createTransport({
      host: EMAIL_HOST,
      port: EMAIL_PORT,
      secure: EMAIL_USE_SSL,
      auth: EMAIL_HOST_USER
        ? { user: EMAIL_HOST_USER, pass: EMAIL_HOST_PASSWORD }
        : undefined,
      tls: EMAIL_USE_TLS && !EMAIL_USE_SSL ? { requireTLS: true } : undefined,
    });
  }
  return null;
}

// --- the helpdesk e-mail -----------------------------------------------------
const FIELD_LABELS = {
  full_name: "Requester",
  email: "Work email",
  organisation: "Organisation",
  country: "Country",
  role: "Role",
  account_email: "Affected account",
  category: "Support area",
  affected_users: "Affected users",
  summary: "Summary",
  description: "Description",
  steps: "Steps to reproduce",
  started_at: "Started at",
  expected_outcome: "Expected outcome",
  urgency: "Urgency",
  privacy_acknowledged: "Sensitive data removed",
  submitted_at: "Submitted at",
  form_version: "Form version",
  channel: "Channel",
  source: "Source",
};

function newRequestId() {
  const year = new Date().getUTCFullYear();
  const seq = String(crypto.randomInt(0, 100000)).padStart(5, "0");
  return `AGARI-${year}-${seq}`;
}

function buildMailText(fields, files, requestId) {
  const lines = [
    `AGARI support request ${requestId}`,
    `Received: ${new Date().toISOString()}`,
    "",
  ];
  const known = new Set(Object.keys(FIELD_LABELS));
  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    if (key in fields) lines.push(`${label}: ${fields[key] || "-"}`);
  }
  for (const [key, value] of Object.entries(fields)) {
    if (!known.has(key)) lines.push(`${key}: ${value}`);
  }
  lines.push("");
  if (files.length) {
    lines.push("Attachments:");
    for (const file of files) {
      lines.push(
        `- ${file.filename || "attachment"} (${file.mimeType || "application/octet-stream"}, ${Math.ceil(file.buffer.length / 1024)} KB)`,
      );
    }
  } else {
    lines.push("Attachments: none");
  }
  return lines.join("\n");
}

// --- request helpers --------------------------------------------------------
function sendJson(req, res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    "cache-control": "no-store",
  });
  if (req.method === "HEAD") res.end();
  else res.end(payload);
}

/** Collect the multipart form: text fields, then file parts. */
function readMultipart(req) {
  return new Promise((resolve, reject) => {
    let fields;
    let files;
    let tooLarge = false;
    let bb;
    try {
      fields = {};
      files = [];
      bb = busboy({
        headers: req.headers,
        limits: {
          files: MAX_FILES,
          fileSize: MAX_FILE_BYTES,
          fields: MAX_FIELDS,
          fieldSize: MAX_FIELD_BYTES,
        },
      });
    } catch (err) {
      reject(Object.assign(new Error(err.message), { status: 415 }));
      return;
    }

    const fileParts = [];
    let sawUnknownField = false;

    bb.on("field", (name, value) => {
      fields[String(name)] = String(value);
    });
    bb.on("file", (name, stream, info) => {
      const chunks = [];
      let overflow = false;
      stream.on("data", (chunk) => {
        if (!overflow) chunks.push(chunk);
      });
      stream.on("limit", () => {
        overflow = true;
        tooLarge = true;
      });
      fileParts.push(
        new Promise((res, rej) => {
          stream.on("close", () =>
            res({
              filename: String(info.filename || ""),
              mimeType: String(info.mimeType || ""),
              buffer: Buffer.concat(chunks),
              overflow,
            }),
          );
          stream.on("error", rej);
        }),
      );
      if (name !== "attachments") sawUnknownField = true;
    });
    bb.on("error", (err) =>
      reject(Object.assign(new Error(err.message), { status: 400 })),
    );
    bb.on("close", () => {
      Promise.all(fileParts)
        .then((parts) => resolve({ fields, files: parts, tooLarge, sawUnknownField }))
        .catch((err) =>
          reject(Object.assign(new Error(err.message), { status: 400 })),
        );
    });
    req.on("aborted", () =>
      reject(Object.assign(new Error("request aborted"), { status: 400 })),
    );
    req.pipe(bb);
  });
}

async function handleSupportRequest(req, res) {
  let parsed;
  try {
    parsed = await readMultipart(req);
  } catch (err) {
    const status = err.status || 400;
    return sendJson(req, res, status, {
      error: status === 415
        ? "Send the request as multipart/form-data."
        : "The request could not be read.",
    });
  }

  const { fields, tooLarge } = parsed;
  // An empty <input type="file"> arrives as a nameless, zero-byte part.
  const files = parsed.files.filter(
    (file) => file.buffer.length > 0 || file.filename,
  );
  if (tooLarge || files.some((f) => f.overflow)) {
    return sendJson(req, res, 413, {
      error: `Each attachment must be ${MAX_FILE_MB} MB or less.`,
    });
  }
  if (files.length > MAX_FILES) {
    return sendJson(req, res, 400, {
      error: `Attach at most ${MAX_FILES} files.`,
    });
  }
  for (const file of files) {
    if (file.mimeType && !ALLOWED_FILE_TYPES.has(file.mimeType)) {
      return sendJson(req, res, 400, {
        error: `Unsupported attachment type: ${file.mimeType}.`,
      });
    }
  }
  if (!fields.email || !fields.summary) {
    return sendJson(req, res, 400, {
      error: "A work email and a summary are required.",
    });
  }

  const requestId = newRequestId();
  const text = buildMailText(fields, files, requestId);
  const subject = `[AGARI support][${fields.urgency || "unset"}] ${requestId}: ${fields.summary}`.slice(
    0,
    200,
  );
  const transport = mailTransport();

  if (transport) {
    try {
      await transport.sendMail({
        from: DEFAULT_FROM,
        to: SUPPORT_TO,
        replyTo: fields.email,
        subject,
        text,
        attachments: files.map((file) => ({
          filename: file.filename || "attachment",
          content: file.buffer,
          contentType: file.mimeType || undefined,
        })),
      });
    } catch (err) {
      console.error(`[agari-support] send failed for ${requestId}:`, err.message);
      return sendJson(req, res, 502, {
        error: "The support request could not be sent. Please try again.",
      });
    }
  } else {
    // Console backend: nothing is configured, so print it like Django would.
    console.log(
      `[agari-support] console mail (${requestId}) to=${SUPPORT_TO} subject=${subject}\n${text}`,
    );
  }

  if (transport) {
    console.log(
      `[agari-support] sent ${requestId} via ${mailMode()} (${files.length} attachment(s))`,
    );
  }
  sendJson(req, res, 200, { request_id: requestId });
}

// --- static files -----------------------------------------------------------
const STATIC_FILES = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/styles.css", "styles.css"],
  ["/app.js", "app.js"],
  ["/config.js", "config.js"],
  ["/favicon.ico", "assets/favicon.ico"],
]);
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

async function serveStatic(req, res, pathname) {
  let relative = STATIC_FILES.get(pathname) || null;
  if (!relative && pathname.startsWith("/assets/")) {
    relative = pathname.slice(1); // "assets/..."
  }
  if (!relative) {
    return sendJson(req, res, 404, { error: "Not found." });
  }

  const filePath = path.join(ROOT_DIR, relative);
  if (!filePath.startsWith(path.join(ROOT_DIR, path.sep))) {
    return sendJson(req, res, 403, { error: "Forbidden." });
  }

  try {
    const data = await fs.readFile(filePath);
    res.writeHead(200, {
      "content-type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "content-length": data.length,
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "cache-control": "no-cache",
    });
    if (req.method === "HEAD") res.end();
    else res.end(data);
  } catch {
    sendJson(req, res, 404, { error: "Not found." });
  }
}

// --- server -----------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    return sendJson(req, res, 400, { error: "Bad request." });
  }

  const readable = req.method === "GET" || req.method === "HEAD";

  if (pathname === "/healthz") {
    if (!readable) {
      res.setHeader("allow", "GET, HEAD");
      return sendJson(req, res, 405, { error: "Method not allowed." });
    }
    return sendJson(req, res, 200, { status: "ok", mail: mailMode() });
  }

  if (pathname === "/api/support/requests") {
    if (req.method !== "POST") {
      res.setHeader("allow", "POST");
      return sendJson(req, res, 405, { error: "Method not allowed." });
    }
    return handleSupportRequest(req, res);
  }

  if (readable) return serveStatic(req, res, pathname);

  res.setHeader("allow", "GET, HEAD");
  return sendJson(req, res, 405, { error: "Method not allowed." });
});

server.listen(PORT, () => {
  console.log(
    `[agari-support] listening on :${PORT} (mail: ${mailMode()}${mailMode() === "sendgrid" ? "" : `, support mailbox ${SUPPORT_TO}`})`,
  );
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
