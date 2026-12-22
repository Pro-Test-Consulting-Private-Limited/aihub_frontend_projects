import axios from "axios";
import { msalInstance } from "./app/lib/msal";
import { getFreshIdToken } from "./app/lib/auth-client";
import { exchangeEntraToken, getPlatformToken } from "./app/lib/platform-session";

let exchangeFailedAt = 0;

async function getRequestToken(): Promise<string | null> {
  const platform = await getPlatformToken();
  if (platform) return platform;
  const idToken = await getFreshIdToken(msalInstance, msalInstance.getAllAccounts());
  if (!idToken) return null;
  if (Date.now() - exchangeFailedAt > 60_000) {
    try {
      const exchanged = await exchangeEntraToken(idToken);
      if (exchanged) return exchanged;
    } catch {
      /* platform-api unavailable */
    }
    exchangeFailedAt = Date.now();
  }
  return idToken;
}

const api = axios.create();

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      // clearStorage();
      // toast.error("Session expired, please login again");
      // window.location.href = "/";

      return Promise.reject(error);
    }

    return Promise.reject(error);
  },
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function request(httpOptions: any) {
  const skipAuth = httpOptions.skipAuth === true;
  delete httpOptions.skipAuth;
  delete httpOptions.idToken;

  // Every authenticated call sends the platform session token.
  // The Microsoft ID token is exchanged for it once, and is sent directly only while AUTH_LEGACY is in use.
  // skipAuth leaves the request without a token.
  const idToken = skipAuth ? null : await getRequestToken();
  const isFormData =
    typeof FormData !== "undefined" && httpOptions.data instanceof FormData;

  httpOptions.headers = {
    ...(isFormData
      ? {}
      : {
          "Content-Type": httpOptions.files
            ? "multipart/form-data"
            : httpOptions.urlEncoded
              ? "application/x-www-form-urlencoded"
              : "application/json",
        }),
    Accept: httpOptions.responseType === "blob" ? "*/*" : "application/json",
    // Authorization: token ? `Bearer ${token}` : "",
    ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    ...httpOptions.headers,
  };

  return api(httpOptions)
    .then((response) => response)
    .catch((error) => {
      throw error.response;
    });
}


