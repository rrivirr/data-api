import config from "../infra/get-config";

const SENSITIVE_KEY = /secret|password|token|authorization|cookie|api[-_]?key/i;
const PLACEHOLDER = "[redacted]";

const databasePassword = (() => {
  try {
    return new URL(config.DATABASE_URL).password;
  } catch {
    return "";
  }
})();

const decodedDatabasePassword = (() => {
  if (!databasePassword) return "";
  try {
    return decodeURIComponent(databasePassword);
  } catch {
    return "";
  }
})();

/** Empty values would redact every character; only keep real secrets. */
const KNOWN_SECRETS = [databasePassword, decodedDatabasePassword].filter(
  (secret): secret is string => secret.length > 0
);

const PATTERNS: [RegExp, string][] = [
  // Authorization headers
  [/Bearer\s+[\w.-]+/gi, `Bearer ${PLACEHOLDER}`],
  // JWTs (header.payload.signature)
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, PLACEHOLDER],
  // Credentials embedded in a URL: scheme://user:password@host
  [/([a-z][a-z0-9+.-]*:\/\/[^:/@\s]+):[^@\s]+@/gi, `$1:${PLACEHOLDER}@`],
  // Form-encoded secrets: client_secret=..., password=...
  [/((?:client_secret|password|passwd)=)[^&\s]+/gi, `$1${PLACEHOLDER}`],
];

/** Scrub known secret values and common secret shapes out of a string. */
export const scrubString = (value: string): string => {
  let output = value;
  for (const secret of KNOWN_SECRETS) {
    output = output.split(secret).join(PLACEHOLDER);
  }
  for (const [pattern, replacement] of PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
};

/** Deep-clones a value, replacing sensitive keys and string-embedded secrets. */
export const redact = (value: unknown): unknown => {
  if (typeof value === "string") {
    return scrubString(value);
  }
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      output[key] = SENSITIVE_KEY.test(key)
        ? PLACEHOLDER
        : redact(record[key]);
    }
    return output;
  }
  return value;
};

type ErrorWithCode = Error & {
  code?: unknown;
  errno?: unknown;
  syscall?: unknown;
};

/**
 * Winston's JSON formatter serialises with `JSON.stringify`, which drops
 * `Error.message`/`Error.stack` (they are non-enumerable). Keep the useful
 * diagnostics (including Node's `code`, e.g. SELF_SIGNED_CERT_IN_CHAIN) while
 * removing secrets.
 */
export const serializeError = (error: unknown): Record<string, unknown> => {
  if (error instanceof Error) {
    const coded = error as ErrorWithCode;
    return {
      name: error.name,
      message: scrubString(error.message),
      code: typeof coded.code === "string" ? coded.code : undefined,
      errno: coded.errno,
      syscall: typeof coded.syscall === "string" ? coded.syscall : undefined,
      stack: error.stack ? scrubString(error.stack) : undefined,
      cause: "cause" in error
        ? redact((error as { cause?: unknown }).cause)
        : undefined,
    };
  }
  return { error: redact(error) };
};
