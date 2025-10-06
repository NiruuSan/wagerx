"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getAllUsers, deleteUserAccount, unbanUser } from "@/lib/admin/actions"
import { ShieldCheck, Search, UserX, UserCheck, Trash2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

type User = {
  id: string
  email?: string
  username: string
  display_id: string | null
  created_at: string
  is_admin: boolean
  is_banned: boolean
  banned_at: string | null
  banned_reason: string | null
  wallets: Array<{
    balance: number
    public_key: string
  }> | null
}

function getUserDisplayName(user: User | null): string {
  if (!user) return "Unknown User"
  if (user.display_id) return user.display_id
  if (user.username) return user.username
  if (user.wallets && user.wallets.length > 0 && user.wallets[0]?.public_key) {
    const pubKey = user.wallets[0].public_key
    return `${pubKey.slice(0, 4)}...${pubKey.slice(-4)}`
  }
  if (user.email) {
    return user.email.split("@")[0]
  }
  return `${user.id.slice(0, 8)}...`
}

function getUserStatusBadge(user: User) {
  if (user.is_banned) {
    return (
      <Badge variant="destructive" className="gap-1">
        <UserX className="h-3 w-3" />
        Banned
      </Badge>
    )
  }

  // Check if user has a wallet
  if (!user.wallets || user.wallets.length === 0) {
    return (
      <Badge variant="outline" className="gap-1">
        Pending Setup
      </Badge>
    )
  }

  return (
    <Badge variant="default" className="gap-1">
      <UserCheck className="h-3 w-3" />
      Active
    </Badge>
  )
}

export function UsersManagement() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteReason, setDeleteReason] = useState("")
  const [actionLoading, setActionLoading] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadUsers()
  }, [])

  async function loadUsers() {
    try {
      setLoading(true)
      const data = await getAllUsers()
      setUsers(data)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to load users",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleDeleteUser() {
    if (!selectedUser || !deleteReason.trim()) return

    try {
      setActionLoading(true)
      await deleteUserAccount(selectedUser.id, deleteReason)

      const balanceMessage = selectedUser.wallets?.[0]?.balance
        ? ` ${Number(selectedUser.wallets[0].balance).toFixed(4)} SOL transferred to treasury.`
        : ""

      toast({
        title: "User Deleted",
        description: `${getUserDisplayName(selectedUser)} has been permanently deleted.${balanceMessage}`,
      })
      setDeleteDialogOpen(false)
      setDeleteReason("")
      setSelectedUser(null)
      await loadUsers()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete user",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleUnbanUser(user: User) {
    try {
      setActionLoading(true)
      await unbanUser(user.id)
      toast({
        title: "User Unbanned",
        description: `${user.username} has been unbanned successfully.`,
      })
      await loadUsers()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to unban user",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  const filteredUsers = users.filter(
    (user) =>
      user.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.display_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.wallets?.[0]?.public_key?.toLowerCase().includes(searchQuery.toLowerCase()),
  )

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>User Management</CardTitle>
          <CardDescription>View and manage all registered users</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search */}
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by username, email, or wallet..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-sm"
            />
          </div>

          {/* Users Table */}
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Loading users...</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User ID</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No users found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium font-mono">{getUserDisplayName(user)}</span>
                            {user.is_admin && (
                              <Badge variant="secondary" className="gap-1">
                                <ShieldCheck className="h-3 w-3" />
                                Admin
                              </Badge>
                            )}
                          </div>
                          {(!user.wallets || user.wallets.length === 0) && user.email && (
                            <div className="text-xs text-muted-foreground mt-1">{user.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          {user.wallets && user.wallets.length > 0 && user.wallets[0]?.balance !== undefined ? (
                            `${Number(user.wallets[0].balance).toFixed(4)} SOL`
                          ) : (
                            <span className="text-muted-foreground">No wallet</span>
                          )}
                        </TableCell>
                        <TableCell>{getUserStatusBadge(user)}</TableCell>
                        <TableCell>{new Date(user.created_at).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          {!user.is_admin && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setSelectedUser(user)
                                setDeleteDialogOpen(true)
                              }}
                              disabled={actionLoading}
                            >
                              <Trash2 className="h-4 w-4 mr-1" />
                              Delete
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 pt-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Users</CardDescription>
                <CardTitle className="text-2xl">{users.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active Users</CardDescription>
                <CardTitle className="text-2xl">{users.filter((u) => !u.is_banned).length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Banned Users</CardDescription>
                <CardTitle className="text-2xl">{users.filter((u) => u.is_banned).length}</CardTitle>
              </CardHeader>
            </Card>
          </div>
        </CardContent>
      </Card>

      {/* Delete User Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User Account</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete {getUserDisplayName(selectedUser)}? This action cannot be
              undone.
              {selectedUser?.wallets?.[0]?.balance && Number(selectedUser.wallets[0].balance) > 0 && (
                <span className="block mt-2 font-semibold text-destructive">
                  Their balance of {Number(selectedUser.wallets[0].balance).toFixed(4)} SOL will be transferred to the
                  treasury.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="delete-reason">Reason for deletion</Label>
              <Textarea
                id="delete-reason"
                placeholder="Enter the reason for deleting this user account..."
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteUser} disabled={!deleteReason.trim() || actionLoading}>
              {actionLoading ? "Deleting..." : "Delete Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
