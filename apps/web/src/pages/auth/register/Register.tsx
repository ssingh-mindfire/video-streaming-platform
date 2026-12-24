import { Box, Container, Paper, Stack, Typography } from '@mui/material';

import { RegisterForm } from './RegisterForm';
import './Register.scss';

export default function Register() {
  return (
    <Container maxWidth="sm">
      <Box className="register-page">
        <Paper elevation={3} className="register-page__card">
          <Stack spacing={3}>
            <Box className="register-page__header">
              <Typography variant="h4" className="register-page__title">
                Create account
              </Typography>

              <Typography color="text.secondary" className="register-page__subtitle">
                Get started with your video platform account
              </Typography>
            </Box>

            <RegisterForm />
          </Stack>
        </Paper>
      </Box>
    </Container>
  );
}
