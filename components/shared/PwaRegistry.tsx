"use client";

import { useEffect } from "react";

export function PwaRegistry() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let regRef: ServiceWorkerRegistration | null = null;
    const registerSW = () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          regRef = registration;
          registration.update().catch(() => {});
          console.log("Service Worker registered and update checked: ", registration.scope);
        })
        .catch((err) => {
          console.log("Service Worker registration failed: ", err);
        });
    };

    if (document.readyState === "complete") {
      registerSW();
    } else {
      window.addEventListener("load", registerSW, { once: true });
    }

    const checkUpdate = () => {
      regRef?.update().catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") checkUpdate();
    };

    window.addEventListener("admin:master-refresh", checkUpdate);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      window.removeEventListener("admin:master-refresh", checkUpdate);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
