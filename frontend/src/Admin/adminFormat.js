import { useEffect, useState } from "react";

export const money = (value) => `₹${Number(value || 0).toFixed(2)}`;
export const dateTime = (value) => (value ? new Date(value).toLocaleString() : "—");
export const date = (value) => (value ? new Date(value).toLocaleDateString() : "—");
export const orderNumber = (id) => `#ORD${String(id).padStart(4, "0")}`;

/** Debounce a value so typing in a search box doesn't fire a request per key. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
