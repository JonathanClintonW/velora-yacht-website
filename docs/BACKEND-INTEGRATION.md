# Backend integration

VELORA ships as a static site with no server. Everything that would normally need a backend has an honest client-side equivalent, and inquiries can be connected to any HTTPS endpoint with one environment variable.

## Inquiries

### Demonstration mode (default)

When `NEXT_PUBLIC_INQUIRY_ENDPOINT` is not set:

- Submitted inquiries are stored in the visitor's browser (`localStorage` key `velora:inquiries`, last 30) and listed on the **Saved** page.
- The confirmation says so: *"Saved in demonstration mode … nothing has been sent"*. It offers a pre-filled `mailto:` link as a way to contact the (fictional) team anyway.
- No network request is made.

### Connecting an endpoint

Set the variable at build time:

```bash
NEXT_PUBLIC_INQUIRY_ENDPOINT=https://api.example.com/inquiries npm run build
```

The form then sends a `POST` with `Content-Type: application/json`:

```json
{
  "type": "viewing",
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "phone": "+44 20 7946 0000",
  "yacht": "g60",
  "date": "2027-05-14",
  "guests": "",
  "destination": "",
  "message": "We would like to see the G60 in Monaco.",
  "consent": true,
  "reference": "VEL-M4X2K1-8F3A",
  "submittedAt": "2027-04-02T09:12:44.512Z",
  "source": "velora-web"
}
```

| Field | Values |
| --- | --- |
| `type` | `general`, `brochure`, `viewing`, `demonstration`, `charter` |
| `yacht` | `s18`, `c24`, `m32`, `e42`, `g60`, `x85`, or `""` |
| `date` | ISO date. Required for `viewing`, `demonstration` and `charter`. |
| `guests`, `destination` | Charter only |
| `reference` | Generated in the browser and shown to the visitor. Use it to deduplicate. |

The response handling:

- Any **2xx** response counts as success. The visitor sees *"Thank you — your request has been sent"* with the reference, and a copy is kept locally, marked as sent.
- A **non-2xx** response or a network error shows an inline error with the reason, and the form keeps its data.

Requirements for the endpoint:

- **CORS:** allow the site's origin, `POST`, and the `Content-Type` header (the browser sends a preflight `OPTIONS` request).
- **Validation:** validate on the server too. The client rules are in `src/utils/validation.ts`, and you can reuse them in a Node backend.
- **Spam protection:** add your own (a honeypot, rate limiting, Turnstile or reCAPTCHA). The demo has none, because it sends nothing.

### Ready-made targets

| Target | Notes |
| --- | --- |
| Form services (Formspree, Basin, Getform…) | Point the variable at the form's JSON endpoint. |
| Serverless function (Netlify, Vercel, Cloudflare Workers, AWS Lambda) | Receive the JSON and forward it to email or a CRM. |
| CRM webhook (HubSpot, Salesforce, Pipedrive, Zapier/Make) | Map the fields above. `reference` makes a good external ID. |
| Next.js API route | Build with `NEXT_OUTPUT=standalone`, add `app/api/inquiries/route.ts`, and set the variable to `/api/inquiries` on the same origin. Note that the code expects an absolute `https://` URL, so either use the full URL or relax the check in `src/utils/inquiry.ts`. |

## Other features with client-side storage

| Feature | Storage | Backend extension point |
| --- | --- | --- |
| Favourites | `localStorage` `velora:favorites` | `stores/favorites.ts`. Sync to a user account. |
| Saved designs | `localStorage` `velora:configurator` | `stores/configurator.ts`. Each design is also a share URL (`?c=v1.…`), so it can be stored server-side as a short string. |
| Walkthrough progress | `localStorage` `velora:walkthrough` | `stores/walkthrough.ts` |
| Brochure / specification | Generated in the browser as a printable HTML file (`utils/exportSummary.ts`) | Replace it with a server-rendered PDF if needed. |
| Analytics | None. The site has no tracking or third-party scripts. | If you add analytics, update the privacy page (`app/(site)/privacy/page.tsx`). |

## Privacy

The privacy page describes the behaviour above. If you connect an endpoint or add analytics, update it to name the data controller, retention period and processors.
