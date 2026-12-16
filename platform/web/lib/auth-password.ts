import "server-only";
import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

const derive = promisify(argon2);
// OWASP's Argon2id baseline is 19 MiB, two passes and one thread.
const params = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };
const dummyHash = "argon2id-v1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const encodedHash = /^argon2id-v1\$([\w-]{22})\$([\w-]{43})$/;

export const emailInput = z.string().trim().max(254).email().transform((email) => email.toLowerCase());
export const passwordInput = z.string().min(1).max(128);
export const newPasswordInput = passwordInput.refine(
  (password) => Array.from(password).length >= 15,
  "Use at least 15 characters.",
);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive("argon2id", { ...params, message: password, nonce: salt });
  return `argon2id-v1$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored?: string | null): Promise<boolean> {
  const encoded = stored?.match(encodedHash);
  const [, salt, expected] = encoded ?? dummyHash.match(encodedHash)!;
  const hash = await derive("argon2id", { ...params, message: password, nonce: Buffer.from(salt, "base64url") });
  return timingSafeEqual(hash, Buffer.from(expected, "base64url")) && Boolean(encoded);
}
