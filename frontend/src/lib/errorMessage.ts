import { AxiosError } from "axios"

/** The server's message for a failed request, or `fallback`. */
export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof AxiosError) {
    const detail = error.response?.data?.detail
    if (typeof detail === "string" && detail) return detail
    if (Array.isArray(detail) && detail.length) {
      return detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item
            ? String(item.msg)
            : String(item),
        )
        .join("; ")
    }
    return fallback
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
