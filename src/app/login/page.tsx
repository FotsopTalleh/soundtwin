import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export default async function LoginPage() {
  if (await getUser()) redirect("/matches");
  return <AuthForm mode="login" />;
}
