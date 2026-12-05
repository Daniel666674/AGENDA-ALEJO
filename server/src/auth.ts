import { createHmac, timingSafeEqual } from "node:crypto";

const DAY = 24 * 60 * 60 * 1000;

export function makeAuth(password: string) {
  const secret = createHmac("sha256", "agenda-nupcial").update(password).digest();
  const sign = (payload: string) => createHmac("sha256", secret).update(payload).digest("base64url");
  return {
    check(candidate: string): boolean {
      const a = Buffer.from(candidate), b = Buffer.from(password);
      return a.length === b.length && timingSafeEqual(a, b);
    },
    issue(): string {
      const exp = String(Date.now() + 14 * DAY);
      return `${exp}.${sign(exp)}`;
    },
    verify(token: string | undefined): boolean {
      if (!token) return false;
      const [exp, sig] = token.split(".");
      if (!exp || !sig || Number(exp) < Date.now()) return false;
      const good = sign(exp);
      return sig.length === good.length && timingSafeEqual(Buffer.from(sig), Buffer.from(good));
    },
  };
}
