# Kalai Agency mobile apps

Two Flutter apps on the **same Supabase project, accounts, database and Razorpay integration** as the websites.
No new backend, database, role or table was created.

| Folder | App | Who | Android id |
| --- | --- | --- | --- |
| `owner_customer/` | **Kalai Business** (all three businesses) | Customers and the single owner (SUPER_ADMIN) | `com.kalaibusiness.travels` |
| `driver/` | Kalai Driver | Drivers invited by the owner | `com.kalaibusiness.travels.driver` |
| `packages/kalai_core/` | shared Dart package | config, auth, models, repositories, errors, design system | — |

Riverpod for state, GoRouter for navigation, feature folders in each app, repositories in `kalai_core`.

## Run on a phone (USB)

1. On the phone: **Settings › About phone › tap "Build number" 7 times**, then **Developer options › USB debugging: on**.
2. Connect the USB cable, unlock the phone and tap **Allow** on "Allow USB debugging?".
3. Once, from the project root: `node mobile/tool/make_env.mjs` (writes `mobile/env/dev.json` with public values only; it is git-ignored).
4. Check the phone is seen: `flutter devices`
5. Run:
   ```powershell
   .\mobile\run_travels.ps1     # owner + customer app
   .\mobile\run_driver.ps1      # driver app
   ```
   or by hand: `cd mobile/owner_customer; flutter run --dart-define-from-file=../env/dev.json`

## What each app shows

- **Kalai Travels.** Animated splash, then a native landing page for signed-out visitors. Its text comes from the website's
  Kalai Travels page. Contact details, published services and reviews are read live from `company_settings`,
  `business_services` and `testimonials`, the same tables the website reads. Empty parts are hidden, never filled with samples.
  Sign in, register, Google, forgot password. A small, low-contrast owner icon (landing page top bar, and "Owner" under the
  sign-in form) opens **Owner sign in**.
- **Owner sign in.** It uses the same Supabase sign-in. The app then asks the database for the account's role
  (`user_roles`, which no app can write). Only the existing `SUPER_ADMIN` gets in. Any other account is signed out again and sees
  "Access denied. This account is not authorized to access the owner dashboard." Every owner action is also checked again by
  the database functions (`private.is_super_admin()`), so the hidden button is only a door, not the lock.
- **Kalai Driver.** Animated splash, then a native landing page. It covers what the app does and, before any permission is
  asked, when location is shared, who sees it, and the limits. Then driver sign-in (email and password from the owner's
  invitation, no public sign-up).

## All three businesses (Travels, Eco Plates, Construction)

The customer and owner app covers the whole agency, not only Travels.

**Signed out.** `/welcome` is the agency page ("Three businesses. One vision.", the website's words). It links to the Travels
page (`/welcome/travels`), the Eco Plates shop (`/shop`) and Construction (`/construction`). The shop and the
Construction page can be browsed without an account, as on the website. The cart, checkout, orders and quotation requests
ask the person to sign in first.

**Customer.** Laid out like the website's dashboard: a side menu (☰) with Overview and My bookings, then Kalai Travels,
Kalai Eco Plates and Kalai Construction, then Notifications, Profile, Settings and Help, and Sign out. A bottom bar switches
between Overview, Bookings, Travels, Eco Plates and Construction. The Eco Plates section is the store's home page (hero,
categories, featured products, new arrivals, why us, bulk orders). Construction is its animated home page (hero slider,
services, highlights, strengths, clients, projects, quotation).

| Feature | How it works (reused, not rebuilt) |
| --- | --- |
| Shop: search, categories, sort, product, packs, reviews | `eco_search`, `eco_products`, `eco_product_variants`, `eco_product_images`, `eco_reviews` (RLS public read) |
| Cart and price quote (coupon, pincode, delivery) | `eco_cart_items`, `eco_cart_set`, `eco_cart_quote` |
| Delivery addresses | `eco_addresses` (own rows by RLS) |
| Place order, pay online (Razorpay), cash on delivery | **`POST /api/mobile/eco/{place,pay-start,pay-confirm,pay-failed}`**. These run the website's own checkout code (`src/lib/eco-payments.ts`, moved from `src/actions/eco.ts` without changing it). The Razorpay secret stays on the server. |
| My orders, tracking, cancel, review | `eco_orders`, `eco_order_items`, `eco_order_status_history`, `eco_cancel_order`, `eco_submit_review` |
| Construction page | Text, services and contact details from the website (`src/lib/mnm/content.ts`). Projects come from published `projects` and `project_images` rows. |
| Construction quotation request (3 steps) | **`POST /api/mobile/enquiries`** (`form: "construction"`). It uses the same validation, subject and message as the website form (`src/lib/mnm/construction-enquiry.ts`), saves a `customer_enquiries` row and emails the construction inbox. |
| General enquiry to any business | **`POST /api/mobile/enquiries`**: the same `validateEnquiry` and `sendEnquiryEmail` as the website. |
| My enquiries, accept or decline a quotation | `customer_enquiries` (own rows), `answer_quotation` |

The website's own `/api/contact` and `/api/construction-enquiry` accept same-origin requests only, and its server actions
need the browser cookie. That is why the app has the two small token-checked routes above. Both check the Supabase access
token on the server (`src/lib/mobile-auth.ts`) and never accept a role from the app.

Each section follows the website's dashboard page of the same name: Overview (greeting, four numbers, businesses, recent
bookings, enquiries, latest notifications), My bookings (filters with counts, search, requests), the Kalai Travels workspace
(tabs, five numbers, active trip, recent bookings, vehicles) and the Kalai Eco Plates workspace (orders, addresses, bulk
orders, wishlist, visit store, unpaid-order reminder).

**Drivers.** A driver signs in to Kalai Driver only after the owner links their account. In the owner app, open Menu ›
Drivers and vehicles › Add driver (with the email they use), then **Link app account**. This calls
`POST /api/mobile/drivers/link`, which runs the admin site's own steps: a confirmed existing account (for example one
registered in Kalai Business or with Google) is linked at once; otherwise an invitation email is sent. The role change is
done by `link_driver_account`.

**Owner.** Laid out like the admin website: a side menu grouped by business (travel bookings, live tracking, drivers and
vehicles, customers; Eco Plates orders and stock; enquiries and quotations; reports, notifications, settings). A bottom bar
switches between Overview, Bookings, Live, Eco Plates and Enquiries.

- **Store.** Sales and order counts (`eco_dashboard`). Order list with filters. Each order can be moved to its next status
  (`eco_set_order_status`, the same steps as the admin site), given courier and tracking details (`eco_update_shipment`),
  and the customer can be called. Stock levels and adjustments (`eco_adjust_stock`).
- **Enquiries.** All three businesses, with filters. Reply and set the status, send a quotation (`send_quotation`), and keep
  a private note (`enquiry_notes`).
- **Kept on the admin website:** product, price, image and category editing, coupons, banners, store settings, review
  moderation, and **refunds** (a refund needs the Razorpay secret and is deliberately not moved).

## Phone notifications

Both apps show new rows of `public.notifications` (the same updates the website and the in-app list
show: booking, trip, payment, Eco Plates order and quotation updates) as notifications in the phone's
status bar (`kalai_core/lib/src/services/phone_alerts.dart`). Android 13 and later asks for permission
the first time someone signs in.

How it works: while the app is open, or in the background and still kept alive by Android, it checks
the signed-in account's notifications every 30 seconds. When the app is reopened it shows what arrived
while it was closed. The first check on a phone only notes where the list stands, so old history is not
replayed. The driver app stays alive while on duty (its location service), so drivers get trip alerts
while on duty.

Not covered: a closed or force-stopped app cannot be woken. That needs Firebase Cloud Messaging: a
Firebase project, `google-services.json` in each app, a `device_tokens` table and a server step that
sends a push when `private.notify` writes a row. That is the smallest next step for alerts while the
app is closed. It needs a Firebase project only the owner can create.

## Construction quotations (WhatsApp and email)

As on the construction website, the quotation form saves the request for the owner (`/api/mobile/enquiries`),
then opens WhatsApp to +91 77088 11449 with the quotation written out for the customer to check and send.
Email to support@kalaibusiness.com is offered too. If saving fails, WhatsApp and email are still offered.
The message text is a line-for-line copy of the website's (`kalai_core/lib/src/utils/construction_message.dart`).

## Google sign-in (fixes "Google opens the website")

The driver app also has "Continue with Google". It needs its own Android OAuth client in Google Cloud: package
`com.kalaibusiness.travels.driver` with the same SHA-1. A driver must choose the Google account with the email the owner
invited. Any other Google account reaches the "not a driver account" page, because the role comes from `user_roles`.


**Cause.** The browser flow asks Supabase to return to `com.kalaibusiness.travels://login-callback`. Supabase only returns to
addresses on its Redirect URLs list. For any other address it falls back to the **Site URL**, which is the website. That is
why Google ended on the Vercel login page.

**Fix in the app.** With `GOOGLE_WEB_CLIENT_ID` in `env/dev.json`, the app uses Android's own Google account picker
(`google_sign_in` 7) and gives Google's ID token to Supabase with `signInWithIdToken`. There is no browser and no redirect.
Supabase checks the token and signs in the **same account** the website uses (same email, same user id, same role). Without
the client ID, the app falls back to the browser flow.

`GOOGLE_WEB_CLIENT_ID` is the public ID of the "Web application" OAuth client your Supabase Google provider already uses
(`99283510490-7jk5…apps.googleusercontent.com`, read from Supabase's own Google redirect). It is not a secret.

**One-time setup in Google Cloud Console** (the project that owns that web client). Without it the picker shows "Google
sign-in is not set up for this app yet":

1. APIs & Services › Credentials › Create credentials › OAuth client ID › **Android**.
2. Package name `com.kalaibusiness.travels`. SHA-1: run `keytool -list -v -keystore %USERPROFILE%\.android\debug.keystore -alias androiddebugkey -storepass android`
   (this PC's debug key: `E8:98:44:3F:74:16:A9:F3:68:F2:12:2E:B4:43:3B:43:64:F0:11:73`).
3. Create another Android client with the same package name and the **upload key's SHA-1** (see Release builds). Also add one
   for the **Play App Signing key's SHA-1** (Play Console › Setup › App signing) once the app is on Play.
4. Nothing to change in Supabase: the ID token is issued for the web client it already trusts. No client secret goes in the app.

**Optional, for the browser fallback and email links:** add `com.kalaibusiness.travels://login-callback` to Supabase ›
Authentication › URL Configuration › Redirect URLs. Email confirmation and password reset from the app use it.

The website's Google login is unchanged.

## One-time settings outside the code

| What | Where | Why |
| --- | --- | --- |
| Android OAuth clients (package + SHA-1) | Google Cloud Console › Credentials | Native Google sign-in. See above. |
| Add `com.kalaibusiness.travels://login-callback` | Supabase › Authentication › URL Configuration › Redirect URLs | Email-confirmation and password-reset links return to the app. Not needed for native Google or email/password sign-in. |
| Deploy the website (with `src/app/api/mobile/payments`) | Vercel | Online payment from the app calls `https://www.kalaibusiness.com/api/mobile/payments/*`. Until deployed, "Pay" shows "Online payment is not available". |
| A tile provider for production maps | `MAP_TILE_URL` in `env/*.json` | OpenStreetMap's public tiles are fine for testing but not for heavy production use. |

## Integration report (what the apps reuse)

**Auth.** Supabase Auth with email/password and Google (the website's provider). Sessions are stored by `supabase_flutter`
and refreshed automatically; sign-out ends only this device's session. The role is read from `public.user_roles`
under Row Level Security, never chosen by the app. Sign-up sends no role: `private.handle_new_user()` makes every new
account a CUSTOMER. `SUPER_ADMIN` → owner area, `CUSTOMER` → customer area, `DRIVER` → told to use the driver app.
The driver app admits only `DRIVER`. There is no public driver sign-up; drivers are invited from the admin website.

**Business logic.** Every action calls the existing database functions, which check the caller's role and the
booking's state themselves, so the websites see changes immediately:

- Customer: `vehicle_catalog`, `quote_trip`, `create_booking` (idempotent request id), `cancellation_quote`,
  `cancel_booking`, `request_cancellation`, `booking_contact`, `payment_summary`, `trip_tracking`; own rows of
  `bookings`, `booking_status_history`, `notifications`, `profiles` (allowed columns only).
- Owner: `owner_dashboard`, `tracking_overview`, `confirm_booking`, `reject_booking`, `assign_booking`, `cancel_booking`,
  `decline_cancellation`, `set_final_fare`, `record_cash_payment`, `add_booking_note`, `set_tracking_override`,
  `set_driver_status`, `owner_customers`, `set_customer_status`, `admin_report`; `vehicles.status` (owner RLS).
- Driver: `driver_self`, `driver_trips`, `driver_update_trip`, `driver_decline_trip`, `driver_report_issue`,
  `driver_tracking_state`, `driver_start_duty`, `driver_end_duty`, `driver_report_locations`.

**Payments (the one backend addition).** The website's Razorpay steps were server actions (cookie sessions), which an app
cannot call. They now live in `src/lib/payments.ts`, used by both the unchanged website actions (`src/actions/payment.ts`)
and a new route `src/app/api/mobile/payments/[action]/route.ts` that accepts the app's Supabase access token
(`src/lib/mobile-auth.ts`). Orders are created for the amount the database says is due, signatures are verified with the
secret on the server, Razorpay is asked for the payment, and the existing webhook still records late payments.
The phone only ever receives the public key id and an order id. A paid booking returns `PAYMENT_NOT_DUE`, so paying twice is not possible.

**Tracking.** The driver app uses the existing duty/device/consent model. Android: a foreground location service with a
permanent "on duty" notification. iOS: background location mode with the blue indicator. Readings are queued on the phone
(persisted, de-duplicated, capped, older than 11.5 h dropped) and sent in batches of up to 60 at the interval the server
asks for (10 s on a trip, 45 s on duty by default). The server again rejects duplicates, replays and stale readings.
Customers see only what `trip_tracking` returns for their own booking, in its time window, and never a history.
**Not guaranteed** after a force-stop, a phone shutdown, or when the phone maker's battery saver kills the app
(see https://dontkillmyapp.com); the owner's map then shows the position as stale.

**Tracking providers.** The driver app reads positions through a `LocationSource` interface
(`driver/lib/features/duty/location_source.dart`). Today the only source is `PhoneGpsSource`. Owner and customer screens read
positions from the database (`tracking_overview`, `trip_tracking`), so they do not depend on where a position came from.

**Mappls trackers (future).** The vehicles' Mappls LX15 trackers report to Mappls's servers, not to a phone. Connecting
them would be a server-side job: an Edge Function or scheduled route that calls the Mappls API with the owner's
credentials and records positions next to the phone readings, behind a `source` column. Nothing for it exists yet, because no
Mappls API access or credentials are available. No Mappls endpoint was guessed.

**Maps.** The website uses Google Maps with a server-only key; Mappls/MapmyIndia is not part of this project. The apps draw
an interactive map with `flutter_map` from real server positions only, and open Google Maps for turn-by-turn navigation.

**Secrets.** Only the Supabase URL, the publishable key and the site URL go into a build. The service-role key, Razorpay
secret and Google Maps server key never leave the server. `make_env.mjs` and `AppConfig` refuse a secret key.

## Not done yet (gaps and the smallest safe next step)

| Gap | Why | Suggested addition |
| --- | --- | --- |
| Push notifications (FCM) | No push setup exists in the backend; in-app notifications from `public.notifications` work in both apps (refreshed every 30–60 s). | A `device_push_tokens` table + a database webhook/Edge Function that sends FCM for new `notifications` rows. Needs a Firebase project. |
| Instant updates (Realtime) | No table is in the `supabase_realtime` publication; apps refresh on timers like the website. | `alter publication supabase_realtime add table public.notifications, public.bookings;` (RLS still applies). Not applied. |
| Address search and measured routes in app bookings | Google Places/Routes are called with a server-only key from server actions. Customers type addresses and an optional distance, and staff confirm the price, as on the website without maps. | A token-authenticated `/api/mobile/places` + quote route reusing `src/lib/maps.ts`. |
| Owner edits pickup/destination | No database function allows changing them; bookings are read-only by design. | A `public.update_booking_route()` owner-only function. |
| Creating drivers and vehicles | Driver invitations need the service-role key; vehicle editing (prices, photos) lives on the admin website. | Keep on the admin website, or add owner-only API routes. |
| Customer feedback | Reviews (`testimonials`) are staff-managed; there is no customer review function for travel. | A `submit_trip_review()` function modelled on `eco_submit_review`. |
| ETA | No reliable ETA source without the routes API; the app shows distance to pickup from `trip_tracking`. | Compute ETA server-side with the Routes API. |
| Store and enquiry *sending* before the website is deployed | Placing an order, paying, and sending an enquiry or quotation request use the new `/api/mobile/eco` and `/api/mobile/enquiries` routes. Until the website is deployed, the app shows "The website needs to be updated before this works". Browsing, cart, addresses, viewing orders and enquiries, and all owner screens already work. | Deploy the website (step 1 of the setup). |
| Product editing, refunds, coupons in the app | They need admin forms, image upload and the Razorpay secret. | Keep on the admin website. |
| Tested on real phones | Background tracking and Razorpay checkout need a physical device. | Follow the checklist below. |

## Release builds (Google Play)

Each app has its own application id, launcher name, icon, splash screen and version (`version:` in its `pubspec.yaml`:
raise `+N` for every Play upload).

1. Create an **upload key** once per app, kept outside the repository. Back it up: losing it blocks updates.
   ```powershell
   keytool -genkey -v -keystore $HOME\keys\kalai-travels-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   keytool -genkey -v -keystore $HOME\keys\kalai-driver-upload.jks  -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
2. Write `owner_customer/android/key.properties` (and the same for `driver/` with its own file). It is git-ignored:
   ```properties
   storeFile=C:/Users/<you>/keys/kalai-travels-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```
   Without this file, release builds are signed with the debug key. They install for testing, but Play rejects them.
3. Build the bundles for Play:
   ```powershell
   cd mobile/owner_customer; flutter build appbundle --release --dart-define-from-file=../env/dev.json
   cd mobile/driver;         flutter build appbundle --release --dart-define-from-file=../env/dev.json
   ```
   Output: `build/app/outputs/bundle/release/app-release.aab`. Store icons: `store/icon-512.png` in each app.
4. Add the upload key's SHA-1 (`keytool -list -v -keystore <file> -alias upload`) as an Android OAuth client (Google sign-in).

Icons, splash images and landing photos are generated from the website's own artwork by `node mobile/tool/make_assets.mjs`.

**Play Console declarations to prepare.**
- Data safety (both): email, name, phone; booking details; payment status (card details go to Razorpay, never to the app).
- Kalai Driver: **precise location, collected in the background** while on duty, to share the vehicle's position with the
  owner and the current customer. Play asks for a short video of the in-app disclosure (landing page and the Start-duty consent
  dialog) and of the foreground-service notification. Foreground service type: `location`.
- Privacy policy URL: `https://www.kalaibusiness.com/en/privacy-policy`. Check that it covers driver location sharing.

## Tests

```powershell
cd mobile/packages/kalai_core; flutter analyze; flutter test
cd mobile/owner_customer;      flutter analyze; flutter test
cd mobile/driver;              flutter analyze; flutter test
```
Covered: role parsing (ADMIN gets no access), role-based routing for both apps, the owner sign-in path (a customer
is held on the owner screen to be refused; the owner reaches the dashboard), the landing page rendering signed out, model parsing, error mapping, the location
queue (order, duplicates, batching, offline cap, restart), polyline decoding. The database rules themselves are tested by
`npm run test:db` in the project root.

## Real-phone checklist (before relying on it)

1. Customer: Continue with Google → Android account picker → back in the app, signed in (no browser, no website).
2. Owner icon → sign in with a customer account → "Access denied…" and signed out. Then with the owner account → owner dashboard.
3. Customer: sign up → confirm email → book (pay later) → appears in the owner app and on the admin website.
4. Owner: confirm → assign vehicle + driver → customer sees driver and vehicle.
5. Driver: sign in → Start duty → allow location → owner's live map shows the driver within a minute.
6. Driver: accept → on the way → lock the phone 15 min while moving → owner map keeps updating; customer tracking opens.
7. Airplane mode 5 min while moving, then off → queued positions arrive.
8. Arrived → start → complete → End duty → the notification disappears and no more positions arrive.
9. Online payment with Razorpay test keys (after deploying the website): success, failure, cancel.
