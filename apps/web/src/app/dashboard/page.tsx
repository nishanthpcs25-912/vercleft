import type { Metadata } from "next";
import DashboardClient from "@/components/DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard | Vercleft",
  description: "Track your production stack and monitor breaking changes and pricing shifts.",
};

export default function DashboardPage() {
  return <DashboardClient />;
}