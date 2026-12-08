import { zodResolver } from "@hookform/resolvers/zod"
import {
  createFileRoute,
  Link as RouterLink,
  redirect,
} from "@tanstack/react-router"
import { Lock, Mail, ShieldCheck } from "lucide-react"
import { type CSSProperties, useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import type { Body_login_login_access_token as AccessToken } from "@/client"
import { AuthLayout } from "@/components/Common/AuthLayout"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/ui/loading-button"
import { PasswordInput } from "@/components/ui/password-input"
import useAuth, { isLoggedIn } from "@/hooks/useAuth"
import { clearRemembered, loadRemembered } from "@/lib/rememberLogin"

const formSchema = z.object({
  username: z.email({ message: "Invalid email address" }),
  password: z
    .string()
    .min(1, { message: "Password is required" })
    .min(8, { message: "Password must be at least 8 characters" }),
}) satisfies z.ZodType<AccessToken>

type FormData = z.infer<typeof formSchema>

const LOGIN_ERROR_TOAST_ID = "login-error"

/** Staggers the entrance of each block (see auth-layout.css). */
const delay = (ms: number) => ({ "--rise-delay": `${ms}ms` }) as CSSProperties

const iconClass =
  "pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-hover:text-foreground group-focus-within:text-brand"

const inputClass =
  "h-11 bg-background pl-10 hover:border-ring/50 dark:bg-input/30 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-offset-0"

const messageClass = "absolute top-full left-0 mt-0.5 min-h-0 text-xs leading-4"

/**
 * The sentence shown in the toast when signing in failed. It reads what the server really
 * answered (an Axios error: `response.status` and `response.data.detail`); the server's own
 * wording is never shown as it is.
 */
function getLoginErrorMessage(error: unknown): string {
  const candidate = error as {
    response?: { status?: unknown; data?: { detail?: unknown } }
  } | null
  const status = candidate?.response?.status
  const detail = candidate?.response?.data?.detail
  const normalized = typeof detail === "string" ? detail.toLowerCase() : ""

  // No answer at all: the server is off, still starting, or not reachable.
  if (!candidate?.response) {
    return "The system could not be reached. Check your connection, then try again."
  }
  if (status === 429 || normalized.includes("too many")) {
    return "Too many wrong attempts. Please wait a few minutes, then try again."
  }
  if (normalized.includes("inactive")) {
    return "This account is turned off. Please ask an administrator."
  }
  if (status === 400 || status === 401 || normalized.includes("incorrect")) {
    return "The email address or password is incorrect. Please check your credentials and try again."
  }
  return "We could not sign you in. Please try again or ask an administrator if the problem continues."
}

export const Route = createFileRoute("/login")({
  component: Login,
  beforeLoad: async () => {
    if (isLoggedIn()) {
      throw redirect({
        to: "/",
      })
    }
  },
  head: () => ({
    meta: [
      {
        title: "Staff Login - Event Attendance Tracker",
      },
    ],
  }),
})

function Login() {
  const { loginMutation } = useAuth()
  // "Remember password": ticked again automatically when a copy saved earlier today is found.
  const [remember, setRemember] = useState(false)
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    mode: "onSubmit",
    criteriaMode: "all",
    defaultValues: {
      username: "",
      password: "",
    },
  })

  // Fill the form from today's saved copy. A copy from an earlier day is deleted by the loader, so
  // the next day starts with an empty form and an unticked box.
  useEffect(() => {
    let cancelled = false
    void loadRemembered().then((saved) => {
      if (cancelled || !saved) return
      form.reset({ username: saved.email, password: saved.password })
      setRemember(true)
    })
    return () => {
      cancelled = true
    }
  }, [form])

  const onSubmit = (data: FormData) => {
    if (loginMutation.isPending) return
    loginMutation.mutate(
      { ...data, remember },
      {
        // A toast, so the form does not move. The same id replaces the last one when the person
        // tries again, so failed attempts do not pile up.
        onError: (error) =>
          toast.error(getLoginErrorMessage(error), {
            id: LOGIN_ERROR_TOAST_ID,
            duration: 6000,
          }),
      },
    )
  }

  return (
    <AuthLayout plain>
      <Form {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-6"
        >
          <div
            className="auth-rise relative flex flex-col gap-1 text-center"
            style={delay(60)}
          >
            {/* Above the title, out of the layout (absolute) so the form keeps its place; the small
                screens already show the brand header here. */}
            <span
              aria-hidden="true"
              className="absolute bottom-full left-1/2 mb-4 hidden size-12 -translate-x-1/2 items-center justify-center rounded-2xl bg-brand/10 text-brand ring-1 ring-brand/20 lg:flex"
            >
              <ShieldCheck className="size-6" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">Welcome back!</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to record attendance at CCS Student Council events.
            </p>
          </div>

          <div className="grid gap-5">
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem
                  className="auth-rise group/field relative"
                  style={delay(120)}
                >
                  <FormLabel className="transition-colors group-focus-within/field:text-brand">
                    Email address
                  </FormLabel>
                  <div className="group relative">
                    <Mail aria-hidden="true" className={iconClass} />
                    <FormControl>
                      <Input
                        data-testid="email-input"
                        placeholder="Enter your email address"
                        type="email"
                        autoComplete="username"
                        className={inputClass}
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage className={messageClass} />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem
                  className="auth-rise group/field relative"
                  style={delay(180)}
                >
                  <FormLabel className="transition-colors group-focus-within/field:text-brand">
                    Password
                  </FormLabel>
                  <div className="group relative">
                    <Lock aria-hidden="true" className={iconClass} />
                    <FormControl>
                      <PasswordInput
                        data-testid="password-input"
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        className={inputClass}
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage className={messageClass} />
                </FormItem>
              )}
            />

            {/* Under the password box: "Remember password" on the left, "Forgot password?" on the right. */}
            <div
              className="auth-rise flex items-center justify-between gap-3"
              style={delay(210)}
            >
              <div className="auth-check flex items-center gap-2">
                <Checkbox
                  id="remember-today"
                  data-testid="remember-today"
                  className="dark:bg-input/30 data-[state=checked]:border-brand"
                  checked={remember}
                  onCheckedChange={(value) => {
                    const next = value === true
                    setRemember(next)
                    if (!next) void clearRemembered()
                  }}
                />
                <Label
                  htmlFor="remember-today"
                  className="cursor-pointer text-sm font-normal"
                >
                  Remember password
                </Label>
              </div>
              <RouterLink
                to="/recover-password"
                className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
              >
                Forgot password?
              </RouterLink>
            </div>

            <LoadingButton
              type="submit"
              className="auth-rise auth-cta h-11 w-full hover:bg-[color-mix(in_oklab,var(--primary),white_16%)] hover:shadow-md active:scale-[0.98] motion-reduce:active:scale-100"
              style={delay(240)}
              loading={loginMutation.isPending}
            >
              Sign in
            </LoadingButton>
          </div>

          <div className="auth-rise text-center text-sm" style={delay(270)}>
            Don't have an account yet?{" "}
            <RouterLink to="/signup" className="underline underline-offset-4">
              Sign up
            </RouterLink>
          </div>
        </form>
      </Form>
    </AuthLayout>
  )
}
