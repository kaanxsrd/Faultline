import { redirect } from "next/navigation";
import { memberships } from "@/lib/access";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Sends people to their first organization, or to set one up. */
export default async function Dashboard() {
  const session = await requireSession("/dashboard");
  const [first] = await memberships(session.user.id);
  redirect(first ? `/${first.org.slug}` : "/onboarding");
}
