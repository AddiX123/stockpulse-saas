import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import type { AuthResponse, Organization, User } from '../api/types';

type AuthContextValue = {
  user: User | null;
  organization: Organization | null;
  loading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<AuthResponse>;
  signup: (input: { organizationName: string; name: string; email: string; password: string }) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);

  const apply = (data: AuthResponse) => {
    setUser(data.user);
    setOrganization(data.organization);
  };

  useEffect(() => {
    api.me()
      .then(apply)
      .catch(() => {
        setUser(null);
        setOrganization(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (credentials: { email: string; password: string }) => {
    const data = await api.login(credentials);
    apply(data);
    return data;
  };

  const signup = async (input: { organizationName: string; name: string; email: string; password: string }) => {
    const data = await api.signup(input);
    apply(data);
    return data;
  };

  const logout = async () => {
    try {
      // Stop Google Identity Services from silently signing the user back in
      // after an explicit logout (especially relevant if auto-select is enabled).
      window.google?.accounts?.id?.disableAutoSelect?.();
      await api.logout();
    } finally {
      setUser(null);
      setOrganization(null);
    }
  };

  const refresh = async () => {
    const data = await api.me();
    apply(data);
  };

  const value = useMemo(
    () => ({ user, organization, loading, login, signup, logout, refresh }),
    [user, organization, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
