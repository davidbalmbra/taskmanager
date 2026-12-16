import { Aurora } from "@/components/motion";
import { NotFoundView } from "@/components/not-found-view";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main>
      <Aurora />
      <NotFoundView />
    </main>
  );
}
