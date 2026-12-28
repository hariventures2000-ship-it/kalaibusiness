import "server-only";
import { getAccount } from "@/lib/auth";

/** Who is signed in, as the construction pages need it: to show the account and fill in the quotation form. */
export type ConstructionPerson = { name: string; email: string; phone: string };

export async function getConstructionPerson(): Promise<ConstructionPerson | null> {
  const account = await getAccount();
  if (account?.profile.status !== "active") return null;
  const { full_name, email, phone } = account.profile;
  return { name: full_name, email: email ?? "", phone: phone ?? "" };
}

/** Kalai Business: the dashboard for someone signed in, the home page for everyone else. */
export const businessHome = (signedIn: boolean) => (signedIn ? "/dashboard" : "/");
