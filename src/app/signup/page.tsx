import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export default async function SignupPage() {
  if (await getUser()) redirect("/onboarding");
  return <AuthForm mode="signup" />;
}
