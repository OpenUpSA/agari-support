# AGARI support form

A responsive, accessible support-ticket form for the AGARI pathogen genomic data
platform. It follows the visual language of the AGARI staging site and is based
on contract requirement D3.6: technical support must be routed through an
ASLM-managed helpdesk or support channel.

## Files

- `index.html` — form, help content and page structure
- `styles.css` — responsive AGARI visual treatment
- `app.js` — validation, attachment handling, preview and submission
- `config.js` — helpdesk endpoint and upload limits
- `assets/` — AGARI and Africa CDC brand assets used by the staging site

## Current behaviour

The form deliberately runs in **local preview mode** until the ASLM helpdesk
endpoint is confirmed. A completed request can be reviewed and downloaded as
JSON, but no request is sent and no ticket reference is invented. The primary
call to action still reads **Submit support request**, so preview behaviour does
not leak into the end-user interface.

Set the endpoint in `config.js` to switch to live submission:

```js
window.AGARI_SUPPORT_CONFIG = {
  endpoint: "/api/support/requests",
  // ...
};
```

The endpoint receives `multipart/form-data`. A successful response should return
JSON; both values are optional:

```json
{
  "request_id": "AGARI-2026-00042",
  "status_url": "/support/AGARI-2026-00042"
}
```

## Fields captured

The form supports the support-register fields in the AGARI handover
documentation:

- requester and institution details
- affected function or support area
- request summary and description
- affected users and urgency
- time the problem started and expected outcome
- optional screenshots or logs
- acknowledgement that sensitive data was removed
- channel, form version and client submission time for support-record evidence

The server should add these helpdesk-managed fields when the request is
received: date received, ASLM owner, OpenUp escalation contact, action taken,
status, resolution date, escalation and outcome.

## Settings still to confirm with ASLM

Do not fill these with invented values:

- production support endpoint or mailbox
- ASLM service-desk owner
- OpenUp technical escalation contact
- support hours
- critical-incident process and expected response times
- authentication and CSRF policy for the submission endpoint
- retention period and evidence location for tickets and attachments

## Data protection

The form warns users not to submit patient data, genomic sequence records,
passwords or access tokens. The production endpoint should enforce file-type
and file-size limits server-side, scan uploads, restrict access to support
staff, and retain request evidence according to the agreed ASLM/OpenUp policy.

## Deployment

Runs at <https://support.agari.openup.org.za> (Helm release `agari-support`,
namespace `production-v2`). Settings are in
`agari-stack/values/production-v2-support.yaml`.

### Deploying to production

1. Push to `main`, then build and push the image (no CI yet):

   ```sh
   H=$(git rev-parse --short HEAD)
   docker build -t ghcr.io/openupsa/agari-support:v2-$H .
   docker push ghcr.io/openupsa/agari-support:v2-$H
   ```

2. Set `image.tag` to `v2-<hash>` in `agari-stack/values/production-v2-support.yaml`
   and push agari-stack.
3. On the controller (`ssh ubuntu@k8s-controller.sanbi.ac.za`):

   ```sh
   cd ~/agari-stack && git pull -q
   helm upgrade agari-support charts/agari-support -n production-v2 \
     -f values/production-v2-support.yaml --wait
   ```

4. Check: `curl -s https://support.agari.openup.org.za/healthz`.

Roll back with `helm -n production-v2 rollback agari-support`.
