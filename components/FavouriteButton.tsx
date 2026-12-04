"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { HeartIcon } from "@/components/ui/HeartIcon";
import styles from "./FavouriteFeedback.module.css";

type Props = {
  isFavourite: boolean;
  onToggle: () => void;
  className?: string;
  iconClassName?: string;
};

export default function FavouriteButton({ isFavourite, onToggle, className = "", iconClassName = "h-6 w-6" }: Props) {
  const label = isFavourite ? "Remove from favourites" : "Add to favourites";
  const heart = useRef<HTMLSpanElement>(null);
  const previous = useRef(isFavourite);

  useEffect(() => {
    if (previous.current === isFavourite) return;
    previous.current = isFavourite;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const animation = heart.current?.animate?.(
      [{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }],
      { duration: 250, easing: "ease-in-out" },
    );
    return () => animation?.cancel();
  }, [isFavourite]);

  return (
    <Button variant="secondary" size="icon" className={`group/favourite ${className}`} title={label} aria-label={label} aria-pressed={isFavourite} onClick={onToggle}>
      <span ref={heart} className="block">
        <HeartIcon filled={isFavourite} className={`${styles.heart} ${iconClassName} ${isFavourite ? "text-danger" : "text-text-muted group-hover/favourite:fill-current group-hover/favourite:text-on-primary"}`} />
      </span>
    </Button>
  );
}
