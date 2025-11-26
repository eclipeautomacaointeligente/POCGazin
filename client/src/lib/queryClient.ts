import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

function getStoredApiKey(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('nexus_api_key');
  }
  return null;
}

function getStoredAdminKey(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('nexus_admin_key');
  }
  return null;
}

export async function apiRequest(
  url: string,
  options?: {
    method?: string;
    body?: string;
    useAdminAuth?: boolean;
  },
): Promise<any> {
  const { method = 'GET', body, useAdminAuth = false } = options || {};
  
  const headers: Record<string, string> = {};
  
  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  if (useAdminAuth) {
    const adminKey = getStoredAdminKey();
    if (adminKey) {
      headers['X-Nexus-Admin-Token'] = adminKey;
    }
  } else {
    const apiKey = getStoredApiKey();
    if (apiKey) {
      headers['X-Nexus-Token'] = apiKey;
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return await res.json();
}

type UnauthorizedBehavior = "returnNull" | "throw";

export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const apiKey = getStoredApiKey();
    const adminKey = getStoredAdminKey();
    const url = queryKey[0] as string;
    const isAdminRoute = url.includes('/api/v1/admin/');
    
    const headers: Record<string, string> = {};
    
    if (isAdminRoute && adminKey) {
      headers['X-Nexus-Admin-Token'] = adminKey;
    } else if (apiKey) {
      headers['X-Nexus-Token'] = apiKey;
    }

    const res = await fetch(url, {
      credentials: "include",
      headers,
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
