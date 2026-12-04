"use client";
import { Button } from "../button/Button";
import { useControllableState } from "../../utilities/useControllableState";
import { Dialog, type DialogProps } from "../dialog/Dialog";
export interface AlertDialogProps
  extends Omit<
    DialogProps,
    "actions" | "role" | "hideClose" | "closeOnBackdrop"
  > {
  description: string;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: "neutral" | "danger";
}
export function AlertDialog({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  onConfirm,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmTone = "danger",
  busy = false,
  ...props
}: AlertDialogProps) {
  const [open, setOpen] = useControllableState(
    controlled,
    defaultOpen,
    onOpenChange,
  );
  const close = () => setOpen(false);
  return (
    <Dialog
      {...props}
      open={open}
      onOpenChange={setOpen}
      busy={busy}
      role="alertdialog"
      hideClose
      closeOnBackdrop={false}
      actions={
        <>
          <Button disabled={busy} autoFocus onClick={close}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmTone === "danger" ? "destructive" : "primary"}
            disabled={busy}
            onClick={() => {
              onConfirm();
              if (controlled === undefined) close();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
