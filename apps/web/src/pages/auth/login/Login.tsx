import { useLocation } from 'react-router-dom';
import { Alert, Box, Container, Paper, Stack, Typography } from '@mui/material';

import './Login.scss';
import { LoginForm } from './LoginForm';

export default function Login() {
  const location = useLocation();

  const registrationSuccess = location.state?.registrationSuccess === true;

  return (
    <Container maxWidth="sm">
      <Box className="login-page">
        <Paper elevation={3} className="login-page__card">
          <Stack spacing={3}>
            <Box className="login-page__header">
              <Typography variant="h4" className="login-page__title">
                Welcome back
              </Typography>

              <Typography color="text.secondary" className="login-page__subtitle">
                Sign in to your video platform account
              </Typography>
            </Box>

            {registrationSuccess && (
              <Alert severity="success">Account created successfully. You can now sign in.</Alert>
            )}

            <LoginForm />
          </Stack>
        </Paper>
      </Box>
    </Container>
  );
}
