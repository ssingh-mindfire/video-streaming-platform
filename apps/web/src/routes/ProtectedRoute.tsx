import { Navigate, Outlet } from 'react-router-dom';

import { useAppSelector } from '../store/hooks';

export function ProtectedRoute() {
  const { user, isInitialized } = useAppSelector((state) => state.auth);

  if (!isInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center">Loading application...</div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
