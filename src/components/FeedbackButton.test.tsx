import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const submitFeedbackSignal = vi.fn();
let enabled = true;

vi.mock('../services/coreSignalService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/coreSignalService')>();
  return {
    ...actual,
    isFeedbackSignalEnabled: () => enabled,
    submitFeedbackSignal: (...args: unknown[]) => submitFeedbackSignal(...args),
  };
});

import FeedbackButton from './FeedbackButton';

describe('FeedbackButton', () => {
  beforeEach(() => {
    enabled = true;
    submitFeedbackSignal.mockReset();
  });

  it('renders nothing when the flag is off', () => {
    enabled = false;
    const { container } = render(<FeedbackButton citySlug="monterrey" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('sends anonymous feedback and thanks the person', async () => {
    submitFeedbackSignal.mockResolvedValue({ ok: true, skipped: false, data: null });
    render(<FeedbackButton citySlug="monterrey" />);

    fireEvent.click(screen.getByRole('button', { name: '¿Ideas o fallas?' }));
    const send = screen.getByRole('button', { name: 'Enviar' });
    expect(send).toBeDisabled();

    fireEvent.click(screen.getByLabelText('Falla'));
    fireEvent.change(screen.getByLabelText('Cuéntanos'), { target: { value: 'La gráfica no carga' } });
    fireEvent.click(send);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('¡Gracias!'));
    expect(submitFeedbackSignal).toHaveBeenCalledWith(expect.objectContaining({
      feedbackType: 'bug', message: 'La gráfica no carga', citySlug: 'monterrey',
    }));
  });

  it('shows a soft error and keeps the page working when sending fails', async () => {
    submitFeedbackSignal.mockResolvedValue({ ok: false, skipped: false, reason: 'timeout' });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<FeedbackButton citySlug={null} />);

    fireEvent.click(screen.getByRole('button', { name: '¿Ideas o fallas?' }));
    fireEvent.change(screen.getByLabelText('Cuéntanos'), { target: { value: 'Una idea para el mapa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Intenta más tarde'));
    expect(screen.getByLabelText('Cuéntanos')).toHaveValue('Una idea para el mapa');
  });
});
