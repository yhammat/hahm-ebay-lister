"use client";

import { useState } from "react";

const EXTENSION_ID = "lgaalbhbmklfbicpcmgcpaeaiakbckck";

interface ExtensionRuntime {
  sendMessage: (id: string, message: unknown) => Promise<{ ok: boolean }>;
}

interface Props {
  title: string;
  description: string;
  price: number | undefined;
}

export function FacebookMarketplaceButton({
  title,
  description,
  price,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function openMarketplace() {
    if (
      !title.trim() ||
      !description.trim() ||
      price === undefined ||
      !Number.isFinite(price) ||
      price < 0.01
    ) {
      setStatus("Enter a title, description, and price of at least $0.01.");
      return;
    }

    const runtime = (
      window as Window & {
        chrome?: { runtime?: ExtensionRuntime };
      }
    ).chrome?.runtime;

    setBusy(true);
    setStatus("");
    try {
      const response = await runtime?.sendMessage(EXTENSION_ID, {
        type: "fill-marketplace-listing",
        draft: {
          title: title.trim(),
          description: description.trim(),
          price: price.toFixed(2),
        },
      });
      setStatus(
        response?.ok
          ? "Marketplace opened. Check the extension icon for fill status."
          : response
            ? "Marketplace could not open. Check your draft and try again."
            : "Install the Listing Writer extension in desktop Chrome, then reload this page.",
      );
    } catch {
      setStatus(
        "Check that the Listing Writer extension is installed and enabled in desktop Chrome, then reload this page.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="result-field">
      <button
        className="btn btn-primary"
        type="button"
        onClick={openMarketplace}
        disabled={busy}
      >
        {busy ? "Opening Marketplace…" : "Fill Facebook Listing"}
      </button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
