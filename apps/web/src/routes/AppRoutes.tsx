import { Navigate, Route, Routes } from 'react-router-dom';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Authentication pages will be implemented next. */}
      <Route path="/login" element={<div>Login page coming soon</div>} />
      <Route path="/register" element={<div>Register page coming soon</div>} />

      {/* Protected application routes will be added with authentication. */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
