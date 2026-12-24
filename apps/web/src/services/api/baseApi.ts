import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';

import { setAccessToken, clearCredentials } from '../../store/slices/authSlice';
import type { RefreshData, ApiResponse } from '../../types/auth';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api',
  credentials: 'include',

  prepareHeaders: (headers, { getState }) => {
    const state = getState() as {
      auth?: { accessToken?: string | null };
    };

    const token = state.auth?.accessToken;

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  },
});

// Share one refresh request between concurrent failed requests.
let refreshPromise: Promise<boolean> | null = null;

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions,
) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  const requestUrl = typeof args === 'string' ? args : args.url;

  // Never attempt token refresh for authentication endpoints.
  const isAuthEndpoint = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'].some(
    (endpoint) => requestUrl.includes(endpoint),
  );

  if (result.error?.status === 401 && !isAuthEndpoint) {
    if (!refreshPromise) {
      refreshPromise = (async () => {
        const refreshResult = await rawBaseQuery(
          {
            url: '/auth/refresh',
            method: 'POST',
          },
          api,
          extraOptions,
        );

        if (refreshResult.data) {
          const response = refreshResult.data as ApiResponse<RefreshData>;

          if (response.data?.accessToken) {
            api.dispatch(setAccessToken(response.data.accessToken));
            return true;
          }
        }

        api.dispatch(clearCredentials());
        return false;
      })();
    }

    const refreshed = await refreshPromise;
    refreshPromise = null;

    if (refreshed) {
      // Retry the original request using the new access token.
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['User', 'Video'],
  endpoints: () => ({}),
});
