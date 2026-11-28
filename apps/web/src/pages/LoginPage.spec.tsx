import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LoginPage } from './LoginPage';

const loginMock = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isInitializing: false,
    login: loginMock,
  }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchDemoAccounts: vi.fn().mockResolvedValue({
      enabled: true,
      accounts: [
        {
          label: 'Presidencia CEE Informática',
          email: 'presidencia@alumnos.uach.cl',
          password: 'AgoraDemo2026!',
          role: 'ORG_ADMIN',
          organizationSlug: 'cee-inf-uach',
          organizationName: 'CEE Ingeniería Informática — UACh',
        },
      ],
    }),
  };
});

describe('LoginPage', () => {
  beforeEach(() => {
    loginMock.mockReset();
    loginMock.mockResolvedValue(undefined);
  });

  it('renders login form, loads demo quick-login button, and submits credentials', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Presidencia CEE Informática')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Correo institucional'), 'estudiante@alumnos.uach.cl');
    await user.type(screen.getByLabelText('Contraseña'), 'AgoraDemo2026!');
    await user.click(screen.getByRole('button', { name: /Ingresar a mi CEE/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'estudiante@alumnos.uach.cl',
        password: 'AgoraDemo2026!',
      });
    });
  });
});
