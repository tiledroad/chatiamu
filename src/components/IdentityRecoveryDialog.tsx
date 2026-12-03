import { useState } from "react";
import type { ReactElement } from "react";
import { Copy, KeyRound, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { copyToClipboard } from "@/lib/clipboard";

type IdentityRecoveryDialogProps = {
  code: string;
  onClose: () => void;
};

export function IdentityRecoveryDialog({
  code,
  onClose,
}: IdentityRecoveryDialogProps): ReactElement {
  const [copyMessage, setCopyMessage] = useState("");

  async function copyRecoveryCode(): Promise<void> {
    const result = await copyToClipboard(code);
    setCopyMessage(
      result === "copied"
        ? "Recovery code copied."
        : result === "manual"
          ? "Copy the code from the prompt."
          : "Copy isn’t available on this device.",
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent className="identity-recovery-dialog">
        <DialogHeader>
          <div className="identity-recovery-emblem" aria-hidden="true">
            <ShieldCheck />
          </div>
          <DialogTitle>Save your recovery code</DialogTitle>
          <DialogDescription>
            Keep this somewhere private. Anyone with this code can reset your password. It is shown
            once, and creating a new code replaces this one.
          </DialogDescription>
        </DialogHeader>
        <div className="recovery-code-panel">
          <KeyRound aria-hidden="true" />
          <code className="recovery-code-value">{code}</code>
        </div>
        <Button variant="outline" className="recovery-copy-button" onClick={() => void copyRecoveryCode()}>
          <Copy aria-hidden="true" /> Copy recovery code
        </Button>
        <p className="recovery-copy-message" role="status" aria-live="polite">
          {copyMessage}
        </p>
        <p className="recovery-warning">
          If you lose your password and this code, you may permanently lose access to your account.
        </p>
        <DialogFooter>
          <Button variant="brand" onClick={onClose}>
            I’ve saved my code
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}