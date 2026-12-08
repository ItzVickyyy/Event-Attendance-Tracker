import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { AxiosError } from "axios"
import { StrictMode } from "react"
import ReactDOM from "react-dom/client"
import { client } from "./client/client.gen"
import { ThemeProvider } from "./components/theme-provider"
import { Toaster } from "./components/ui/sonner"
import { getPendingCount } from "./data"
import {
  registerAttendanceSync,
  requestImmediateSync,
  setupSyncMessageHandlers,
} from "./data/sync"
import "./index.css"
import { routeTree } from "./routeTree.gen"

client.setConfig({
  baseURL: import.meta.env.VITE_API_URL ?? "",
  auth: () => localStorage.getItem("access_token") || "",
})

const handleApiError = (error: Error) => {
  if (
    error instanceof AxiosError &&
    [401, 403].includes(error.response?.status ?? 0)
  ) {
    localStorage.removeItem("access_token")
    window.location.href = "/login"
  }
}
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: handleApiError,
  }),
  mutationCache: new MutationCache({
    onSuccess: (_data, _variables, _onMutateResult, _context, mutation) => {
      // Mutations that only change authentication state can opt out of unrelated refetches.
      if (mutation.meta?.skipGlobalInvalidation === true) return
      // Keep the existing fallback for mutations whose affected queries are not fully mapped.
      void queryClient.invalidateQueries()
    },
    onError: handleApiError,
  }),
})

const router = createRouter({ routeTree })
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

setupBackgroundSync()

function setupBackgroundSync(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return
  setupSyncMessageHandlers()
  window.addEventListener("online", () => {
    void registerAttendanceSync()
    void requestImmediateSync()
  })
  void getPendingCount().then((count) => {
    if (count <= 0) return
    void registerAttendanceSync()
    if (navigator.onLine) void requestImmediateSync()
  })
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster
          closeButton
          visibleToasts={4}
          duration={5000}
          gap={10}
          position="top-right"
          offset={{ top: 72, right: 16 }}
          mobileOffset={{ top: 72, right: 16, left: 16 }}
        />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
