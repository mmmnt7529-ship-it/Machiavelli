import { NOINDEX } from "@/lib/seo";

export const metadata = NOINDEX;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
