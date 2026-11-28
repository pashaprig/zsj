'use client';

import { useActionState, useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ADMIN_STRINGS } from '../_lib/strings';
import { signInAction } from './actions';
import { INITIAL_SIGN_IN_STATE, type SignInFormState } from './form-state';

const S = ADMIN_STRINGS.signIn;

type ViewProps = {
  state: SignInFormState;
  /** The configuration was unavailable when the page rendered. */
  unavailable: boolean;
  expired: boolean;
  pending: boolean;
  next: string;
  inputRef?: React.Ref<HTMLInputElement>;
};

/** SCR-01 form in one state. At most one Alert: unavailable > paused / pause-started > session-expired. */
export function SignInFormView({ state, unavailable, expired, pending, next, inputRef }: ViewProps) {
  const isUnavailable = unavailable || state.kind === 'unavailable';
  const alert = isUnavailable ? (
    <Alert variant="destructive">{S.unavailable}</Alert>
  ) : state.kind === 'paused' ? (
    <Alert>{S.paused(state.minutesLeft)}</Alert>
  ) : state.kind === 'pause_started' ? (
    <Alert>{S.pauseStarted}</Alert>
  ) : expired && state.kind === 'idle' ? (
    <Alert>{S.sessionExpired}</Alert>
  ) : null;
  const fieldMessage =
    isUnavailable || state.kind === 'paused'
      ? null
      : state.kind === 'empty'
        ? S.empty
        : state.kind === 'wrong' || state.kind === 'pause_started'
          ? S.wrong
          : null;

  return (
    <div className="flex flex-col gap-4">
      {alert}
      <input type="hidden" name="next" value={next} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{S.passwordLabel}</Label>
        <Input
          ref={inputRef}
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          disabled={isUnavailable}
          readOnly={pending}
          aria-invalid={fieldMessage ? true : undefined}
          aria-describedby={fieldMessage ? 'password-message' : undefined}
        />
        {fieldMessage && (
          <p id="password-message" role="alert" className="text-sm text-destructive">
            {fieldMessage}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={isUnavailable || pending}>
        {pending ? S.pending : S.submit}
      </Button>
    </div>
  );
}

function Fields(props: Omit<ViewProps, 'pending'>) {
  const { pending } = useFormStatus();
  return <SignInFormView {...props} pending={pending} />;
}

/** The interactive form: React resets the field after each answer; focus returns to it. */
export function SignInForm({ unavailable, expired, next }: { unavailable: boolean; expired: boolean; next: string }) {
  const [state, formAction] = useActionState(signInAction, INITIAL_SIGN_IN_STATE);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.kind !== 'idle') inputRef.current?.focus();
  }, [state]);
  return (
    <form action={formAction} noValidate>
      <Fields state={state} unavailable={unavailable} expired={expired} next={next} inputRef={inputRef} />
    </form>
  );
}
