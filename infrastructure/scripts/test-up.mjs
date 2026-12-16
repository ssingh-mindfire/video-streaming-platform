import { spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const dockerCompose = ['compose', '--env-file', '.env', '-f', 'infrastructure/docker-compose.yml'];

function run(command, args, description) {
  console.log(`\n==> ${description}`);

  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: isWindows,
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function compose(args, description) {
  run('docker', [...dockerCompose, ...args], description);
}

// 1. Start shared infrastructure.
compose(
  ['up', '-d', '--wait', 'postgres', 'redis', 'rabbitmq', 'minio'],
  'Starting infrastructure services',
);

// 2. Initialize the PostgreSQL test database.
compose(['run', '--rm', 'postgres-test-init'], 'Initializing PostgreSQL test database');

// 3. Initialize development and test Silo buckets.
compose(['run', '--rm', 'silo-init'], 'Initializing Silo buckets');

// 4. Initialize RabbitMQ test virtual host.
run(
  'docker',
  ['exec', 'video-rabbitmq', '/bin/sh', '/scripts/init-test-vhost.sh'],
  'Initializing RabbitMQ test virtual host',
);

// 5. Verify Redis test database.
run(
  'docker',
  ['exec', 'video-redis', 'redis-cli', '-n', '1', 'PING'],
  'Verifying Redis test database',
);

// 6. Apply Prisma migrations to the test database.
run('npm', ['run', 'db:migrate:test'], 'Applying test database migrations');

console.log('\nTest infrastructure is ready!');
