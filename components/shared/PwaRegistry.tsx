"use client";

import { useEffect } from "react";

export function PwaRegistry() {
  useEffect(() => {
    const win = window as unknown as { __deferredPwaPrompt?: Event | null };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      win.__deferredPwaPrompt = e;
      window.dispatchEvent(new CustomEvent("pwa:prompt-ready"));
    };

    const handleAppInstalled = () => {
      win.__deferredPwaPrompt = null;
      window.dispatchEvent(new CustomEvent("pwa:app-installed"));
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    if (!("serviceWorker" in navigator)) {
      return () => {
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
        window.removeEventListener("appinstalled", handleAppInstalled);
      };
    }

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
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      window.removeEventListener("admin:master-refresh", checkUpdate);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
