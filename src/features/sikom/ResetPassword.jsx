import React, { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
export default function ResetPassword() {
  const [ready, setReady] = useState(false),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    supabase.auth
      .getSession()
      .then(({ data }) =>
        setReady(!!data.session && (recovery || !!sessionStorage.getItem("sikom-recovery"))),
      );
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        sessionStorage.setItem("sikom-recovery", "true");
        setReady(true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else {
      sessionStorage.removeItem("sikom-recovery");
      setDone(true);
    }
  }
  return (
    <AuthLayout icon={Lock} title="Set a new password" subtitle="Secure your SISHUM account">
      {done ? (
        <p>
          Your password has been updated.{" "}
          <a href="/dashboard" className="text-primary">
            Continue to SISHUM
          </a>
        </p>
      ) : ready ? (
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Label htmlFor="confirm-password">Confirm password</Label>
          <Input
            id="confirm-password"
            type="password"
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <Button disabled={busy} className="w-full">
            {busy ? "Saving…" : "Update password"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Open the password recovery link from your email.{" "}
          <a href="/forgot-password" className="text-primary">
            Request a new link
          </a>
        </p>
      )}
    </AuthLayout>
  );
}
