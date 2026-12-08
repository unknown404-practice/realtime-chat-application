import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext.jsx';
import { SocketProvider } from '../context/SocketContext.jsx';
import { ChatProvider } from '../context/ChatContext.jsx';
import { AppRoutes } from '../App.jsx';

function renderWithRouter(initialRoute = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <SocketProvider>
          <ChatProvider>
            <AppRoutes />
          </ChatProvider>
        </SocketProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Neo-Brutalist Chat Client', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated users from / to /login', () => {
    renderWithRouter('/');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('validates login form and toggles password visibility', () => {
    renderWithRouter('/login');
    const pwdInput = screen.getByLabelText(/password/i, { selector: 'input' });
    expect(pwdInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwdInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/email is required/i);
  });

  it('validates registration form name and password rules', () => {
    renderWithRouter('/register');
    expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/between 2 and 60 characters/i);
  });
});
