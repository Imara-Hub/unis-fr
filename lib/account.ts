import { API_URL } from "./api";
import { apiErrorFrom, NETWORK_ERROR, type ApiError, type GraphQLErrorLike } from "./errors";
import { SET_AVATAR } from "./graphql/auth";
import { SET_BANNER } from "./graphql/seasons";
import { getSessionToken } from "./sessionToken";

// Sends one file to a logged-in mutation as a GraphQL multipart request (like the passport photo)
// and returns the mutation's answer, or the API's error.
async function uploadFile<T>(query: string, variable: string, file: Blob, fileName: string, field: string): Promise<T | ApiError> {
  const form = new FormData();
  form.append("operations", JSON.stringify({ query, variables: { [variable]: null } }));
  form.append("map", JSON.stringify({ 0: [`variables.${variable}`] }));
  form.append("0", file, fileName);

  let body: { data?: Record<string, T>; errors?: GraphQLErrorLike[] };
  try {
    const token = getSessionToken();
    const res = await fetch(API_URL, {
      method: "POST",
      body: form,
      credentials: "include",
      headers: {
        "x-csrf": "1",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    body = await res.json();
  } catch {
    return NETWORK_ERROR;
  }
  if (body.errors?.length || !body.data?.[field]) return apiErrorFrom(body.errors?.[0]);
  return body.data[field];
}

// Profile picture upload. The picture is shrunk and re-encoded first with preparePhoto (lib/register.ts).
export function uploadAvatar(photo: Blob) {
  return uploadFile<{ avatarUrl: string | null }>(SET_AVATAR, "photo", photo, "avatar.jpg", "setAvatar");
}

// The year's banner (admin): sent as it is (the API keeps it as a crisp PNG, at most 2 MB).
export function uploadBanner(image: File) {
  return uploadFile<{ bannerUrl: string | null }>(SET_BANNER, "image", image, image.name || "banner.png", "setBanner");
}
