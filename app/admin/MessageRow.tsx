"use client";

import { useState, type ReactNode } from "react";

// A message row that greys out and is saved as read the first time it is opened.
export default function MessageRow({ id, read, open, summary, children }: { id: number; read: boolean; open?: boolean; summary: ReactNode; children: ReactNode }) {
  const [isRead, setRead] = useState(read);
  return (
    <details
      id={`m${id}`}
      open={open}
      data-read={isRead || undefined}
      className="group border-b border-line last:border-b-0 data-read:[&>summary]:opacity-60"
      onToggle={(e) => {
        if (!e.currentTarget.open || isRead) return;
        setRead(true);
        const body = new FormData();
        body.set("id", String(id));
        fetch("/api/admin/read/", { method: "POST", body }).catch(() => setRead(false));
      }}
    >
      {summary}
      {children}
    </details>
  );
}
