import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { isAdmin } from "@/lib/admin/actions"
import { AdminContent } from "@/components/admin/admin-content"

export default async function AdminPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  const admin = await isAdmin()

  if (!admin) {
    redirect("/dashboard")
  }

  return <AdminContent />
}
