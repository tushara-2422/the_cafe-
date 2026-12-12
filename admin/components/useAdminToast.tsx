/* A short message at the bottom of the screen after an action, e.g. "Spanish Latte saved". It hides itself after 3 seconds. */
import { useCallback, useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import styles from "./AdminToast.module.css";

export function useAdminToast() {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const showToast = useCallback((text: string) => setMessage({ text, id: Date.now() }), []);

  const toast = (
    <div className={styles["toast-area"]} role="status" aria-live="polite">
      {message && (
        <p key={message.id} className={styles["toast-message"]}>
          <CircleCheck aria-hidden="true" strokeWidth={1.8} />
          {message.text}
        </p>
      )}
    </div>
  );
  return { toast, showToast };
}
