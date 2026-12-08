import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import {
  type Body_login_login_access_token as AccessToken,
  LoginService,
  type UserPublic,
  type UserRegister,
  UsersService,
} from "@/client"
import { clearOfflineAccount } from "@/data/account"
import { clearRemembered, saveRemembered } from "@/lib/rememberLogin"
import { holdWhileOpening, startSealReveal } from "@/lib/sealReveal"
import { handleError } from "@/utils"
import useCustomToast from "./useCustomToast"

const isLoggedIn = () => {
  return localStorage.getItem("access_token") !== null
}

const useAuth = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showErrorToast } = useCustomToast()

  const { data: user } = useQuery<UserPublic | null, Error>({
    queryKey: ["currentUser"],
    queryFn: async () => (await UsersService.readUserMe()).data,
    enabled: isLoggedIn(),
  })

  const signUpMutation = useMutation({
    mutationFn: (data: UserRegister) =>
      UsersService.registerUser({ body: data }),
    onSuccess: () => {
      navigate({ to: "/login" })
    },
    onError: handleError.bind(showErrorToast),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] })
    },
  })

  // After a successful sign-in: the seal flies to the middle and grows over the screen
  // (lib/sealReveal.ts), the app opens underneath, then the cover fades. With reduced motion, a
  // hidden seal (phone) or any drawing problem there is no animation and no delay. The cover is
  // always removed, whatever happens while it is held.
  const enterApp = async () => {
    const open = () => navigate({ to: "/" })
    const reveal = startSealReveal()
    if (!reveal) {
      void open()
      return
    }
    try {
      await reveal.covered
      await holdWhileOpening(open())
    } finally {
      reveal.finish()
    }
  }

  // `remember` is the sign-in page's "Remember password" box. It is acted on only after the
  // server accepted the password, and never sent to the server.
  const login = async ({
    remember,
    ...data
  }: AccessToken & { remember?: boolean }) => {
    let response: Awaited<ReturnType<typeof LoginService.loginAccessToken>>
    try {
      response = await LoginService.loginAccessToken({ body: data })
    } catch (error) {
      // Refused (wrong or changed password): forget the saved copy so it is not offered again.
      const status = (error as { response?: { status?: number } })?.response
        ?.status
      if (status === 400 || status === 401) await clearRemembered()
      throw error
    }
    if (remember) {
      await saveRemembered({ email: data.username, password: data.password })
    } else {
      await clearRemembered()
    }
    // Clear cached account identity before switching sessions. The scanner
    // route will bind the new token to a server-verified user ID.
    clearOfflineAccount()
    queryClient.removeQueries()
    localStorage.setItem("access_token", response.data.access_token)
  }

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: async () => {
      await enterApp()
    },
    // No toast here: the sign-in page shows its own one, see routes/login.tsx.
  })

  const logout = () => {
    clearOfflineAccount()
    localStorage.removeItem("access_token")
    // Do not leave another user's data in the in-memory query cache.
    queryClient.removeQueries()
    navigate({ to: "/login" })
  }

  return {
    signUpMutation,
    loginMutation,
    logout,
    user,
  }
}

export { isLoggedIn }
export default useAuth
