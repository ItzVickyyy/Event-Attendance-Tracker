import { toast } from "sonner"

// A toast is immediate feedback for the person who just acted: one short
// line, because the icon and the coloured edge already say success or error.
const useCustomToast = () => {
  const showSuccessToast = (message: string) => {
    toast.success(message, { duration: 3000 })
  }

  const showErrorToast = (message: string) => {
    // Errors stay longer: there is something to read and possibly act on.
    toast.error(message, { duration: 6000 })
  }

  return { showSuccessToast, showErrorToast }
}

export default useCustomToast
