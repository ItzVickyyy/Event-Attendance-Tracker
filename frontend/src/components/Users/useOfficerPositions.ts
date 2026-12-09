import { useQuery } from "@tanstack/react-query"
import { UsersService } from "@/client"
import { comparePositions } from "./shared"

/** Officer positions in council order. */
export function useOfficerPositions() {
  const query = useQuery({
    queryKey: ["officer-positions"],
    queryFn: async () => (await UsersService.listOfficerPositions()).data,
  })
  const positions = [...(query.data?.data ?? [])].sort(comparePositions)
  return { ...query, positions }
}
