export function isGoogleAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isRegistrationAllowed(): boolean {
  return process.env.ALLOW_REGISTRATION !== 'false';
}
