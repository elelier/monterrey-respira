import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const subscribeToAlerts = vi.fn();
const submitAlertWaitlistSignal = vi.fn();
let enabled = true;

vi.mock('../services/alertSubscriptionService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/alertSubscriptionService')>();
  return { ...actual, isAlertsSubscribeEnabled: () => enabled, subscribeToAlerts: (...a: unknown[]) => subscribeToAlerts(...a) };
});
vi.mock('../services/coreSignalService', () => ({
  submitAlertWaitlistSignal: (...a: unknown[]) => submitAlertWaitlistSignal(...a),
}));

import AlertSubscribeCard from './AlertSubscribeCard';

const renderCard = () => render(<MemoryRouter><AlertSubscribeCard defaultCityId={9} /></MemoryRouter>);

describe('AlertSubscribeCard', () => {
  beforeEach(() => {
    enabled = true;
    subscribeToAlerts.mockReset();
    submitAlertWaitlistSignal.mockReset().mockResolvedValue({ ok: true });
  });

  it('renders nothing when the flag is off', () => {
    enabled = false;
    const { container } = renderCard();
    expect(container).toBeEmptyDOMElement();
  });

  it('requires explicit consent (unchecked by default) and a valid email', () => {
    renderCard();
    const submit = screen.getByRole('button', { name: 'Quiero recibir alertas' });
    const consent = screen.getByRole('checkbox');
    expect(consent).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    expect(submit).toBeDisabled();
    fireEvent.click(consent);
    expect(submit).toBeEnabled();
  });

  it('subscribes, asks to confirm by email and sends an anonymous waitlist signal', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: true, status: 'check_email' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.change(screen.getByLabelText('Municipio'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));

    const heading = await screen.findByRole('heading', { name: 'Recibimos tu solicitud para San Pedro Garza García' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('el@example.com')).toBeInTheDocument();
    expect(screen.getByText(/puede tardar varias horas/)).toBeInTheDocument();
    expect(screen.getByText(/revisa\s+spam/)).toBeInTheDocument();
    expect(screen.getByText(/¿Ya te habías inscrito en San Pedro Garza García\?/)).toBeInTheDocument();
    expect(subscribeToAlerts).toHaveBeenCalledWith('el@example.com', 12, true);
    expect(submitAlertWaitlistSignal).toHaveBeenCalledWith(expect.objectContaining({ cityId: 12, citySlug: 'san-pedro-garza-garcia' }));
    expect(JSON.stringify(submitAlertWaitlistSignal.mock.calls)).not.toContain('el@example.com');
  });

  it('returns to the form keeping the email but asking for consent again', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: true, status: 'check_email' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Corregir el correo o agregar otro municipio' }));

    expect(screen.getByLabelText('Correo')).toHaveValue('el@example.com');
    expect(screen.getByLabelText('Correo')).toHaveFocus();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Quiero recibir alertas' })).toBeDisabled();
  });

  it('shows a friendly error without breaking', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: false, reason: 'rate_limited' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Intenta de nuevo en una hora'));
    expect(submitAlertWaitlistSignal).not.toHaveBeenCalled();
  });
});

describe('AlertSubscribeCard city sync', () => {
  it('follows the dashboard city until the person picks one', () => {
    enabled = true;
    const { rerender } = render(<MemoryRouter><AlertSubscribeCard defaultCityId={9} /></MemoryRouter>);
    rerender(<MemoryRouter><AlertSubscribeCard defaultCityId={7} /></MemoryRouter>);
    expect(screen.getByLabelText('Municipio')).toHaveValue('7');
    fireEvent.change(screen.getByLabelText('Municipio'), { target: { value: '12' } });
    rerender(<MemoryRouter><AlertSubscribeCard defaultCityId={9} /></MemoryRouter>);
    expect(screen.getByLabelText('Municipio')).toHaveValue('12');
  });
});

describe('AlertSubscribeCard anchor', () => {
  it('scrolls to itself when it mounts after the anchor navigation', () => {
    enabled = true;
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      window.history.replaceState(null, '', '/');
      renderCard().unmount();
      expect(scrollIntoView).not.toHaveBeenCalled();
      window.history.replaceState(null, '', '/#alertas-titulo');
      renderCard();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.scrollIntoView = original;
      window.history.replaceState(null, '', '/');
    }
  });
});
