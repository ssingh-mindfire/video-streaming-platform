import { useEffect, useRef } from 'react';

import { store } from '../store';
import { setInitialized, clearCredentials } from '../store/slices/authSlice';
import { authApi } from '../services/api/authApi';

export function AuthInitializer() {
  const initialized = useRef(false);

  useEffect(() => {
    // Avoid duplicate initialization in React StrictMode.
    if (initialized.current) return;

    initialized.current = true;

    const initializeAuth = async () => {
      try {
        // Restore session using the HttpOnly refresh cookie.
        await store.dispatch(authApi.endpoints.refreshSession.initiate()).unwrap();

        // Retrieve the authenticated user's profile.
        const meRequest = store.dispatch(authApi.endpoints.getMe.initiate());

        try {
          await meRequest.unwrap();
        } finally {
          meRequest.unsubscribe();
        }
      } catch {
        // No valid session exists.
        store.dispatch(clearCredentials());
      } finally {
        store.dispatch(setInitialized(true));
      }
    };

    void initializeAuth();
  }, []);

  return null;
}
