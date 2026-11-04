"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { deleteUserAccountAction } from "@/app/actions/adminControls";

/** Superadmin hard delete of one person's login and profile, behind a confirmation dialog. */
export function AdminUserDeleteButton({
  userId,
  companyId,
  deleteLabel,
  confirmMessage
}: {
  userId: string;
  companyId: string;
  deleteLabel: string;
  confirmMessage: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={buttonClass({ variant: "ghost", size: "sm" })} type="button" onClick={() => setOpen(true)}>
        {deleteLabel}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={deleteLabel}>
        <p>{confirmMessage}</p>
        <form action={deleteUserAccountAction}>
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="companyId" value={companyId} />
          <div className="lp-form-actions">
            <button className={buttonClass({ variant: "primary" })} type="submit">
              {deleteLabel}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
