# AGARI Support Form — Developer Handover

**Project:** AGARI  
**Owner:** Sihle Makanya  
**Status:** Front-end prototype complete; helpdesk integration pending  
**Handover date:** 2026-11-30

## 1. Purpose

This package provides a public support-ticket form for the AGARI pathogen
genomic data platform. It is intended to satisfy the support-channel requirement
in contract line D3.6: AGARI users must be able to obtain technical support
through an ASLM-managed helpdesk or support channel.

The form is deliberately usable without an AGARI account. Users who cannot sign
in must still be able to raise a support request.

This delivery contains the front end only. It does not currently create a real
support ticket because the ASLM helpdesk endpoint has not been supplied. Until
that endpoint is configured, a completed form opens a local preview and clearly
states that no ticket has been sent.

## 2. What has been delivered

| File | Purpose |
| --- | --- |
| `index.html` | Complete page and form markup |
| `styles.css` | Responsive AGARI visual treatment |
| `app.js` | Validation, attachments, preview and submission behaviour |
| `config.js` | Helpdesk endpoint and upload configuration |
| `assets/` | AGARI and Africa CDC brand assets |
| `README.md` | Short implementation notes |
| `QA-REPORT.md` | Recorded QA coverage and results |

The form has no framework, package manager or build step. It can be deployed as
static files on the AGARI origin.

## 3. Developer tasks

1. Deploy the files under the agreed support route, recommended as `/support`.
2. Implement or connect the ASLM-managed helpdesk endpoint.
3. Set `endpoint` in `config.js` to that endpoint.
4. Ensure the endpoint creates and stores a ticket for every accepted request.
5. Connect ticket categories and urgency to the helpdesk triage process.
6. Confirm authentication, CSRF and CORS requirements with ASLM and the AGARI
   platform team.
7. Implement server-side file validation, malware scanning and access control.
8. Confirm support ownership, operating hours and the critical-incident route.
9. Run the acceptance tests in section 10 against the real endpoint.
10. Record evidence that the support channel was operational, even if no genuine
    support requests are received.

Do not remove preview mode until the endpoint has been connected and tested.

## 4. Submission endpoint contract

The browser sends:

```http
POST {configured endpoint}
Accept: application/json
Content-Type: multipart/form-data
```

The endpoint must return a successful HTTP status for a stored request. A JSON
response is recommended:

```json
{
  "request_id": "AGARI-2026-00042",
  "status_url": "/support/AGARI-2026-00042"
}
```

`request_id` is displayed to the user. `status_url` is reserved for a future
status-tracking interface and is not currently rendered after submission.

Any non-2xx response is shown to the user as a generic submission failure. If the
server returns field-level errors, the front end currently does not render them;
that can be added if ASLM requires it.

### Duplicate submissions

Add an idempotency key on the server and in the form before production release.
This prevents duplicate tickets if the browser times out after the server has
already created a ticket.

## 5. Request fields

| Field | Required | Current value or format |
| --- | --- | --- |
| `full_name` | Yes | Text |
| `email` | Yes | Work email |
| `organisation` | Yes | Organisation or institution |
| `country` | Yes | Country name |
| `role` | No | Predefined role label |
| `account_email` | No | AGARI account email |
| `category` | Yes | Controlled value listed below |
| `affected_users` | No | Predefined impact label |
| `summary` | Yes | Maximum 120 characters |
| `description` | Yes | 20–3000 characters |
| `steps` | No | Maximum 1500 characters |
| `started_at` | No | Local date and time |
| `expected_outcome` | No | Short text |
| `urgency` | Yes | `low`, `medium` or `high` |
| `attachments` | No | Zero to three uploaded files |
| `privacy_acknowledged` | Yes | Submitted by HTML as `on`; store as boolean |
| `submitted_at` | Yes | Client ISO timestamp; not authoritative |
| `form_version` | Yes | Currently `agari-support-1.0` |
| `channel` | Yes | Currently `web` |
| `source` | Yes | Currently `agari-support-form` |

Controlled category values:

```text
account-access
permissions
submission
metadata-validation
search-download
delivered-functionality
security-privacy
other
```

Urgency is currently defined as:

| Value | User-facing meaning |
| --- | --- |
| `low` | A question or minor inconvenience |
| `medium` | The user cannot complete part of their work |
| `high` | An outage, data risk or security concern |

ASLM must confirm whether these priority definitions align with its triage
model. Do not add response-time promises without approval.

## 6. Helpdesk record to create

The server and helpdesk should add the operational fields required by the AGARI
support register:

- date and time received;
- requester or affected user group;
- affected function;
- issue description;
- ticket owner;
- action taken;
- status (`received`, `in progress`, `resolved` or `closed`);
- resolution date;
- escalation route and outcome.

Use server time as the authoritative received time. The client `submitted_at`
value is useful context but can be manipulated. The helpdesk should generate the
stable request reference.

## 7. Attachments

The browser currently allows:

- up to three files;
- up to 10 MB per file;
- PNG, JPEG, WebP, plain text, log, CSV and JSON files.

These are usability limits, not a security boundary. The server must independently:

- enforce the same limits;
- inspect file signatures rather than trusting extensions;
- scan uploads for malware;
- store files outside the public web root;
- restrict retrieval to authorised support staff;
- apply the agreed retention and deletion policy;
- avoid logging file contents or request bodies.

## 8. Privacy and data protection

The interface explicitly tells users not to submit:

- patient identifiers or other patient data;
- genomic sequence records;
- passwords or authentication tokens.

Preserve those warnings. The server should also reject or quarantine requests
that contain unexpected file types or evidence of sensitive genomic data.

Only the minimum personal information needed to handle the request is collected.
Access to tickets and attachments must be limited to the ASLM support team and
authorised OpenUp escalation contacts.

## 9. Behaviour and copy rules

The following behaviour is intentional:

- the form is public and does not require AGARI sign-in;
- the primary button reads **Submit support request**;
- invalid fields receive inline errors and focus is moved to the first problem;
- the privacy acknowledgement must be checked before submission;
- successful requests replace the form with a confirmation and reference;
- “Raise another request” restores an empty form;
- preview mode never implies that a ticket was created.

Approved user-facing labels include:

- **AGARI Support**
- **AGARI receives the request**
- **AGARI will use this to triage the request**
- **No AGARI sign-in needed**

Do not reintroduce the removed “ASLM-managed support” or “ASLM-managed route”
labels.

The success state still refers to ASLM support and the ASLM helpdesk because ASLM
owns the helpdesk process under the contract. Website branding and service
ownership should remain clearly separated unless a later copy decision says
otherwise.

## 10. Acceptance tests

Before sign-off, test all of the following against the deployed page and real
endpoint:

1. Open `/support` without an AGARI session.
2. Submit an empty form and confirm all required-field errors appear.
3. Enter an invalid email and confirm submission is blocked.
4. Enter a description under 20 characters and confirm submission is blocked.
5. Complete the form with each category and each urgency level.
6. Confirm the privacy acknowledgement is required.
7. Submit a request and confirm ASLM receives it.
8. Confirm the user sees the same request reference stored by the helpdesk.
9. Confirm the ticket owner and triage category are correct.
10. Submit with zero, one and three attachments.
11. Confirm a fourth attachment is rejected.
12. Confirm an unsupported file type is rejected.
13. Confirm an oversized file is rejected.
14. Confirm an infected test file is blocked by malware scanning.
15. Confirm the user-visible failure state appears when the endpoint fails.
16. Confirm retry does not create a duplicate ticket.
17. Confirm account-access requests can be submitted without signing in.
18. Test keyboard-only completion of the form.
19. Test the page at desktop and mobile widths.
20. Confirm no sensitive request data or attachments appear in application logs.
21. Confirm ASLM can record ticket status, action and resolution.
22. Retain screenshot or ticket evidence showing the channel was operational.

The existing front-end test evidence is in `QA-REPORT.md`.

## 11. Local review

From this directory:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`.

With `endpoint` blank, submission produces a review dialog and downloadable JSON
without sending anything. With `endpoint` set, the form performs the live
multipart POST.

## 12. Open decisions before production

- production endpoint or ASLM mailbox;
- ASLM service-desk owner;
- OpenUp technical escalation contact;
- support hours;
- critical-incident process;
- expected response times and prioritisation rules;
- authentication, CSRF and CORS requirements;
- ticket reference format;
- attachment retention and evidence location;
- whether users will receive email confirmation or a ticket-status page;
- final contractual support acceptance criteria with ASLM.

## 13. Definition of done

The handover is complete when the page is deployed on AGARI, the real endpoint
creates a triageable ASLM-managed ticket, attachments are handled securely, the
user sees a valid request reference, and the acceptance tests above pass against
the production integration.

## 14. Source context

- AGARI support and handover requirements:
  [`agari-platform-docs/10-support-and-handover.md`](../agari-platform-docs/10-support-and-handover.md)
- Front-end implementation notes:
  [`README.md`](README.md)
- Recorded QA:
  [`QA-REPORT.md`](QA-REPORT.md)
