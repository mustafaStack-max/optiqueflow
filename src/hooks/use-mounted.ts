"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/** هل اكتمل الترطيب على العميل؟ — لتفادي فروق SSR عند قراءة الثيم أو localStorage */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
