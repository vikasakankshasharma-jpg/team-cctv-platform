import { CustomerPortalNav } from "@/components/customer/CustomerPortalNav";

export default function CustomerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex-1 flex flex-col bg-[#F7F8FA] dark:bg-[#0B0E14] min-w-0">
      <CustomerPortalNav />
      <div className="flex-1 pb-20 md:pb-8 min-w-0">{children}</div>
    </div>
  );
}
