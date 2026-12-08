import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi } from '../api/chatApi.js';
import { getApiErrorMessage, setUnauthorizedHandler } from '../api/client.js';

const AuthContext = createContext(null);

const TOKEN_KEY = 'neochat_token';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));
  const skipNextVerifyRef = useRef(false);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setUser(null);
    setInitializing(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setUser(null);
      setInitializing(false);
      return;
    }

    if (skipNextVerifyRef.current) {
      skipNextVerifyRef.current = false;
      setInitializing(false);
      return;
    }

    setInitializing(true);
    authApi
      .me()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) {
          localStorage.removeItem(TOKEN_KEY);
          setToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const login = useCallback(async (email, password) => {
    try {
      const data = await authApi.login({ email, password });
      skipNextVerifyRef.current = true;
      localStorage.setItem(TOKEN_KEY, data.token);
      setUser(data.user);
      setToken(data.token);
      return data.user;
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Login failed'), { cause: err });
    }
  }, []);

  const register = useCallback(async (name, email, password) => {
    try {
      const data = await authApi.register({ name, email, password });
      skipNextVerifyRef.current = true;
      localStorage.setItem(TOKEN_KEY, data.token);
      setUser(data.user);
      setToken(data.token);
      return data.user;
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Registration failed'), { cause: err });
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        initializing,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
