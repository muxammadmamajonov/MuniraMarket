'use client';

import { Button } from '@muniramarket/ui';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '@/i18n/context';
import { TEXTAREA } from './ui/classes';
import { Modal } from './ui/modal';

/** The API requires 3-300 characters for a cancellation reason. */
export const REASON_MIN = 3;
export const REASON_MAX = 300;

export interface CancelDialogProps {
  /** Called with the trimmed reason once it is valid. */
  onConfirm: (reason: string) => void;
  onClose: () => void;
  /** A request is in flight: the form is locked and the dialog cannot be dismissed. */
  pending: boolean;
  /** A failure to show next to the form (the order screen behind it is covered). */
  error: string | null;
  /**
   * The control that opened the dialog; focus goes back to it on close. Passed in rather than read
   * from `document.activeElement` because Safari does not focus a button when it is clicked.
   */
  returnFocusTo: HTMLElement | null;
}

/** Asks for the cancellation reason; the field has the focus. Locked while a request is running. */
export function CancelDialog({
  onConfirm,
  onClose,
  pending,
  error,
  returnFocusTo,
}: CancelDialogProps) {
  const { dict } = useI18n();
  const copy = dict.order.cancelDialog;
  const fieldId = useId();
  const errorId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const trimmed = reason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setInvalid(true);
      field.current?.focus();
      return;
    }
    setInvalid(false);
    onConfirm(trimmed);
  };

  return (
    <Modal
      title={copy.title}
      description={copy.description}
      onClose={onClose}
      dismissible={!pending}
      returnFocusTo={returnFocusTo}
      initialFocusRef={field}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <label htmlFor={fieldId} className="font-medium">
          {copy.reasonLabel}
        </label>
        <textarea
          id={fieldId}
          ref={field}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={REASON_MAX}
          rows={4}
          required
          disabled={pending}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          className={TEXTAREA}
        />
        {invalid ? (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {copy.reasonInvalid}
          </p>
        ) : null}
        {error !== null ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {copy.dismiss}
          </Button>
          <Button type="submit" disabled={pending}>
            {copy.confirm}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
