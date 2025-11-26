import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

interface AuthContextType {
  apiKey: string | null;
  setApiKey: (key: string | null) => void;
  isAuthenticated: boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [apiKey, setApiKeyState] = useState<string | null>(() => {
    return localStorage.getItem('nexus_api_key');
  });

  const setApiKey = (key: string | null) => {
    if (key) {
      localStorage.setItem('nexus_api_key', key);
    } else {
      localStorage.removeItem('nexus_api_key');
    }
    setApiKeyState(key);
  };

  const logout = () => {
    setApiKey(null);
  };

  return (
    <AuthContext.Provider value={{
      apiKey,
      setApiKey,
      isAuthenticated: !!apiKey,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function getAuthHeaders(apiKey: string | null): HeadersInit {
  const headers: Record<string, string> = {};
  if (apiKey) {
    headers['X-Nexus-Token'] = apiKey;
  }
  return headers;
}
