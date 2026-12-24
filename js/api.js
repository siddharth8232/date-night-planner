import { API } from "./config.js";

const key = (planId) => `dnp:${planId}:session`;
export const session = {
  get: (planId) => localStorage.getItem(key(planId)) || "",
  set: (planId, token) => localStorage.setItem(key(planId), token),
  clear: (planId) => localStorage.removeItem(key(planId)),
};

// One request to the Worker. Never throws: returns { status, body }, with status 0 for a network failure.
export async function call(method, path, { body, token, owner } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (owner) headers.Authorization = `Owner ${owner}`;
  try {
    const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      // a non-JSON body (a proxy error page) is treated as an empty one
    }
    return { status: res.status, body: data };
  } catch {
    return { status: 0, body: {} };
  }
}
