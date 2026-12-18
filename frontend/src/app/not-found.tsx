import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-xl gap-4 px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="text-ink-2">This page does not exist. Halaman ini tidak ada.</p>
      <div>
        <ButtonLink href="/lab?dataset=umkm">Open the lab · Buka lab</ButtonLink>
      </div>
    </div>
  );
}
