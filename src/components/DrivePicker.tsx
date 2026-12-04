"use client";

import { useState } from "react";

// "Choose from Google Drive" for statement uploads. Uses Google's own Drive
// picker. The access token comes from Google Identity Services in the browser
// and only covers the files the user picks (drive.file scope). It is separate
// from the Gmail sign-in, never sent to our server, and dropped when the page
// closes. The picked PDF is downloaded in the browser and handed to the upload
// form, so the rest of the upload (password, reading) is unchanged.

type TokenResponse = { access_token?: string; error?: string };
type TokenClient = { callback: (r: TokenResponse) => void; requestAccessToken: (o?: { prompt?: string }) => void };
type TokenClientConfig = {
  client_id: string;
  scope: string;
  callback: (r: TokenResponse) => void;
  error_callback?: (e: { type?: string; message?: string }) => void;
};
type PickerDoc =Record<string, string>;
type PickerData = Record<string, unknown>;

declare global {
  interface Window {
    gapi?: { load: (lib: string, cb: () => void) => void };
    google?: {
      accounts?: { oauth2: { initTokenClient: (o: TokenClientConfig) => TokenClient } };
      // The Picker API has no published types; only the members used below.
      picker?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };
  }
}

const SCOPE = "https://www.googleapis.com/auth/drive.file";

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
}

async function loadGoogle() {
  await Promise.all([loadScript("https://apis.google.com/js/api.js"), loadScript("https://accounts.google.com/gsi/client")]);
  await new Promise<void>((resolve) => window.gapi!.load("picker", resolve));
}

let token: { value: string; expires: number } | null = null;

function getToken(clientId: string) {
  return new Promise<string>((resolve, reject) => {
    if (token && token.expires > Date.now()) return resolve(token.value);
    const client = window.google!.accounts!.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error || "Google did not give access."));
        token = { value: r.access_token, expires: Date.now() + 50 * 60_000 };
        resolve(r.access_token);
      },
      // The Google window was blocked or closed before access was given.
      error_callback: (e) =>
        reject(
          new Error(
            e.type === "popup_failed_to_open"
              ? "Your browser blocked the Google window. Allow pop-ups for this site and try again."
              : "Google Drive was closed before access was given.",
          ),
        ),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

function pick(accessToken: string, apiKey: string, appId: string) {
  return new Promise<PickerDoc | null>((resolve) => {
    const p = window.google!.picker;
    const view = new p.DocsView(p.ViewId.DOCS).setMimeTypes("application/pdf").setMode(p.DocsViewMode.LIST);
    new p.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setTitle("Choose a statement PDF")
      .setCallback((data: PickerData) => {
        const action = data[p.Response.ACTION];
        if (action === p.Action.PICKED) resolve((data[p.Response.DOCUMENTS] as PickerDoc[])[0]);
        else if (action === p.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

export function DrivePicker({ clientId, apiKey, onFile }: { clientId: string; apiKey: string; onFile: (file: File) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    setError(null);
    try {
      setBusy("Opening Drive...");
      await loadGoogle();
      const accessToken = await getToken(clientId);
      const p = window.google!.picker;
      setBusy(null);
      const doc = await pick(accessToken, apiKey, clientId.split("-")[0]);
      if (!doc) return;
      setBusy("Downloading...");
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc[p.Document.ID])}?alt=media`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(`Drive would not send that file (${res.status}).`);
      const blob = await res.blob();
      const name = doc[p.Document.NAME] || "statement.pdf";
      onFile(new File([blob], name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`, { type: "application/pdf" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open Google Drive.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <button type="button" onClick={choose} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline-offset-2 hover:underline disabled:opacity-60">
        <svg viewBox="0 0 87.3 78" className="h-4 w-4" aria-hidden>
          <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
          <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
          <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
          <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
          <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
          <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
        </svg>
        {busy ?? "Choose from Google Drive"}
      </button>
      {error && <span className="text-xs font-semibold text-warn">{error}</span>}
    </span>
  );
}
