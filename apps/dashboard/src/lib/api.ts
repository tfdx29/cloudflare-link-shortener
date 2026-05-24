const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';
const API_KEY = import.meta.env.VITE_X_API_KEY || 'dev-secret-key';

export interface LinkItem {
  id: string; // slug
  destinationUrl: string;
  title: string;
  createdAt: string;
  isActive: boolean;
}

export interface AnalyticsData {
  totalClicks: number;
  clicksByDate: { date: string; clicks: number }[];
  clicksByCountry: { country: string; clicks: number }[];
  clicksByReferrer: { referrer: string; clicks: number }[];
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': API_KEY,
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text();
    let parsedError;
    try {
      parsedError = JSON.parse(errorText);
    } catch {
      parsedError = { error: errorText };
    }
    throw new Error(parsedError.error || `HTTP error! Status: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  getLinks: () => apiRequest<LinkItem[]>('/api/links'),
  createLink: (link: { slug: string; destinationUrl: string; title: string }) =>
    apiRequest<{ success: boolean; link: LinkItem }>('/api/links', {
      method: 'POST',
      body: JSON.stringify(link),
    }),
  deleteLink: (slug: string) =>
    apiRequest<{ success: boolean; message: string }>(`/api/links/${slug}`, {
      method: 'DELETE',
    }),
  getAnalytics: (slug: string) => apiRequest<AnalyticsData>(`/api/analytics/${slug}`),
};
