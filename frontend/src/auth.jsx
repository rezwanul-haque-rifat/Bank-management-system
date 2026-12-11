import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, clearToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyAccount = useCallback((next) => {
    setAccount(next || null);
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setAccount(null);
      return null;
    }
    try {
      const data = await api('/account');
      setAccount(data.account);
      return data.account;
    } catch {
      clearToken();
      setAccount(null);
      return null;
    }
  }, []);

  useEffect(() => {
    function handleExpired() {
      setAccount(null);
    }
    window.addEventListener('frl:auth-expired', handleExpired);
    return () => window.removeEventListener('frl:auth-expired', handleExpired);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  async function login(cardNum, pin) {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ cardNum, pin }),
    });
    setToken(data.token);
    applyAccount(data.account);
    return data;
  }

  function logout() {
    clearToken();
    setAccount(null);
  }

  const updateToken = useCallback(
    (token) => {
      setToken(token);
      refresh();
    },
    [refresh]
  );

  const updateAccount = useCallback((patch) => {
    setAccount((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const value = useMemo(
    () => ({
      account,
      card: account?.card || null,
      loading,
      login,
      logout,
      refresh,
      updateToken,
      updateAccount,
    }),
    [account, loading, updateToken, updateAccount, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
