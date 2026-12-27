import { next } from "@vercel/functions";
import {
  GATE_COOKIE,
  readCookie,
  verifyHumanToken,
} from "./server/humanGate";

export default async function proxy(request: Request): Promise<Response> {
  const token = readCookie(request.headers.get("cookie"), GATE_COOKIE);
  if (await verifyHumanToken(token)) {
    return next();
  }

  const url = new URL(request.url);
  const gate = new URL("/gate.html", url);
  gate.searchParams.set("next", `${url.pathname}${url.search}`);
  return Response.redirect(gate, 302);
}
