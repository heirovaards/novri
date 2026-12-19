try {
  process.loadEnvFile();
} catch {
  // no .env file present; rely on process.env from the environment (e.g. CI)
}

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

// Demo mode is on whenever `demo` is absent, and CI has no .env file at all, so without this the
// whole suite would sign in and then be force-logged-out part way through. Tests that exercise
// demo mode delete this themselves and restore it afterwards.
process.env.demo ??= '1';
