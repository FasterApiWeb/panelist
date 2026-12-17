import { getNeonAuth } from "@/lib/neon-auth/server";

type Handler = ReturnType<ReturnType<typeof getNeonAuth>["handler"]>;
type Context = Parameters<Handler["GET"]>[1];

function forward(method: keyof Handler) {
  return (request: Request, context: Context) => getNeonAuth().handler()[method](request, context);
}

export const GET = forward("GET");
export const POST = forward("POST");
export const PUT = forward("PUT");
export const PATCH = forward("PATCH");
export const DELETE = forward("DELETE");
