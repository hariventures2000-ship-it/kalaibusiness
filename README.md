# Kalai Agency

Two websites that share one Supabase database:

- **Public website** (this folder): English and Tamil pages, customer accounts, vehicle booking, enquiries.
- **Admin website** (`admin/`): bookings, vehicles, drivers, customers, enquiries, reviews, reports, and settings. Drivers use it to see their own trips.

Next.js (App Router), TypeScript, Tailwind CSS, next-intl, Supabase.

**New here? Follow [docs/SETUP.md](docs/SETUP.md)** for Supabase, Google sign-in, and Vercel.

## Commands

```bash
npm install && npm run dev               # public website, http://localhost:3000
cd admin && npm install && npm run dev   # admin website, http://localhost:3001
```

Run these in both folders before publishing: `npm run lint`, `npm run typecheck`, `npm run build`.
`npm run test:db` in this folder checks the database rules in a temporary local database.
`npm run check:supabase` checks your real Supabase project using `.env.local` (keys are never printed).

The public pages work without Supabase. Accounts and booking then say they are not available yet.

## Before launch

1. Follow [docs/SETUP.md](docs/SETUP.md), then enter your company details, vehicles, and prices in the admin website.
2. **Photos**: images in `src/assets/images` are stock photos from Unsplash. Replace them with your own work.
3. **Services**: confirm the service lists in `messages/en.json` and `messages/ta.json`. They are drafts.
4. **Tamil**: have a native speaker review `messages/ta.json` and `admin/messages/ta.json`.
5. **Legal pages**: have the privacy policy and terms reviewed for your business and location.

## Structure

- `messages`: all public text, English and Tamil
- `src/app/[locale]`: public pages, sign-in pages, and the customer dashboard
- `src/actions`: server actions for accounts and booking
- `src/lib`: access checks, validation, email, and rate limits
- `supabase/migrations`: database tables, rules, and functions, run in order
- `supabase/tests`: tests for the database rules
- `admin`: the admin website, with its own packages and settings

## Roles

| Role | Can do | How it is given |
| --- | --- | --- |
| Customer | Own bookings, enquiries, and profile | Registering |
| Driver | Own assigned trips | Invited from the admin website |
| Admin | The businesses chosen for them | Invited by a super admin |
| Super admin | Everything | The first by SQL (see the guide), others by invitation |

## Security notes

- The database enforces every permission with Row Level Security. Pages and server actions check again.
- Prices, availability, roles, and booking status are always decided on the server.
- Sessions are kept in httpOnly cookies. The browser never holds a Supabase client or key.
- `SUPABASE_SERVICE_ROLE_KEY` is used only on the server, for guest enquiries, rate limits, and invitations.
- Driver documents are in a private bucket. Links to them work for ten minutes.
- Administrative changes are recorded in Activity Logs with field names only, not values.
- Both sites use a strict Content-Security-Policy with a fresh nonce for each request, so run them over HTTPS.

## Not included yet

- Online payment: needs a payment provider account. Pay later and cash, recorded by staff, work now.
- WhatsApp and push notifications: in-app notifications and email work now.
