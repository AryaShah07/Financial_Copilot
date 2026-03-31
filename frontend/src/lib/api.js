/**
 * useApi — returns an authFetch function that automatically
 * attaches the Clerk JWT Bearer token to every request.
 *
 * WHY THIS EXISTS:
 *   All prediction endpoints now require authentication.
 *   Instead of calling getToken() in every page component,
 *   we centralise it here. Every page just calls authFetch()
 *   exactly like fetch(), but with auth handled automatically.
 *
 * USAGE:
 *   const { authFetch } = useApi()
 *   const res = await authFetch("http://localhost:5000/api/predict/lstm", {
 *     method: "POST",
 *     body: formData,
 *   })
 */
import { useAuth } from "@clerk/clerk-react";

export function useApi() {
  const { getToken } = useAuth();

  const authFetch = async (url, options = {}) => {
    const token = await getToken();
    return fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
    });
  };

  return { authFetch };
}
