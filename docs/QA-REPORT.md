# AGARI Support Form QA

Date: 2026-11-30  
Scope: static form, validation, preview flow, mock live submission, responsive
layout and keyboard accessibility.

## Result

Pass with fixes. The form is ready for front-end review and integration testing
against the real ASLM helpdesk endpoint.

## Tests completed

| Area | Result | Evidence |
| --- | --- | --- |
| JavaScript syntax | Pass | `node --check` passed for `app.js` and `config.js` |
| Page assets | Pass | AGARI logo, Africa CDC logo and brand strip loaded without 404s |
| Markup structure | Pass | No duplicate IDs or labels pointing to missing fields |
| Required-field validation | Pass | Empty submission showed nine relevant errors and focused the first invalid field |
| Email validation | Pass | Invalid address was blocked with an inline error |
| Description minimum | Pass after fix | Values under 20 characters are now blocked |
| Character counters | Pass | Summary and description counters updated correctly |
| Dropdowns | Pass | All selects selected values; custom arrows remained centred |
| Urgency selection | Pass | Low, medium and high radio states work |
| Privacy acknowledgement | Pass | Required and included in the request payload |
| Preview mode | Pass | Opens the review dialog and explicitly states that no ticket was sent |
| Request download | Pass | Downloaded JSON contained the entered fields and form metadata |
| Attachment selection | Pass | Accepted `.log` file and displayed its name and size |
| Attachment removal | Pass | Removing the selected file cleared the file list |
| Attachment count limit | Pass | Selecting four files blocked submission with an inline error |
| Attachment type rule | Pass | Unsupported `.exe` file was rejected |
| Attachment size rule | Pass | An 11 MB file was rejected against the 10 MB limit |
| Attachment accessibility | Pass after fix | Error is announced, linked to the input and sets `aria-invalid` |
| Keyboard navigation | Pass | Tab moved from full name to work email with a visible focus ring |
| Desktop layout | Pass | 1440 px viewport showed no horizontal overflow |
| Mobile layout | Pass | 390 px viewport showed no horizontal overflow or header overlap |
| Browser console | Pass | No warnings or errors in the tested page |
| Mock live submission | Pass | `multipart/form-data` request returned a reference and showed the success panel |
| New-request reset | Pass | Form reopened empty with errors and selections cleared |

## Fixes made during QA

1. Added an explicit description-length check because browser validation did not
   reliably enforce `minlength` when the value was populated through test automation.
2. Connected attachment errors to the file input for assistive technology and
   exposed the error through an alert region.

## Integration checks still required

These are external dependencies rather than front-end faults:

- connect the real ASLM helpdesk endpoint in `config.js`;
- confirm the server contract for multipart fields and attachment handling;
- confirm CSRF or authentication requirements;
- confirm support ownership, hours and critical-incident escalation;
- test the deployed `/`, `/guides`, `/privacy-policy` and `/terms-of-service` routes.

## Copy note

The visible support flow now uses AGARI branding where requested. The success
state still refers to “ASLM support” and the “ASLM helpdesk” because ASLM owns
the helpdesk process under the contract.
