import { redirect } from "next/navigation";

export default function TeamHubRedirectPage() {
  redirect("/admin/installers");
}
