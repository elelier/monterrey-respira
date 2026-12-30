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

  it('says what is missing and moves focus there instead of sending', () => {
    renderCard();
    const submit = screen.getByRole('button', { name: 'Quiero recibir alertas' });
    const consent = screen.getByRole('checkbox', { name: /^Acepto/ });
    expect(consent).not.toBeChecked();

    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe un correo válido');
    expect(screen.getByLabelText('Correo')).toHaveFocus();

    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('Marca la casilla');
    expect(consent).toHaveFocus();
    expect(subscribeToAlerts).not.toHaveBeenCalled();
  });

  it('keeps the city list closed until asked and sums up the choice', () => {
    renderCard();
    const trigger = screen.getByRole('button', { name: 'Municipios Monterrey' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('checkbox', { name: 'Guadalupe' })).not.toBeInTheDocument();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Guadalupe' }));
    expect(trigger).toHaveAccessibleName('Municipios Monterrey y Guadalupe');
    fireEvent.click(screen.getByRole('checkbox', { name: 'San Pedro' }));
    expect(trigger).toHaveAccessibleName('Municipios 3 municipios');
  });

  it('subscribes, asks to confirm by email and sends an anonymous waitlist signal', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: true, status: 'check_email' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'San Pedro', hidden: true }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Acepto/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));

    const heading = await screen.findByRole('heading', { name: 'Falta que confirmes tu correo' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('el@example.com')).toBeInTheDocument();
    expect(screen.getByText('Monterrey y San Pedro Garza García')).toBeInTheDocument();
    expect(screen.getByText(/Si ya las tenías activas, no llegará otro correo/)).toBeInTheDocument();
    expect(subscribeToAlerts).toHaveBeenCalledWith('el@example.com', [9, 12], true);
    expect(submitAlertWaitlistSignal).toHaveBeenCalledTimes(2);
    expect(submitAlertWaitlistSignal).toHaveBeenCalledWith(expect.objectContaining({ cityId: 12, citySlug: 'san-pedro-garza-garcia' }));
    expect(JSON.stringify(submitAlertWaitlistSignal.mock.calls)).not.toContain('el@example.com');
  });

  it('returns to the form keeping the email but asking for consent again', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: true, status: 'check_email' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /^Acepto/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar correo o municipios' }));

    expect(screen.getByLabelText('Correo')).toHaveValue('el@example.com');
    expect(screen.getByLabelText('Correo')).toHaveFocus();
    expect(screen.getByRole('checkbox', { name: /^Acepto/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));
    expect(subscribeToAlerts).toHaveBeenCalledTimes(1);
  });

  it('shows a friendly error without breaking', async () => {
    subscribeToAlerts.mockResolvedValue({ ok: false, reason: 'rate_limited' });
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /^Acepto/ }));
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
    expect(screen.getByRole('checkbox', { name: 'Guadalupe', hidden: true })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Monterrey', hidden: true })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'San Pedro', hidden: true }));
    rerender(<MemoryRouter><AlertSubscribeCard defaultCityId={9} /></MemoryRouter>);
    expect(screen.getByRole('checkbox', { name: 'Guadalupe', hidden: true })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'San Pedro', hidden: true })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Monterrey', hidden: true })).not.toBeChecked();
  });

  it('selects all, clears all, and needs at least one city', () => {
    enabled = true;
    renderCard();
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'el@example.com' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /^Acepto/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Todos', hidden: true }));
    expect(screen.getByRole('checkbox', { name: 'García', hidden: true })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Todos', hidden: true }));
    expect(screen.getByRole('checkbox', { name: 'García', hidden: true })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Quiero recibir alertas' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elige al menos un municipio');
    expect(screen.getByRole('button', { name: /^Municipios/ })).toHaveAttribute('aria-expanded', 'true');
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
