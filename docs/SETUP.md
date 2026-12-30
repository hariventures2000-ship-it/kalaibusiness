# Setting up Supabase, Google sign-in, and Vercel

Do the parts in order. Plan for about an hour. You need a Supabase account, a Google account, and your existing Vercel account.

Write down these addresses first. You will use them several times.

| Name in this guide | Example |
| --- | --- |
| `SITE` | `https://kalaibusiness.vercel.app` |
| `ADMIN` | `https://admin.kalaibusiness.com` (set up in part 8) |
| `DRIVER` | `https://driver.kalaibusiness.com`, or the Vercel address of the driver portal until the domain is ready |
| `PROJECT` | the code in your Supabase address, `https://PROJECT.supabase.co` |

## 1. Create the Supabase project

1. Sign in at <https://supabase.com/dashboard> and choose **New project**.
2. Name it `kalai-agency`. Choose the region **South Asia (Mumbai)** so it is close to your customers.
3. Create a strong database password and keep it in a password manager. The websites do not use it.
4. Wait until the project is ready.

A free project is paused after about a week without activity. Use a paid plan once real customers depend on it.

## 2. Create the database

Choose **one** of the two ways below, and use the same way for later updates.

### Way A: Supabase CLI (recommended)

Run these in a terminal opened in the project folder. `PROJECT` is your project reference, the part before `.supabase.co` in your project URL.

```
npx supabase login
npx supabase link --project-ref PROJECT
npx supabase db push
```

- `login` opens your browser to sign in to Supabase.
- `link` asks for your **database password** (Project Settings > Database). Type it into the terminal. Never put it in a file or in this project. If you have forgotten it, choose **Reset database password** on that page.
- `db push` lists the migration files that have not run yet and asks you to confirm. It runs them in order and records which ones ran, so running it again later only adds new files.

Then do checks 4 and 5 at the end of Way B.

### Way B: SQL Editor

1. Open **SQL Editor** and choose **New query**.
2. Open each file below on your computer, copy everything, paste it, and press **Run**. Keep this order and run each file once:
   1. `supabase/migrations/20261213000100_core.sql`
   2. `supabase/migrations/20261213000200_travel.sql`
   3. `supabase/migrations/20261213000300_security.sql`
   4. `supabase/migrations/20261217000100_google_profile.sql`
   5. `supabase/migrations/20261218000100_booking_states.sql`
   6. `supabase/migrations/20261218000200_travel_platform.sql`
   7. `supabase/migrations/20261219000100_operation_states.sql`
   8. `supabase/migrations/20261219000200_operations.sql`
   9. `supabase/migrations/20261220000100_single_owner.sql`
  10. `supabase/migrations/20261226000100_eco_store.sql`
  11. `supabase/migrations/20261227000100_live_tracking.sql`
  12. `supabase/migrations/20261230000100_two_owners.sql`

   If you already ran some of them earlier, run only the ones after those. Run each in its own query, and let one finish before the next: files 5 and 7 add new states that 6 and 8 use.
   Files 7 and 8 only add things. They keep every existing record; drivers that were active stay active and approved.
   File 9 leaves one administrative account, the owner. Any account with the old `ADMIN` role becomes an ordinary `CUSTOMER`, and the `admin_profiles` table (administrator permissions) is removed. Bookings, customers, drivers, vehicles, payments and enquiries are kept. Run it before you deploy the owner portal.
   File 12 allows a second owner account (see part 7). It changes no existing data.
3. Each one should finish with "Success". If one fails, stop and fix the error before running the next.
4. Open **Table Editor**. You should see tables such as `bookings`, `vehicles`, and `profiles`.
5. Open **Storage**. You should see `media` (public), `avatars` (private), and `driver-documents` (private).

Never turn off Row Level Security on a table, even to fix a problem. It is what keeps customers from seeing each other's records.

`supabase/seed.sql` adds invented vehicles for trying things out. Do not run it on the live project.

## 3. Copy the keys

Open **Project Settings > API Keys**. The project address is under **Project Settings > Data API**.

| Setting | Value | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://PROJECT.supabase.co` | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the **publishable** key, `sb_publishable_...` (older projects: the **anon** key) | No |
| `SUPABASE_SERVICE_ROLE_KEY` | a **secret** key (or the older **service_role** key) | **Yes** |

The last key ignores every database rule. Put it only in `.env.local` and in Vercel. Never send it in chat or email, commit it, or give it a name that starts with `NEXT_PUBLIC_`.

## 4. Set up sign-in and email

### Addresses

Open **Authentication > URL Configuration**.

1. **Site URL**: `SITE`
2. **Redirect URLs**: add all of these.
   - `SITE/auth/callback**`
   - `ADMIN/auth/callback**`
   - `http://localhost:3000/auth/callback**`
   - `http://localhost:3001/auth/callback**`
   - `DRIVER/auth/callback**`
   - `http://localhost:3002/auth/callback**`

### Passwords

Open **Authentication > Sign In / Providers > Email**.

1. Keep **Confirm email** on.
2. Turn on **Secure password change**.
3. Set the minimum password length to **10**, with letters and digits.
4. Turn on leaked password protection if your plan includes it.

### Sending email

Supabase's built-in sender is only for testing: it sends very few messages, and only to members of your Supabase team. Customers will not receive confirmation emails until you do this.

1. Open **Authentication > Emails > SMTP Settings** and turn on custom SMTP.
2. Enter the details from your email provider. For Gmail: host `smtp.gmail.com`, port `465`, your Gmail address, and an **App Password** (Google Account > Security > 2-Step Verification > App passwords), not your normal password.

### Email links

Open **Authentication > Emails > Templates**. In each template, replace only the link address. Driver invitations **do not work** without the first change. The other two let people open the link on a different device.

| Template | Link address |
| --- | --- |
| Invite user | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite` |
| Confirm sign up | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email` |
| Reset password | `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery` |

For example, the invitation link becomes:

```html
<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Accept the invitation</a>
```

### Limits

Open **Authentication > Rate Limits**. Sign-ins reach Supabase from the website's server, so many customers can share one address. If people see "Too many attempts" while you have normal traffic, raise the sign-up and sign-in limits. The websites also limit attempts for each visitor and account themselves.

## 5. Turn on Google sign-in

### In Google Cloud Console

1. Open <https://console.cloud.google.com>, choose the project list at the top, then **New project**. Name it `Kalai Agency` and select it.
2. Open **Google Auth Platform** (older screens say **APIs & Services > OAuth consent screen**) and choose **Get started**.
3. Enter the app name `Kalai Agency` and your support email. For the audience choose **External**. Add your contact email and finish.
4. Under **Branding**, add your home page (`SITE`), privacy policy (`SITE/en/privacy-policy`), and terms (`SITE/en/terms`). Add `supabase.co` under authorised domains.
5. Under **Data Access**, use only `openid`, `userinfo.email`, and `userinfo.profile`. These need no Google review.
6. Under **Clients**, choose **Create client**, then **Web application**.
   - **Authorised JavaScript origins**: `SITE` and `http://localhost:3000`
   - **Authorised redirect URIs**: `https://PROJECT.supabase.co/auth/v1/callback`
     This is the Supabase address, not your website's. A wrong value here causes `redirect_uri_mismatch`.
7. Copy the **Client ID** and **Client secret**.
8. Under **Audience**, choose **Publish app**. Until then only the test users you list can sign in.

### In Supabase

1. Open **Authentication > Sign In / Providers > Google** and turn it on.
2. Paste the Client ID and Client secret, then save.

The Google secret is stored only in Supabase. The websites do not need `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET`.

Google's screen shows `PROJECT.supabase.co`. Showing your own domain there needs Supabase's paid custom domain option.

## 6. Try it on your computer

1. Copy `.env.example` to `.env.local`, `admin/.env.example` to `admin/.env.local`, and `driver/.env.example` to `driver/.env.local`.
2. Fill in the keys from part 3. Keep the `localhost` addresses.
3. Open three terminals in the project folder:

   ```bash
   # Terminal 1: public website, http://localhost:3000
   npm install
   npm run dev
   ```

   ```bash
   # Terminal 2: owner portal, http://localhost:3001
   cd admin
   npm install
   npm run dev
   ```

   ```bash
   # Terminal 3: driver portal, http://localhost:3002
   cd driver
   npm install
   npm run dev
   ```

4. Check the connection. In the project folder, run:

   ```bash
   npm run check:supabase
   ```

   It reads `.env.local` without printing any key, then checks the project, sign-in settings, every table and storage bucket, and the security rules. It also signs in with a temporary test account and deletes it afterwards.
   Each line ends with one of: **Connected**, **OK**, **Enabled**, **Authentication Working**, **Configuration Required**, **Database Schema Missing**, **Permission Denied**, or **Authentication Failed**.
   The message under a failed line says what to fix. Continue when it ends with "Everything is connected."

## 7. Create the owner account

`SUPER_ADMIN` is the only administrative role. Up to two accounts can hold it, usually the business owner and the developer who looks after the platform. Both have exactly the same access. There are no other administrators, no invitations and no page that can create one.

1. The person signs in once with **Continue with Google** (on the website or the owner portal), or chooses **Register** on the website and confirms the email. The owner portal refuses them at this point; that is expected.
2. In the Supabase **SQL Editor**, run this with their email address:

   ```sql
   select private.add_owner('person@example.com');
   ```

3. They sign in on the owner portal.

Other commands, also for the SQL Editor:

```sql
select * from private.owner_accounts();             -- who the owners are
select private.remove_owner('person@example.com');  -- back to an ordinary customer account
```

These commands run only in the SQL Editor, which needs your Supabase login. Running `add_owner` again for the same person changes nothing. The database refuses a third owner, refuses to remove the last owner, refuses the owner role from anywhere except `add_owner`, and still rejects the old `ADMIN` role. Every change is listed in the audit trail. Customers and drivers who try to sign in to the portal are refused, and the attempt is listed in the **Security Centre**.

To hand the business to a different account, add the new owner first, then remove the old one.

## 8. Put it online with Vercel

The three websites are three Vercel projects that use the same GitHub repository and the same Supabase project.

### Public website (your existing project)

1. Open the project, then **Settings > Environment Variables**, and add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from part 3 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from part 3 |
   | `SUPABASE_SERVICE_ROLE_KEY` | from part 3, marked **Sensitive** |
   | `NEXT_PUBLIC_SITE_URL` | `SITE` |
   | `NEXT_PUBLIC_ADMIN_URL` | `ADMIN` |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO_EMAIL` | mail server for enquiry and booking emails |
   | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | optional, see part 8a; secrets marked **Sensitive** |
   | `GOOGLE_MAPS_API_KEY` | optional, see part 8b, marked **Sensitive** |
   | `CRON_SECRET` | see part 8d, marked **Sensitive** |

2. Merge the upgrade into `main`. Vercel then builds it.

### Owner portal (its own project)

1. Choose **Add New > Project** and import the same repository.
2. Set **Root Directory** to `admin`. This step is essential.
3. Name it, for example `kalai-admin`. The name decides the `ADMIN` address.
4. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ADMIN_URL`, and `NEXT_PUBLIC_DRIVER_URL` (`DRIVER`: driver invitations link there), then deploy. For refunds of online payments, also add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
5. **Settings > Domains**: add `admin.kalaibusiness.com`. At your domain provider, create the record Vercel shows, normally a **CNAME** named `admin` pointing to `cname.vercel-dns.com`. Wait until Vercel shows the domain as valid.
6. Set `NEXT_PUBLIC_ADMIN_URL` to `https://admin.kalaibusiness.com` in all three projects, add `https://admin.kalaibusiness.com/auth/callback**` to the Redirect URLs (part 4), and redeploy.
7. If the address differs from your plan, correct `NEXT_PUBLIC_ADMIN_URL` in both projects and the redirect address in part 4.

### Driver portal (new project)

1. Choose **Add New > Project** and import the same repository again.
2. Set **Root Directory** to `driver`. This step is essential.
3. Name it, for example `kalai-driver`.
4. Add these variables, then deploy:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from part 3, the same project |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from part 3 |
   | `SUPABASE_SERVICE_ROLE_KEY` | optional, marked **Sensitive**. Used only to share rate-limit counts between servers; every driver action runs as the driver |
   | `NEXT_PUBLIC_DRIVER_URL` | `DRIVER` |
   | `NEXT_PUBLIC_ADMIN_URL` | `ADMIN` |
   | `NEXT_PUBLIC_SITE_URL` | `SITE` |

5. **Settings > Domains**: add `driver.kalaibusiness.com`. At your domain provider, create the record Vercel shows, normally a **CNAME** named `driver` pointing to `cname.vercel-dns.com`. Wait until Vercel shows the domain as valid.
6. In Supabase, add `https://driver.kalaibusiness.com/auth/callback**` to the Redirect URLs (part 4), and set `NEXT_PUBLIC_DRIVER_URL` to the same address in the admin and driver projects. Redeploy both.

Drivers cannot register. The owner adds the driver, uploads and approves the licence, makes them **Active**, and presses **Send invitation**; the driver opens the email, chooses a password, and signs in at `DRIVER`. Google sign-in also works there for the invited email address. Anyone else who signs in sees "No access".

Values that start with `NEXT_PUBLIC_` are fixed when the site is built. **Redeploy after changing one.**

## 8a. Online payments with Razorpay (optional)

Until this is done, customers can still book with "Pay later" or cash; the online option is hidden.

1. Create a Razorpay account and stay in **Test mode** first.
2. **Account & Settings > API Keys**: generate a key. Put the Key Id in `RAZORPAY_KEY_ID` and the secret in `RAZORPAY_KEY_SECRET`, in `.env.local`, `admin/.env.local`, and both Vercel projects. The secret is shown once; never share it.
3. **Webhooks > Add new webhook**:
   - URL: `SITE/api/webhooks/razorpay` (the public website, not the admin).
   - Secret: make up a long random value and put it in `RAZORPAY_WEBHOOK_SECRET` (public website only).
   - Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
4. In the owner portal, **System Settings**, tick **Accept online payments**.
5. Test with Razorpay's test cards and UPI ids. A booking is marked paid only after the server has checked Razorpay's signature and asked Razorpay for the payment. Check that **Financial Management** shows it, then try a refund from the booking's page.
6. Only when everything works, switch Razorpay to **Live mode**, generate live keys, and replace the test values.

Online payment is offered right after booking only when the fare is fully worked out by the server and the route was measured by Google Maps. Otherwise the customer can pay once you confirm the booking or sets the final fare.

## 8b. Address search and road distances with Google Maps (optional)

Without this, customers type addresses and an approximate distance, and you confirm the price.

1. In Google Cloud Console (the same project as Google sign-in is fine), turn on billing, then enable **Places API (New)**, **Routes API**, and **Maps Static API**.
2. **APIs & Services > Credentials > Create credentials > API key**.
3. Edit the key: under **API restrictions** choose those three APIs only. Leave application restrictions at **None** (the key is used from the server, never in the browser).
4. **Quotas**: set a daily limit for each API so a mistake cannot run up a bill.
5. Put the key in `GOOGLE_MAPS_API_KEY` in `.env.local` and in the public website's Vercel project, marked **Sensitive**.

Live tracking itself needs no key: the driver's phone sends its position, and the customer sees it on a map image (with the key) or as a Google Maps link (without it).

## 8c. Travel settings

In the owner portal: tax rate and name (0 to leave tax out) and the cancellation fee are under **Pricing Management**; trip types, airport transfers, cash, online payments and booking notice are under **System Settings**. Customers are notified inside their account; email, SMS and WhatsApp alerts are not connected.

## 8d. Trip reminders

The public website sends each customer and driver one reminder for trips in the next 24 hours, every morning at 8:00 India time (`vercel.json`).

1. Make up a long random value (at least 32 characters) and add it as `CRON_SECRET` in the public website's Vercel project, marked **Sensitive**. Vercel sends it with each scheduled call; without it the reminder address refuses every request.
2. Redeploy. **Settings > Cron Jobs** then lists `/api/cron/reminders`.

Reminders appear in the customer's and driver's notifications. Phone push messages, SMS and email reminders are not connected.

## 9. Add your real details

In the owner portal:

1. **Website Management**: phone, WhatsApp, email, address, hours and social pages.
2. **Vehicle Management**: your real fleet with photos and prices. Booking opens when the first vehicle is active.
3. **Driver Management**: details, licence, and documents. Approve the licence document, set the status to **Active**, then send the invitation.
4. **Product Management** and **Service Management**: what Eco Plates, Construction and Travels offer. Construction projects are under Services; customers see one only after you tick **Show to customers**.
5. **System Settings**: booking notice, cash, trip types offered, payment policy (full, advance, or after confirmation), and how often drivers' phones report their position.

## 10. Check before announcing it

- [ ] Register with an email address outside your team. The email arrives and its link signs you in.
- [ ] Sign in with Google.
- [ ] Reset a password.
- [ ] Book a vehicle as a customer, then confirm it and assign a driver in the owner portal.
- [ ] Add a driver, approve their licence, make them Active, and invite them. They sign in at `DRIVER` and see only their own trips.
- [ ] As the driver, accept a trip, share location on a phone, and complete it. The customer sees each step.
- [ ] Open the driver portal with a customer account. It says "No access".
- [ ] Try to sign in to the owner portal with a customer account and a driver account. Both are refused.
- [ ] Send an enquiry. It appears in the owner portal and in your inbox. Send a quotation from it and accept it as the customer.

## Your own domain later

Once you own `kalaibusiness.com`:

1. In Vercel, open **Settings > Domains**. Add `kalaibusiness.com` to the public project, `admin.kalaibusiness.com` to the admin project, and `driver.kalaibusiness.com` to the driver project, and create the DNS records Vercel shows.
2. Change `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ADMIN_URL` and `NEXT_PUBLIC_DRIVER_URL` in all three projects, then redeploy all three.
3. Update the Site URL and Redirect URLs in Supabase (part 4).
4. Update the origins and branding links in Google (part 5). The redirect URI stays the same.

## If something goes wrong

| What you see | What to check |
| --- | --- |
| "We couldn't set up your account" after Google | The new-user trigger is missing: run the files in part 2, then `npm run check:supabase`. |
| "Accounts aren't available yet" or "not connected to the database" | The Supabase settings are missing, or the site was not redeployed after adding them. |
| "Google sign-in isn't switched on yet" | Turn on the Google provider in Supabase (part 5). |
| `redirect_uri_mismatch` from Google | The redirect URI in Google must be `https://PROJECT.supabase.co/auth/v1/callback`. |
| A link opens the home page without signing in | Add the address with `/auth/callback**` to Redirect URLs. |
| No emails arrive | Set up custom SMTP, then look at **Logs > Auth** in Supabase. |
| An invitation link says it has expired | Change the **Invite user** template. If it is already changed, use **Forgot password?** on that site. |
| "Invitations aren't set up" | `SUPABASE_SERVICE_ROLE_KEY` is missing in the admin project. |
| The admin project shows the public website | Its Root Directory is not `admin`. |
| The driver project shows the public website | Its Root Directory is not `driver`. |
| A driver sees "No access" | The driver record has no linked account: press **Send invitation** on the driver's page in the owner portal. |
| A driver sees no trips | The driver is not **Active**, or no trip is assigned yet. Check the status on the driver's page. |
| The owner portal says "The database needs an update" | Run the newest file in `supabase/migrations` in the SQL Editor (part 2). |
| The owner portal shows "No customer bookings yet" | No customer has booked yet. Customers can book only when a vehicle is Active, open to online booking, and has pricing. |
| A function such as `driver_self` or `booking_status_counts` is missing | Run migration files 7 and 8 (part 2). |
