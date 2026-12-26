import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function DashboardIndex() {
  const session = await getSession();
  if (!session) redirect("/login");
  switch (session.role) {
    case "MANAGER":
      redirect("/dashboard/manager");
    case "ACCOUNTANT":
      redirect("/dashboard/accountant");
    case "RECEPTIONIST":
      redirect("/dashboard/reception");
    case "THERAPIST":
      redirect("/dashboard/therapist");
    default:
      redirect("/login");
  }
}