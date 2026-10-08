import api, { API_BASE_URL } from './axiosInstance';

interface MediaAccess { urls: Record<string, string> }

export const mediaApi = {
  access: async (paths: string[], signal: AbortSignal): Promise<Record<string, string>> => {
    const { data } = await api.post<MediaAccess>('/api/media/access', { paths }, { signal });
    return Object.fromEntries(Object.entries(data.urls).map(([path, url]) => [path, `${API_BASE_URL}${url}`]));
  },
};
