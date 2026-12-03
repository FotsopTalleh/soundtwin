import { requireUser } from "@/lib/auth";
import { Settings } from "@/components/Settings";
import { smtpConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  return <Settings user={user} emailOn={smtpConfigured()} />;
}
