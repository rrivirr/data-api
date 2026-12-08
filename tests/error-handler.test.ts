import { Writable } from "node:stream";
import winston from "winston";
import { describe, expect, it } from "vitest";
import logger from "../src/winston";
import errorHandler from "../src/utils/error-handler";
import { redact, scrubString } from "../src/utils/log-error";

const TOKEN =
  "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJlLXZhbHVl";

const captureLogs = () => {
  let output = "";
  const transport = new winston.transports.Stream({
    format: winston.format.logstash(),
    stream: new Writable({
      write(chunk, _encoding, done) {
        output += chunk.toString();
        done();
      },
    }),
  });
  const previousLevel = logger.level;
  logger.level = "debug";
  logger.add(transport);

  return {
    get output() {
      return output;
    },
    restore() {
      logger.remove(transport);
      logger.level = previousLevel;
    },
  };
};

const response = (onStatus: (code: number) => void) => ({
  status(code: number) {
    onStatus(code);
    return this;
  },
  send() {
    return this;
  },
});

const next = () => undefined;

describe("errorHandler", () => {
  it("scrubs secrets from a generic error and keeps the diagnostic code", () => {
    const logs = captureLogs();
    try {
      let status = 0;
      const error = Object.assign(
        new Error(
          `self-signed certificate in certificate chain: postgres://user:test@db:5432/app Authorization: Bearer ${TOKEN}`
        ),
        { code: "SELF_SIGNED_CERT_IN_CHAIN" }
      );
      error.stack = `Error: self-signed certificate in certificate chain\n    at pool (Bearer ${TOKEN})`;

      errorHandler(
        error,
        {} as never,
        response((code) => (status = code)) as never,
        next
      );

      expect(status).toBe(500);
      expect(logs.output).toContain("self-signed certificate");
      expect(logs.output).toContain("SELF_SIGNED_CERT_IN_CHAIN");
      expect(logs.output).not.toContain(TOKEN);
      expect(logs.output).not.toContain("user:test@");
    } finally {
      logs.restore();
    }
  });

  it("redacts sensitive keys in a non-Error object", () => {
    const logs = captureLogs();
    try {
      let status = 0;
      errorHandler(
        { token: TOKEN, password: "hunter2", nested: { apiKey: "secret" } },
        {} as never,
        response((code) => (status = code)) as never,
        next
      );

      expect(status).toBe(500);
      expect(logs.output).not.toContain(TOKEN);
      expect(logs.output).not.toContain("hunter2");
      expect(logs.output).not.toContain("secret");
    } finally {
      logs.restore();
    }
  });
});

describe("sanitizer", () => {
  it("redacts URL credentials and nested sensitive keys", () => {
    expect(scrubString("postgres://user:test@db/app")).toBe(
      "postgres://user:[redacted]@db/app"
    );
    expect(
      redact({ token: TOKEN, nested: { password: "hunter2", ok: "value" } })
    ).toEqual({
      token: "[redacted]",
      nested: { password: "[redacted]", ok: "value" },
    });
  });
});
