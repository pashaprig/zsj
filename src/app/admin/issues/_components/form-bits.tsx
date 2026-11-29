'use client';

import Link from 'next/link';
import { useFormStatus } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ADMIN_STRINGS } from '../../_lib/strings';

/**
 * Shared pieces of the Issue upload forms (SCR-02, SCR-03, SCR-04): a fieldset that disables every field
 * while sending — so a double click sends once (AC-04, AC-06) — the submit button with its pending text,
 * and the failure alert.
 */

export function PendingFieldset({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <fieldset disabled={pending} className={className}>
      {children}
    </fieldset>
  );
}

export function FormActions({
  label,
  pendingLabel,
  cancelHref,
}: {
  label: string;
  pendingLabel: string;
  cancelHref: string;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="flex gap-3">
      <Button type="submit" disabled={pending}>
        {pending ? pendingLabel : label}
      </Button>
      <Button asChild variant="ghost">
        <Link href={cancelHref}>{ADMIN_STRINGS.form.cancel}</Link>
      </Button>
    </div>
  );
}

export function FailureAlert({ text }: { text: string | null }) {
  return text ? <Alert variant="destructive">{text}</Alert> : null;
}

export function BackToList({ href = '/admin/issues' }: { href?: string }) {
  return (
    <Button asChild variant="link" className="self-start px-0">
      <Link href={href}>{ADMIN_STRINGS.form.back}</Link>
    </Button>
  );
}
