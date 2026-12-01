# Listing Writer for Facebook Marketplace

## Install on desktop Chrome

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and select this `extensions/facebook-marketplace` folder.
3. Pin **Listing Writer for Facebook Marketplace** to the toolbar so you can see its status.
4. Sign in to Facebook in the same Chrome profile. Reload Listing Writer after installing the extension.

## Fill a listing

Open a completed draft in Listing Writer. Confirm the title, asking price, and description, then click **Fill Facebook Listing**. Review the fields on the Marketplace item form. Add photos, choose the category, condition, and pickup details, and publish when ready.

The extension icon shows **OK** if all three fields match the draft and **!** if you need to check any fields. Hover over the icon for details. Existing text is preserved. If Facebook asks you to sign in, sign in and then click the button again from Listing Writer. The form matching currently uses English labels.

## Supported app addresses

The extension accepts requests from `https://hahm-ebay-lister-swart.vercel.app` and `http://localhost:3000`. For another deployment, add its exact origin followed by `/*` to `externally_connectable.matches` in `manifest.json` and reload the extension. Keep the manifest's public key so Listing Writer can continue to use the same extension ID.
