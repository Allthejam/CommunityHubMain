

'use server';

import { randomUUID } from 'crypto';
import { initializeAdminApp, DEFAULT_STORAGE_BUCKET } from "@/firebase/admin-app";
import { getStorage } from 'firebase-admin/storage';

type ActionResponse = {
  success: boolean;
  error?: string;
  url?: string;
  path?: string;
};

async function saveBufferToStorage(buffer: Buffer, path: string, contentType: string): Promise<{ url: string; path: string }> {
  const { adminApp } = initializeAdminApp();
  const bucket = getStorage(adminApp).bucket(DEFAULT_STORAGE_BUCKET);
  const cleanPath = path.replace(/^\/+/, '');
  const downloadToken = randomUUID();
  const file = bucket.file(cleanPath);

  await file.save(buffer, {
    resumable: false,
    metadata: {
      contentType,
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
  });

  // Best-effort legacy public ACL (harmlessly ignored when Uniform Bucket-Level Access is active)
  await file.makePublic().catch(() => {});

  const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(cleanPath)}?alt=media&token=${downloadToken}`;
  return { url: publicUrl, path: cleanPath };
}

export async function uploadAudioAction(params: {
  base64Data: string;
  path: string;
}): Promise<ActionResponse> {
  const { base64Data, path } = params;

  if (!base64Data || !path) {
    return { success: false, error: 'Base64 data and path are required.' };
  }

  try {
    const match = base64Data.match(/^data:(audio\/[a-zA-Z0-9.+_-]+);base64,([\s\S]*)$/);
    if (!match) {
      return { success: false, error: 'Invalid data URI format.' };
    }
    const contentType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const saved = await saveBufferToStorage(buffer, path, contentType);

    return { success: true, url: saved.url, path: saved.path };
  } catch (error: any) {
    console.error("Error uploading audio:", error);
    return { success: false, error: error.message || 'Failed to upload audio file.' };
  }
}

export async function uploadImageAction(params: {
  base64Data: string;
  path: string;
}): Promise<ActionResponse> {
  const { base64Data, path } = params;

  if (!base64Data || !path) {
    return { success: false, error: 'Base64 data and path are required.' };
  }

  try {
    const match = base64Data.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,([\s\S]*)$/);
    if (!match) {
      return { success: false, error: 'Invalid data URI format.' };
    }
    const contentType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const saved = await saveBufferToStorage(buffer, path, contentType);

    return { success: true, url: saved.url, path: saved.path };
  } catch (error: any) {
    console.error("Error uploading image:", error);
    return { success: false, error: error.message || 'Failed to upload image file.' };
  }
}

export async function uploadPdfAction(params: {
  base64Data: string;
  path: string;
}): Promise<ActionResponse> {
  const { base64Data, path } = params;

  if (!base64Data || !path) {
    return { success: false, error: 'Base64 data and path are required.' };
  }

  try {
    const match = base64Data.match(/^data:(application\/pdf);base64,([\s\S]*)$/);
    if (!match) {
      return { success: false, error: 'Invalid PDF data URI format.' };
    }
    const contentType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const saved = await saveBufferToStorage(buffer, path, contentType);

    return { success: true, url: saved.url, path: saved.path };
  } catch (error: any) {
    console.error("Error uploading PDF:", error);
    return { success: false, error: error.message || 'Failed to upload PDF file.' };
  }
}
