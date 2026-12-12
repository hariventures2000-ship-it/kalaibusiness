# Kalai Agency website

Next.js (App Router), TypeScript, Tailwind CSS, Motion, and Lenis.

```bash
npm install
npm run dev        # development, http://localhost:3000
npm run build      # production build
npm start          # run the production build
npm run lint && npm run typecheck
```

## Before launch

1. **Company details**: fill in `src/data/company.ts` (phone, WhatsApp, email, address, hours, social links).
   Until then the site shows "to be added". The map and directions appear once an address or coordinates are set;
   coordinates are the most precise.
2. **Enquiry emails**: copy `.env.example` to `.env.local` (or set the same variables with your host) and fill in the
   `SMTP_*` and `CONTACT_TO_EMAIL` values. Until then the form tells visitors their message was not sent.
3. **Site address**: set `NEXT_PUBLIC_SITE_URL` before building. It is used for SEO links and the sitemap.
4. **Services**: confirm the service lists in `src/data/businesses.ts` with each division. They are drafts.
5. **Photos**: images in `src/assets/images` are stock photos from Unsplash. Replace them with your own work.
6. **Reviews**: add genuine reviews to `src/data/testimonials.ts`. The labelled samples then disappear.
7. **Legal pages**: have the privacy policy and terms reviewed for your business and location.

## Structure

- `src/app`: routes, metadata, and the `/api/contact` endpoint
- `src/components`: page sections; `ui/` holds shared pieces and `business/` the division pages
- `src/data`: all editable content
- `src/lib`: enquiry validation, email, rate limiting, and SEO helpers
- `src/proxy.ts`: per-request Content-Security-Policy

## Security notes

- Strict CSP with a fresh nonce per request, so pages are rendered per request instead of cached as static files.
- The enquiry API checks origin, size, and every field, limits each visitor to 5 enquiries in 10 minutes, and ignores
  duplicates. The limit is kept in memory, per server instance; serverless hosts with many instances need a shared store.
- The rate limit trusts the last `X-Forwarded-For` address, so run the site behind your host's proxy, not directly exposed.
- Serve the site over HTTPS only.
