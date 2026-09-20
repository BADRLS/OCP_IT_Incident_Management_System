/**
 * api.js — Centralised HTTP client for the OCP Helpdesk API.
 *
 * All components import `createApi(token)` instead of writing fetch() calls
 * directly. Benefits:
 *   • Base URL lives in .env (VITE_API_URL) — change once, updates everywhere.
 *   • Auth header injected automatically — no copy-paste.
 *   • A single place to add interceptors (e.g. token refresh, global error toasts).
 *
 * Usage:
 *   const api = createApi(token);
 *   const res  = await api.get('/tickets/my');
 *   if (!res.ok) { ... }
 *   const data = await res.json();
 */

const BASE = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000';

export const createApi = (token) => {
  const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

  return {
    /** GET request — auth header injected automatically. */
    get: (path) =>
      fetch(`${BASE}${path}`, {
        headers: { ...authHeader },
      }),

    /** POST with a JSON body. */
    post: (path, body) =>
      fetch(`${BASE}${path}`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body:    JSON.stringify(body),
      }),

    /** PATCH with a JSON body. */
    patch: (path, body) =>
      fetch(`${BASE}${path}`, {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body:    JSON.stringify(body),
      }),

    /** POST with a FormData body (file uploads — browser sets Content-Type). */
    postForm: (path, formData) =>
      fetch(`${BASE}${path}`, {
        method:  'POST',
        headers: { ...authHeader },
        body:    formData,
      }),

    /** POST with URL-encoded body (used by the OAuth2 /login endpoint). */
    postUrlEncoded: (path, params) =>
      fetch(`${BASE}${path}`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...authHeader },
        body:    new URLSearchParams(params).toString(),
      }),
  };
};
