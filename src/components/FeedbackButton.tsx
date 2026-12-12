import { FormEvent, useId, useState } from 'react';
import { IoChatbubbleEllipsesOutline } from 'react-icons/io5';
import {
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_MESSAGE_MIN_LENGTH,
  FeedbackType,
  isFeedbackSignalEnabled,
  normalizeFeedbackMessage,
  submitFeedbackSignal,
} from '../services/coreSignalService';

type SubmitState = 'idle' | 'sending' | 'sent' | 'error';

interface FeedbackButtonProps {
  citySlug: string | null;
}

const FEEDBACK_FAILED_MESSAGE = 'No se pudo enviar la señal anónima de feedback:';

export default function FeedbackButton({ citySlug }: FeedbackButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackType>('idea');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<SubmitState>('idle');
  const panelId = useId();
  const messageId = useId();
  const hintId = useId();

  if (!isFeedbackSignalEnabled()) {
    return null;
  }

  const canSubmit = normalizeFeedbackMessage(message).length >= FEEDBACK_MESSAGE_MIN_LENGTH && state !== 'sending';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setState('sending');
    try {
      const result = await submitFeedbackSignal({
        feedbackType,
        message,
        route: typeof window !== 'undefined' ? window.location.pathname : '/',
        citySlug,
      });

      if (result.ok) {
        setState('sent');
        setMessage('');
        return;
      }

      if (!result.skipped) {
        console.warn(FEEDBACK_FAILED_MESSAGE, result.reason);
      }
      setState('error');
    } catch (error: unknown) {
      console.warn(FEEDBACK_FAILED_MESSAGE, error);
      setState('error');
    }
  };

  const toggle = () => {
    setIsOpen((open) => !open);
    if (state === 'sent' || state === 'error') setState('idle');
  };

  return (
    <div className="mx-auto w-full max-w-md text-left">
      <div className="text-center">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--mty-border)] px-3 py-1.5 text-xs text-[var(--mty-text)] transition-colors hover:bg-[var(--mty-accent-soft)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] sm:text-sm"
        >
          <IoChatbubbleEllipsesOutline aria-hidden="true" className="h-4 w-4" />
          ¿Ideas o fallas?
        </button>
      </div>

      {isOpen && (
        <div id={panelId} className="mt-3 rounded-2xl border border-[var(--mty-border)] p-4">
          {state === 'sent' ? (
            <p role="status" className="text-sm text-[var(--mty-text)]">
              ¡Gracias! Recibimos tu comentario de forma anónima.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <fieldset className="flex gap-4 text-sm text-[var(--mty-text)]">
                <legend className="sr-only">Tipo de comentario</legend>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="feedback-type"
                    value="idea"
                    checked={feedbackType === 'idea'}
                    onChange={() => setFeedbackType('idea')}
                  />
                  Idea
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="feedback-type"
                    value="bug"
                    checked={feedbackType === 'bug'}
                    onChange={() => setFeedbackType('bug')}
                  />
                  Falla
                </label>
              </fieldset>

              <div>
                <label htmlFor={messageId} className="mb-1 block text-sm font-semibold text-[var(--mty-text)]">
                  Cuéntanos
                </label>
                <textarea
                  id={messageId}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={FEEDBACK_MESSAGE_MAX_LENGTH}
                  rows={3}
                  aria-describedby={hintId}
                  className="w-full rounded-xl border border-[var(--mty-border)] bg-transparent p-2 text-sm text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
                />
                <p id={hintId} className="mt-1 text-xs text-[var(--mty-muted-text)]">
                  Es anónimo: no escribas tu nombre, correo ni teléfono. {message.length}/{FEEDBACK_MESSAGE_MAX_LENGTH}
                </p>
              </div>

              {state === 'error' && (
                <p role="alert" className="text-xs text-[var(--mty-text)]">
                  No pudimos enviarlo ahora. Intenta más tarde.
                </p>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-full bg-[var(--mty-accent-soft)] px-4 py-1.5 text-sm font-semibold text-[var(--mty-text)] transition-opacity focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] disabled:opacity-50"
              >
                {state === 'sending' ? 'Enviando…' : 'Enviar'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
