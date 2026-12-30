// Optional settings for the local helpers. The app works offline without them.
try { process.loadEnvFile(new URL('.env.local', import.meta.url)) } catch {}
