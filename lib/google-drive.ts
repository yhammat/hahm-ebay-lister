export const driveClientId = process.env.NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID ?? "";
export const driveApiKey = process.env.NEXT_PUBLIC_GOOGLE_DRIVE_API_KEY ?? "";
export const driveProjectNumber = process.env.NEXT_PUBLIC_GOOGLE_DRIVE_PROJECT_NUMBER ?? "";
export const driveEnabled = Boolean(driveClientId && driveApiKey && driveProjectNumber);

export const DRIVE_IMAGE_TYPES = "image/jpeg,image/png,image/webp";

export interface DrivePhoto {
  id: string;
  name: string;
  mimeType: string;
  resourceKey?: string;
}

export interface RemotePhoto {
  name: string;
  download: () => Promise<File>;
}

export function drivePhotoSource(photo: DrivePhoto, token: string): RemotePhoto {
  return {
    name: photo.name,
    async download() {
      const headers = new Headers({ Authorization: `Bearer ${token}` });
      if (photo.resourceKey) {
        headers.set("X-Goog-Drive-Resource-Keys", `${photo.id}/${photo.resourceKey}`);
      }
      const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(photo.id)}?alt=media&supportsAllDrives=true`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (response.status === 401) {
        throw new Error("Google access expired. Reopen the picker to import this photo.");
      }
      if (!response.ok) throw new Error(`Drive download failed (${response.status}).`);
      const blob = await response.blob();
      return new File([blob], photo.name, { type: photo.mimeType });
    },
  };
}
