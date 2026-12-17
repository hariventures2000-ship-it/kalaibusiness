# Setting up Supabase, Google sign-in, and Vercel

Do the parts in order. Plan for about an hour. You need a Supabase account, a Google account, and your existing Vercel account.

Write down these addresses first. You will use them several times.

| Name in this guide | Example |
| --- | --- |
| `SITE` | `https://kalaibusiness.vercel.app` |
| `ADMIN` | `https://kalai-admin.vercel.app` (you create this in part 6) |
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
- `db push` lists the four migration files and asks you to confirm. It runs them in order and records which ones ran, so running it again later only adds new files.

Then do checks 4 and 5 at the end of Way B.

### Way B: SQL Editor

1. Open **SQL Editor** and choose **New query**.
2. Open each file below on your computer, copy everything, paste it, and press **Run**. Keep this order and run each file once:
   1. `supabase/migrations/20261213000100_core.sql`
   2. `supabase/migrations/20261213000200_travel.sql`
   3. `supabase/migrations/20261213000300_security.sql`
   4. `supabase/migrations/20261217000100_google_profile.sql`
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
2. **Redirect URLs**: add all four.
   - `SITE/auth/callback**`
   - `ADMIN/auth/callback**`
   - `http://localhost:3000/auth/callback**`
   - `http://localhost:3001/auth/callback**`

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

Open **Authentication > Emails > Templates**. In each template, replace only the link address. Administrator and driver invitations **do not work** without the first change. The other two let people open the link on a different device.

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

1. Copy `.env.example` to `.env.local` and `admin/.env.example` to `admin/.env.local`.
2. Fill in the keys from part 3. Keep the `localhost` addresses.
3. Open two terminals in the project folder:

   ```bash
   # Terminal 1: public website, http://localhost:3000
   npm install
   npm run dev
   ```

   ```bash
   # Terminal 2: admin website, http://localhost:3001
   cd admin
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

## 7. Create the first super admin

1. On the public website, choose **Register**, then confirm the email.
2. In the Supabase **SQL Editor**, run this with that email address:

   ```sql
   select private.make_first_super_admin('person@example.com');
   ```

3. Sign in on the admin website. You can now invite other administrators under **Admin Management**.

This works only once. Nobody can become an administrator or driver by registering.

## 8. Put it online with Vercel

The two websites are two Vercel projects that use the same GitHub repository.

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

2. Merge the upgrade into `main`. Vercel then builds it.

### Admin website (new project)

1. Choose **Add New > Project** and import the same repository.
2. Set **Root Directory** to `admin`. This step is essential.
3. Name it, for example `kalai-admin`. The name decides the `ADMIN` address.
4. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_ADMIN_URL`, then deploy.
5. If the address differs from your plan, correct `NEXT_PUBLIC_ADMIN_URL` in both projects and the redirect address in part 4.

Values that start with `NEXT_PUBLIC_` are fixed when the site is built. **Redeploy after changing one.**

## 9. Add your real details

In the admin website:

1. **Settings**: phone, WhatsApp, email, address, hours, booking notice, and cash.
2. **Vehicles**: your real fleet with photos and prices. Booking opens when the first vehicle is active.
3. **Drivers**: details, licence, and documents, then send each driver an invitation.
4. **Kalai Travels / Eco Plates / Construction**: the products and services you offer.

## 10. Check before announcing it

- [ ] Register with an email address outside your team. The email arrives and its link signs you in.
- [ ] Sign in with Google.
- [ ] Reset a password.
- [ ] Book a vehicle as a customer, then confirm it and assign a driver in the admin website.
- [ ] Invite a driver. They see only their own trips.
- [ ] Open the admin website with a customer account. It says "No access".
- [ ] Send an enquiry. It appears in the admin website and in your inbox.

## Your own domain later

Once you own `kalaibusiness.com`:

1. In Vercel, open **Settings > Domains**. Add `kalaibusiness.com` to the public project and `admin.kalaibusiness.com` to the admin project, and create the DNS records Vercel shows.
2. Change `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_ADMIN_URL` in both projects, then redeploy both.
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
| An invitation link says it has expired | Change the **Invite user** template. If it is already changed, use **Forgot password?** on the admin website. |
| "Invitations aren't set up" | `SUPABASE_SERVICE_ROLE_KEY` is missing in the admin project. |
| The admin project shows the public website | Its Root Directory is not `admin`. |
