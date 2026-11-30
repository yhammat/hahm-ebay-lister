"use client";

import { useEffect, useRef, useState } from "react";
import {
  DRIVE_IMAGE_TYPES,
  driveApiKey,
  driveClientId,
  drivePhotoSource,
  driveProjectNumber,
  type DrivePhoto,
  type RemotePhoto,
} from "@/lib/google-drive";

interface PickerView {
  setMimeTypes(types: string): PickerView;
}
interface PickerBuilder {
  addView(view: PickerView): PickerBuilder;
  enableFeature(feature: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setOrigin(origin: string): PickerBuilder;
  setCallback(callback: (result: { action: string; docs?: DrivePhoto[] }) => void): PickerBuilder;
  build(): { setVisible(visible: boolean): void };
}

type GoogleWindow = Window & {
  gapi?: { load: (module: string, options: { callback: () => void; onerror: () => void; timeout: number; ontimeout: () => void }) => void };
  google?: {
    picker?: {
      DocsView: new () => PickerView;
      PickerBuilder: new () => PickerBuilder;
      Feature: { MULTISELECT_ENABLED: string };
      Action: { PICKED: string; CANCEL: string; ERROR: string };
    };
    accounts?: { oauth2: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: { access_token?: string; scope?: string }) => void;
        error_callback: (error: { type: string }) => void;
      }) => { requestAccessToken: (options: { prompt: string }) => void };
    } };
  };
};

const scope = "https://www.googleapis.com/auth/drive.file";
let scriptsReady: Promise<void> | undefined;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error("Could not load Google Drive. Check your connection and retry."));
    };
    const timeout = setTimeout(fail, 15_000);
    script.src = src;
    script.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    script.onerror = fail;
    document.head.append(script);
  });
}

function loadPicker() {
  const browser = window as GoogleWindow;
  scriptsReady ??= Promise.all([
    browser.gapi ? undefined : loadScript("https://apis.google.com/js/api.js"),
    browser.google?.accounts ? undefined : loadScript("https://accounts.google.com/gsi/client"),
  ]).then(() =>
    new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("Could not load the Google Drive picker. Try again."));
      if (!browser.gapi) return fail();
      browser.gapi.load("picker", { callback: resolve, onerror: fail, timeout: 15_000, ontimeout: fail });
    }),
  ).catch((error) => {
    scriptsReady = undefined;
    throw error;
  });
  return scriptsReady;
}

export function GoogleDriveImport({
  disabled,
  onImport,
}: {
  disabled: boolean;
  onImport: (photos: RemotePhoto[]) => Promise<void>;
}) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const importPhotos = useRef(onImport);

  useEffect(() => { importPhotos.current = onImport; }, [onImport]);

  useEffect(() => {
    let mounted = true;
    loadPicker().then(() => {
      if (mounted) setReady(true);
    }).catch((cause: Error) => {
      if (mounted) setError(cause.message);
    });
    return () => { mounted = false; };
  }, []);

  function open() {
    setError("");
    setBusy(true);
    const fail = (message: string) => {
      setError(message);
      setBusy(false);
    };
    if (!ready) {
      void loadPicker().then(() => {
        setReady(true);
        setBusy(false);
      }).catch((cause: Error) => fail(cause.message));
      return;
    }
    const google = (window as GoogleWindow).google;
    const picker = google?.picker;
    const oauth = google?.accounts?.oauth2;
    if (!picker || !oauth) return fail("Google Drive is unavailable. Reload this page to retry.");

    try {
      const client = oauth.initTokenClient({
        client_id: driveClientId,
        scope,
        error_callback: ({ type }) => {
          if (type === "popup_closed") setBusy(false);
          else fail("Google sign-in could not open. Allow pop-ups and try again.");
        },
        callback: ({ access_token: token, scope: granted }) => {
          if (!token || !granted?.split(" ").includes(scope)) {
            return fail("Allow access to your selected files to import photos from Google Drive.");
          }
          try {
            new picker.PickerBuilder()
              .addView(new picker.DocsView().setMimeTypes(DRIVE_IMAGE_TYPES))
              .enableFeature(picker.Feature.MULTISELECT_ENABLED)
              .setAppId(driveProjectNumber)
              .setDeveloperKey(driveApiKey)
              .setOAuthToken(token)
              .setOrigin(window.location.origin)
              .setCallback(({ action, docs }) => {
                if (action === picker.Action.CANCEL) setBusy(false);
                if (action === picker.Action.ERROR) fail("Google Drive could not open the photo picker.");
                if (action === picker.Action.PICKED) {
                  const photos = (docs ?? []).filter((photo) =>
                    DRIVE_IMAGE_TYPES.split(",").includes(photo.mimeType),
                  );
                  if (photos.length === 0) return fail("Choose JPG, PNG, or WebP photos.");
                  void importPhotos.current(photos.map((photo) => drivePhotoSource(photo, token)))
                    .then(() => setBusy(false))
                    .catch(() => fail("Could not import the selected photos. Try again."));
                }
              })
              .build()
              .setVisible(true);
          } catch {
            fail("Google Drive could not open the photo picker.");
          }
        },
      });
      client.requestAccessToken({ prompt: "" });
    } catch {
      fail("Google sign-in could not start. Try again.");
    }
  }

  return (
    <>
      <button type="button" className="btn btn-ghost" disabled={disabled || busy}
        onClick={open} style={{ marginTop: 12 }}>
        {busy ? "Opening or importing from Google Drive…" : "Import from Google Drive"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
