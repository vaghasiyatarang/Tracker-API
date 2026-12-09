// Stops the app at startup if important settings are missing.
export function validateEnv(config: Record<string, unknown>) {
  const missing = ['MONGODB_URI', 'JWT_SECRET'].filter(
    (key) => !config[key],
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }

  if (
    config.NODE_ENV === 'production' &&
    String(config.JWT_SECRET).length < 32
  ) {
    throw new Error(
      'JWT_SECRET must be at least 32 characters in production',
    );
  }

  return config;
}
