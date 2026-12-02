"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  createOrganization,
  updateOrganization,
  deleteOrganization,
} from "@/lib/actions/organizations";

type OrgData = {
  id: string;
  name: string;
  domain: string | null;
  verified: boolean;
  _count: { sponsors: number };
};

export function OrgManager({ organizations }: { organizations: OrgData[] }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDomain, setEditDomain] = useState("");
  const router = useRouter();

  function handleCreate() {
    if (!newName.trim()) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await createOrganization({
        name: newName.trim(),
        domain: newDomain.trim() || undefined,
      });
      if (result.error) setError(result.error);
      else {
        setMessage("Organization created");
        setNewName("");
        setNewDomain("");
        router.refresh();
      }
    });
  }

  function handleUpdate(id: string) {
    if (!editName.trim()) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await updateOrganization(id, {
        name: editName.trim(),
        domain: editDomain.trim() || undefined,
      });
      if (result.error) setError(result.error);
      else {
        setMessage("Organization updated");
        setEditingId(null);
        router.refresh();
      }
    });
  }

  function handleDelete(id: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await deleteOrganization(id);
      if (result.error) setError(result.error);
      else {
        setMessage("Organization deleted");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-green-500/50 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add Organization</CardTitle>
          <CardDescription>Register a company or institution</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            placeholder="Organization name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Input
            placeholder="Domain (optional, e.g. acme.com)"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
          />
          <Button disabled={isPending || !newName.trim()} onClick={handleCreate}>
            Create
          </Button>
        </CardContent>
      </Card>

      {organizations.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">
          No organizations yet.
        </p>
      ) : (
        organizations.map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                {editingId === org.id ? (
                  <div className="flex-1 space-y-2">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Organization name"
                    />
                    <Input
                      value={editDomain}
                      onChange={(e) => setEditDomain(e.target.value)}
                      placeholder="Domain (optional)"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" disabled={isPending} onClick={() => handleUpdate(org.id)}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {org.name}
                        {org.verified && (
                          <Badge variant="default" className="text-xs">Verified</Badge>
                        )}
                      </CardTitle>
                      <CardDescription>
                        {org.domain && <span>{org.domain} · </span>}
                        {org._count.sponsors} sponsorship{org._count.sponsors !== 1 ? "s" : ""}
                      </CardDescription>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(org.id);
                          setEditName(org.name);
                          setEditDomain(org.domain ?? "");
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={isPending}
                        onClick={() => handleDelete(org.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </CardHeader>
          </Card>
        ))
      )}
    </div>
  );
}
