import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ADMIN_STRINGS } from './_lib/strings';

/** SCR-04 — reached only after a page guard let a valid session through; echoes nothing of the address. */
export default function AdminNotFound() {
  const S = ADMIN_STRINGS.notFound;
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">{S.heading}</h1>
      <p className="text-muted-foreground">{S.text}</p>
      <Button asChild>
        <Link href="/admin">{S.back}</Link>
      </Button>
    </div>
  );
}
