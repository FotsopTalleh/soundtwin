import { requireUser } from "@/lib/auth";
import { Onboarding } from "@/components/Onboarding";

export default async function OnboardingPage() {
  const user = await requireUser();
  return <Onboarding verified={user.verified} email={user.email} />;
}
