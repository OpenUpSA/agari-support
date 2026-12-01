/*
 * AGARI support form configuration.
 *
 * `endpoint` is the submission route served by server.js in the same origin
 * (POST, multipart/form-data). An empty string re-enables local preview mode,
 * where a completed form is only rendered and downloaded as JSON.
 * The endpoint receives multipart/form-data and should return JSON containing
 * an optional `request_id` and optional `status_url`.
 */
window.AGARI_SUPPORT_CONFIG = {
  endpoint: "/api/support/requests",
  maxFiles: 3,
  maxFileSizeMb: 10,
  allowedFileTypes: [
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/plain",
    "text/csv",
    "application/json",
  ],
};
