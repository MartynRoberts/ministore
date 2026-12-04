"use client";

import { useEffect, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/Button";

type Props = Omit<ButtonProps, "onClick" | "children"> & {
  onAdd: () => Promise<boolean> | void;
  available?: boolean;
};

export default function AddToBasketButton({ onAdd, available = true, disabled, ...props }: Props) {
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [added]);

  async function add() {
    if (adding) return;
    setAdding(true);
    setAdded(false);
    try {
      if (await onAdd()) setAdded(true);
    } finally {
      setAdding(false);
    }
  }

  return (
    <Button {...props} disabled={disabled || !available} aria-disabled={adding || undefined} onClick={add}>
      <span aria-live="polite">
        {!available ? "Out of stock" : adding ? "Adding…" : added ? <><span aria-hidden="true">✓ </span>Added</> : "Add to basket"}
      </span>
    </Button>
  );
}
