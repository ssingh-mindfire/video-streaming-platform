import { baseApi } from './baseApi';

import {
  setCredentials,
  setAccessToken,
  setUser,
  clearCredentials,
} from '../../store/slices/authSlice';

import type {
  ApiResponse,
  User,
  LoginRequest,
  RegisterRequest,
  LoginData,
  RefreshData,
} from '../../types/auth';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<ApiResponse<LoginData>, LoginRequest>({
      query: (credentials) => ({
        url: '/auth/login',
        method: 'POST',
        body: credentials,
      }),

      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;

          dispatch(
            setCredentials({
              user: data.data.user,
              accessToken: data.data.accessToken,
            }),
          );
        } catch {
          // RTK Query exposes the error to the component.
        }
      },
    }),

    register: builder.mutation<ApiResponse<User>, RegisterRequest>({
      query: (userData) => ({
        url: '/auth/register',
        method: 'POST',
        body: userData,
      }),
    }),

    refreshSession: builder.mutation<ApiResponse<RefreshData>, void>({
      query: () => ({
        url: '/auth/refresh',
        method: 'POST',
      }),

      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setAccessToken(data.data.accessToken));
        } catch {
          dispatch(clearCredentials());
        }
      },
    }),

    getMe: builder.query<ApiResponse<User>, void>({
      query: () => '/auth/me',

      providesTags: ['User'],

      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setUser(data.data));
        } catch {
          // Authentication initialization handles failures.
        }
      },
    }),

    logout: builder.mutation<ApiResponse<null>, void>({
      query: () => ({
        url: '/auth/logout',
        method: 'POST',
      }),

      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } finally {
          dispatch(clearCredentials());
        }
      },
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useRefreshSessionMutation,
  useGetMeQuery,
  useLazyGetMeQuery,
  useLogoutMutation,
} = authApi;
