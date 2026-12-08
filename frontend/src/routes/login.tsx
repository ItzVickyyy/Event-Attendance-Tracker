import { zodResolver } from "@hookform/resolvers/zod"
import {
  createFileRoute,
  Link as RouterLink,
  redirect,
} from "@tanstack/react-router"
import { Lock, Mail, ShieldCheck } from "lucide-react"
import type { CSSProperties } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import type { Body_login_login_access_token as AccessToken } from "@/client"
import { AuthLayout } from "@/components/Common/AuthLayout"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { LoadingButton } from "@/components/ui/loading-button"
import { PasswordInput } from "@/components/ui/password-input"
import useAuth, { isLoggedIn } from "@/hooks/useAuth"

const formSchema = z.object({
  username: z.email({ message: "Invalid email address" }),
  password: z
    .string()
    .min(1, { message: "Password is required" })
    .min(8, { message: "Password must be at least 8 characters" }),
}) satisfies z.ZodType<AccessToken>

type FormData = z.infer<typeof formSchema>

/** Staggers the entrance of each block (see auth-layout.css). */
const delay = (ms: number) => ({ "--rise-delay": `${ms}ms` }) as CSSProperties

// Icons sit inside the boxes on desktop only; the phone keeps the plain boxes.
const iconClass =
  "pointer-events-none absolute left-3 top-1/2 z-10 hidden size-4 -translate-y-1/2 text-muted-foreground transition-colors group-hover:text-foreground group-focus-within:text-primary lg:block"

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
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    mode: "onBlur",
    criteriaMode: "all",
    defaultValues: {
      username: "",
      password: "",
    },
  })

  const onSubmit = (data: FormData) => {
    if (loginMutation.isPending) return
    loginMutation.mutate(data)
  }

  return (
    <AuthLayout plain>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-6"
        >
          <div
            className="auth-rise relative flex flex-col items-center gap-2 text-center lg:gap-1"
            style={delay(60)}
          >
            {/* Above the title, out of the layout (absolute) so the form keeps its place. */}
            <span
              aria-hidden="true"
              className="absolute bottom-full left-1/2 mb-4 hidden size-12 -translate-x-1/2 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20 lg:flex"
            >
              <ShieldCheck className="size-6" />
            </span>
            <h1 className="text-2xl font-bold lg:tracking-tight">
              Staff Login
            </h1>
            <p className="hidden text-sm text-muted-foreground lg:block">
              Sign in to record attendance at CCS Student Council events.
            </p>
          </div>

          <div className="grid gap-4 lg:gap-5">
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem className="auth-rise" style={delay(120)}>
                  <FormLabel>Email</FormLabel>
                  <div className="group relative">
                    <Mail aria-hidden="true" className={iconClass} />
                    <FormControl>
                      <Input
                        data-testid="email-input"
                        placeholder="user@example.com"
                        type="email"
                        autoComplete="username"
                        className="lg:h-11 lg:bg-background lg:pl-10 lg:hover:border-ring/50"
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="auth-rise" style={delay(180)}>
                  <div className="flex items-center">
                    <FormLabel>Password</FormLabel>
                    {/* Phone: beside the label, as before. Desktop: under the box (below). */}
                    <RouterLink
                      to="/recover-password"
                      className="ml-auto text-sm underline-offset-4 hover:underline lg:hidden"
                    >
                      Forgot your password?
                    </RouterLink>
                  </div>
                  <div className="group relative">
                    <Lock aria-hidden="true" className={iconClass} />
                    <FormControl>
                      <PasswordInput
                        data-testid="password-input"
                        placeholder="Password"
                        autoComplete="current-password"
                        className="lg:h-11 lg:bg-background lg:pl-10"
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <div
              className="auth-rise hidden justify-end lg:flex"
              style={delay(210)}
            >
              <RouterLink
                to="/recover-password"
                className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
              >
                Forgot your password?
              </RouterLink>
            </div>

            <LoadingButton
              type="submit"
              className="auth-rise auth-cta lg:h-11 lg:hover:shadow-md"
              style={delay(240)}
              loading={loginMutation.isPending}
            >
              Log In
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
