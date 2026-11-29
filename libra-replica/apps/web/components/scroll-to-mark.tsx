"use client";
import { useEffect } from "react";

export function ScrollToMark() {
  useEffect(() => {
    const el = document.getElementById("passage");
    el?.scrollIntoView({ block: "center" });
  }, []);
  return null;
}
