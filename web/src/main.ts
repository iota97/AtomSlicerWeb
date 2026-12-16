import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("/sw.js");
      console.log("Service Worker registered!");

      const promptsUser = /firefox/i.test(navigator.userAgent);
      if (!promptsUser && navigator.storage?.persist && !(await navigator.storage.persisted())) {
        const granted = await navigator.storage.persist();
        console.log("Persistent storage " + (granted ? "granted" : "not granted"));
      }
    } catch (error) {
      console.error("Service Worker registration failed:", error);
    }
  });
}