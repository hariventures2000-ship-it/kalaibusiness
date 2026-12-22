// Checks the connection to your Supabase project without printing any key.
//   npm run check:supabase
// Reads .env.local. Creates one temporary test account to prove sign-in and the security
// rules work, then deletes it. Nothing else is written.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "businesses", "profiles", "user_roles", "projects", "project_images", "business_services", "customer_enquiries", "testimonials",
  "notifications", "company_settings", "social_links", "activity_logs", "vehicle_categories", "vehicles", "vehicle_images",
  "vehicle_pricing", "vehicle_availability", "drivers", "driver_profiles", "bookings", "booking_passengers",
  "booking_assignments", "booking_status_history", "payments",
];
const BUCKETS = ["media", "avatars", "driver-documents"];

const results = [];
const report = (area, status, detail = "") => {
  results.push({ area, status });
  const mark = /Connected|Working|Ready|OK|Enabled/.test(status) ? "✔" : "✘";
  console.log(`${mark} ${area.padEnd(22)} ${status}${detail ? `\n    ${detail}` : ""}`);
};
const isSecret = (key) => {
  if (key.startsWith("sb_secret_")) return true;
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "service_role";
  } catch {
    return false;
  }
};
const missingTable = (error) => ["42P01", "PGRST205", "PGRST106"].includes(error?.code) || /does not exist|schema cache/i.test(error?.message ?? "");
const done = () => {
  const failed = results.filter(({ status }) => !/Connected|Working|Ready|OK|Enabled/.test(status));
  console.log(failed.length ? `\n${failed.length} item(s) need attention. See docs/SETUP.md.` : "\nEverything is connected.");
  process.exit(failed.length ? 1 : 0);
};

// ---------------------------------------------------------------- settings
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const publicKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
const secretKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
console.log("Kalai Agency: Supabase connection check\n");

const problems = [];
if (!url) problems.push("NEXT_PUBLIC_SUPABASE_URL is empty.");
else if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)) problems.push("NEXT_PUBLIC_SUPABASE_URL should look like https://abcdefgh.supabase.co (no path).");
if (!publicKey) problems.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is empty.");
else if (isSecret(publicKey)) problems.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key, and rotate the secret key in Supabase now.");
if (!secretKey) problems.push("SUPABASE_SERVICE_ROLE_KEY is empty (needed for invitations, guest enquiries, and this check).");
else if (!isSecret(secretKey)) problems.push("SUPABASE_SERVICE_ROLE_KEY is not a secret key. Copy the secret (or service_role) key.");
for (const [name, value] of Object.entries(process.env)) {
  if (name.startsWith("NEXT_PUBLIC_") && value && name !== "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" && name !== "NEXT_PUBLIC_SUPABASE_ANON_KEY" && isSecret(value.trim())) {
    problems.push(`${name} holds a SECRET key. Anything named NEXT_PUBLIC_ is sent to every visitor.`);
  }
}
if (problems.length) {
  report("Settings", "Configuration Required", problems.join("\n    "));
  done();
}
report("Settings", "OK", `Project ${new URL(url).hostname}; keys present (values not shown).`);

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const visitor = createClient(url, publicKey, options);
const service = createClient(url, secretKey, options);

// ---------------------------------------------------------------- reachability and auth settings
let settings;
try {
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publicKey }, signal: AbortSignal.timeout(10000) });
  if (response.status === 401 || response.status === 403) {
    report("Connection", "Permission Denied", "The project rejected the publishable key. Copy it again from Project Settings > API Keys.");
    done();
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  settings = await response.json();
  report("Connection", "Connected");
} catch (error) {
  report("Connection", "Configuration Required", `Could not reach the project (${error.message}). Check the URL, and that the project is not paused.`);
  done();
}
report("Email sign-in", settings.external?.email === false ? "Configuration Required" : "Enabled",
  settings.external?.email === false ? "Turn on Authentication > Sign In / Providers > Email." : "");
report("Google sign-in", settings.external?.google ? "Enabled" : "Configuration Required",
  settings.external?.google ? "" : "Turn on Authentication > Sign In / Providers > Google and paste the Google client ID and secret (docs/SETUP.md, part 5).");
if (settings.mailer_autoconfirm) console.log("    Note: \"Confirm email\" is off. Turn it on so addresses are verified.");

// ---------------------------------------------------------------- schema
const missing = [];
for (const table of TABLES) {
  // A plain read, not a HEAD request: a missing table answers HEAD with an empty 404 and no error.
  const { error } = await service.from(table).select("*").limit(1);
  if (error) {
    if (missingTable(error)) missing.push(table);
    else if (error.code === "42501" || /permission|JWT|apikey/i.test(error.message)) {
      report("Database", "Permission Denied", `The secret key was refused (${error.code ?? error.message}). Copy SUPABASE_SERVICE_ROLE_KEY again.`);
      done();
    } else missing.push(`${table} (${error.code ?? error.message})`);
  }
}
const { error: columnError } = await service.from("profiles").select("avatar_url").limit(1);
if (!missing.includes("profiles") && columnError) missing.push("profiles.avatar_url (run 20261217000100_google_profile.sql)");
const { error: functionError } = await visitor.rpc("vehicle_catalog");
if (functionError && !/permission|NOT_ALLOWED/i.test(functionError.message)) missing.push(`function vehicle_catalog (${functionError.code})`);
const { data: buckets, error: bucketError } = await service.storage.listBuckets();
const bucketNames = (buckets ?? []).map(({ id }) => id);
for (const bucket of BUCKETS) if (bucketError || !bucketNames.includes(bucket)) missing.push(`storage bucket ${bucket}`);
if (missing.length) report("Database", "Database Schema Missing", `Missing: ${missing.join(", ")}.\n    Run the files in supabase/migrations in order (docs/SETUP.md, part 2).`);
else report("Database", "OK", `${TABLES.length} tables, ${BUCKETS.length} storage buckets, and functions found.`);

// ---------------------------------------------------------------- security rules and a real sign-in
if (missing.length) done();
const { count: profileCount } = await service.from("profiles").select("id", { count: "exact", head: true });
const { data: leakedProfiles, error: leakError } = await visitor.from("profiles").select("id").limit(1);
// Either an empty answer or a refusal is right; any row means profiles are exposed.
const exposed = leakError ? 0 : (leakedProfiles ?? []).length;
report("Signed-out access", exposed === 0 ? "OK" : "Permission Denied",
  exposed === 0 ? `Visitors cannot read profiles (${profileCount ?? "?"} stored).` : "Signed-out visitors can read profiles. Re-run 20261213000300_security.sql and never turn RLS off.");

const email = `connection-check-${randomBytes(4).toString("hex")}@example.com`;
const password = `${randomBytes(18).toString("base64url")}aA1!`;
let testUser = null;
try {
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Connection Check", role: "SUPER_ADMIN" } });
  if (created.error) throw new Error(`could not create a test account (${created.error.code ?? created.error.message})`);
  testUser = created.data.user;

  const [{ data: profile }, { data: role }] = await Promise.all([
    service.from("profiles").select("id, full_name").eq("id", testUser.id).maybeSingle(),
    service.from("user_roles").select("role").eq("user_id", testUser.id).maybeSingle(),
  ]);
  if (!profile) throw new Error("no profile was created. The new-user trigger from 20261213000100_core.sql is missing.");
  if (role?.role !== "CUSTOMER") throw new Error(`new accounts got the role ${role?.role ?? "none"} instead of CUSTOMER.`);

  const person = createClient(url, publicKey, options);
  const signedIn = await person.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw new Error(`password sign-in failed (${signedIn.error.code ?? signedIn.error.message})`);
  report("Authentication", "Authentication Working", "A test account signed in, received a CUSTOMER role, and got a profile.");

  const own = await person.from("profiles").select("id");
  const saved = await person.from("profiles").update({ preferred_language: "ta" }).eq("id", testUser.id).select("preferred_language").maybeSingle();
  await person.from("user_roles").update({ role: "SUPER_ADMIN" }).eq("user_id", testUser.id);
  const { data: after } = await service.from("user_roles").select("role").eq("user_id", testUser.id).maybeSingle();
  const others = await person.from("bookings").select("id").neq("customer_id", testUser.id).limit(1);
  const checks = [
    [own.data?.length === 1, "reads only its own profile"],
    [saved.data?.preferred_language === "ta", "can save its own profile"],
    [after?.role === "CUSTOMER", "cannot make itself an administrator"],
    [!others.error && others.data.length === 0, "cannot see other customers' bookings"],
  ];
  const failedChecks = checks.filter(([ok]) => !ok).map(([, name]) => name);
  report("Security rules", failedChecks.length ? "Permission Denied" : "OK",
    failedChecks.length ? `Failed: ${failedChecks.join("; ")}.` : checks.map(([, name]) => name).join("; ") + ".");
  await person.auth.signOut();
} catch (error) {
  report("Authentication", "Authentication Failed", error.message);
} finally {
  if (testUser) {
    const { error } = await service.auth.admin.deleteUser(testUser.id);
    if (error) console.log(`    Could not delete the test account ${email}. Delete it under Authentication > Users.`);
  }
}
done();
