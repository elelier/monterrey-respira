import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const initialize = vi.fn();
const send = vi.fn();
vi.mock('react-ga4', () => ({ default: { initialize: (...a: unknown[]) => initialize(...a), send: (...a: unknown[]) => send(...a) } }));

import { Analytics } from './Analytics';

describe('Analytics', () => {
  afterEach(() => {
    initialize.mockReset();
    send.mockReset();
    window.history.replaceState(null, '', '/');
  });

  it('never loads analytics on token-bearing alert pages', () => {
    window.history.replaceState(null, '', '/alertas/baja?token=00000000-0000-4000-8000-000000000000');
    render(<Analytics trackingId="G-TEST" />);
    expect(initialize).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('still tracks normal pages', () => {
    window.history.replaceState(null, '', '/acerca-de');
    render(<Analytics trackingId="G-TEST" />);
    expect(initialize).toHaveBeenCalledWith('G-TEST');
  });
});
