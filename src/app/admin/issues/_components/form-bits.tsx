'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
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
      {pending ? (
        // While sending, leaving would look like a cancel although the server goes on (screens.md SCR-05 pending).
        <Button type="button" variant="ghost" disabled>
          {ADMIN_STRINGS.form.cancel}
        </Button>
      ) : (
        <Button asChild variant="ghost">
          <Link href={cancelHref}>{ADMIN_STRINGS.form.cancel}</Link>
        </Button>
      )}
    </div>
  );
}

/** A refusal or a failure — the answers whose notices take the focus. */
export const shouldFocus = (answer: unknown): boolean =>
  typeof answer === 'object' && answer !== null && 'kind' in answer && answer.kind !== 'ok';

/**
 * Holds a form's notices; when a new answer is a refusal or a failure, focus moves here so a keyboard or
 * screen-reader user lands on what to fix (screens.md SCR-02 validation: «focus moves here»).
 */
export function FocusOnAnswer({ answer, children }: { answer: unknown; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shouldFocus(answer)) ref.current?.focus();
  }, [answer]);
  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col gap-4 outline-none empty:hidden">
      {children}
    </div>
  );
}

export function FailureAlert({ text }: { text: string | null }) {
  return text ? <Alert variant="destructive">{text}</Alert> : null;
}

export function BackToList({ href = '/admin/issues', label }: { href?: string; label?: string }) {
  return (
    <Button asChild variant="link" className="self-start px-0">
      <Link href={href}>{label ?? ADMIN_STRINGS.form.back}</Link>
    </Button>
  );
}
