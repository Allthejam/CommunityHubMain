'use server';

import { randomUUID } from 'crypto';
import { ai } from '@/ai/genkit';
import { initializeAdminApp, DEFAULT_STORAGE_BUCKET } from '@/firebase/admin-app';
import { Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { PODCAST_CHAPTERS } from '@/lib/why-not-podcast-data';
import { uploadAudioAction } from './storageActions';

const ADMIN_UIDS = new Set([
  'gx82VTPZkPTCHA4A7QV1WBpJ2802',
  'pDyUjgP0F5Z3fY4eEGoKddgPpr93',
  'YVSK7VIB0nT4ISQT5dGm7oyRxKH3',
  'rTWrMNBUJBXnSSxQHw6Mh96NUrm1',
  'VpVV4crlUyfcr2iN01iSvzUqRUn1',
]);

const ADMIN_EMAILS = new Set([
  'allan_jamieson@outlook.com',
  'west2uk@hotmail.co.uk',
  'a.jamieson@my-community-hub.co.uk',
  'info@my-community-hub.co.uk',
]);

const ADMIN_ROLES = new Set([
  'admin',
  'owner',
  'administrator',
  'superadmin',
  'president',
  'support-specialist',
  'support',
]);

async function verifyIsPlatformAdmin(userId: string): Promise<boolean> {
  if (!userId) return false;
  if (ADMIN_UIDS.has(userId)) return true;

  try {
    const { firestore } = initializeAdminApp();
    const userDoc = await firestore.collection('users').doc(userId).get();
    if (!userDoc.exists) return false;
    const data = userDoc.data() || {};
    const email = String(data.email || '').toLowerCase();
    const role = String(data.role || '').toLowerCase();
    const accountType = String(data.accountType || '').toLowerCase();

    return (
      ADMIN_EMAILS.has(email) ||
      ADMIN_ROLES.has(role) ||
      ADMIN_ROLES.has(accountType) ||
      data.isAdmin === true ||
      data.isStaff === true ||
      data.permissions?.isAdmin === true ||
      data.permissions?.isStaff === true
    );
  } catch (err) {
    console.error('Error verifying admin status for podcast studio:', err);
    return false;
  }
}

function pcmToWavBuffer(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Buffer {
  const byteRate = rate * channels * sampleWidth;
  const blockAlign = channels * sampleWidth;
  const dataSize = pcmData.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
  header.writeUInt16LE(1, 20);  // AudioFormat (1 = PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(sampleWidth * 8, 34); // BitsPerSample
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmData]);
}

async function saveWavBufferToStorage(wavBuffer: Buffer, storagePath: string): Promise<string> {
  const { adminApp } = initializeAdminApp();
  const bucket = getStorage(adminApp).bucket(DEFAULT_STORAGE_BUCKET);
  const cleanPath = storagePath.replace(/^\/+/, '');
  const downloadToken = randomUUID();
  const file = bucket.file(cleanPath);

  await file.save(wavBuffer, {
    resumable: false,
    metadata: {
      contentType: 'audio/wav',
      cacheControl: 'public, max-age=31536000',
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
  });

  await file.makePublic().catch(() => {});

  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(cleanPath)}?alt=media&token=${downloadToken}`;
}

async function tryMultiSpeakerRestSynthesis(
  dialoguePrompt: string,
  hostVoice: string,
  founderVoice: string
): Promise<Buffer | null> {
  const apiKey =
    process.env.GOOGLE_GENAI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY;

  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: dialoguePrompt }],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: 'Host',
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: hostVoice },
                    },
                  },
                  {
                    speaker: 'Founder',
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: founderVoice },
                    },
                  },
                ],
              },
            },
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn('Multi-speaker REST TTS returned non-OK, falling back to turn-by-turn:', res.status, errText);
      return null;
    }

    const json: any = await res.json();
    const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) return null;

    return Buffer.from(inlineData.data, 'base64');
  } catch (err) {
    console.warn('Multi-speaker REST TTS failed, falling back to turn-by-turn Genkit synthesis:', err);
    return null;
  }
}

async function synthesizeTurnByTurnPcm(
  turns: { speaker: 'HOST' | 'FOUNDER'; text: string }[],
  hostVoice: string,
  founderVoice: string
): Promise<Buffer> {
  const pcmChunks: Buffer[] = [];
  // 320ms natural pause between dialogue turns (24000 Hz * 2 bytes/sample * 0.32s)
  const silencePause = Buffer.alloc(Math.floor(24000 * 2 * 0.32));

  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i];
    const voiceName = turn.speaker === 'HOST' ? hostVoice : founderVoice;
    const styleCue =
      turn.speaker === 'HOST'
        ? 'Speak naturally as an engaging, curious British podcast host:'
        : 'Speak naturally as a warm, grounded, passionate community platform founder:';

    const { media } = await ai.generate({
      model: 'googleai/gemini-2.5-flash-preview-tts',
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
      prompt: `${styleCue} ${turn.text}`,
    });

    if (!media?.url) {
      throw new Error(`No audio returned for turn ${i + 1}.`);
    }

    const commaIdx = media.url.indexOf(',');
    const rawBase64 = commaIdx >= 0 ? media.url.substring(commaIdx + 1) : media.url;
    pcmChunks.push(Buffer.from(rawBase64, 'base64'));
    if (i < turns.length - 1) {
      pcmChunks.push(silencePause);
    }
  }

  return Buffer.concat(pcmChunks);
}

export async function getPodcastChaptersAudioAction(): Promise<{
  success: boolean;
  chapters?: Record<
    string,
    {
      audioUrl: string;
      updatedAt?: string;
      source?: string;
      hostVoice?: string;
      founderVoice?: string;
    }
  >;
  error?: string;
}> {
  try {
    const { firestore } = initializeAdminApp();
    const snap = await firestore.collection('public_podcast_chapters').get();
    const chapters: Record<string, any> = {};

    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      if (d.audioUrl) {
        chapters[docSnap.id] = {
          audioUrl: d.audioUrl,
          updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || null,
          source: d.source || 'ai-studio',
          hostVoice: d.hostVoice || 'Aoede',
          founderVoice: d.founderVoice || 'Charon',
        };
      }
    });

    return { success: true, chapters };
  } catch (error: any) {
    console.error('Error fetching public podcast chapters:', error);
    return { success: false, error: error.message || 'Could not load podcast audio metadata.' };
  }
}

export async function generatePodcastChapterAudioAction(params: {
  chapterId: string;
  userId: string;
  hostVoice?: string;
  founderVoice?: string;
}): Promise<{ success: boolean; audioUrl?: string; error?: string }> {
  const { chapterId, userId, hostVoice = 'Aoede', founderVoice = 'Charon' } = params;

  const isAdmin = await verifyIsPlatformAdmin(userId);
  if (!isAdmin) {
    return { success: false, error: 'Only Platform Administrators can generate studio podcast audio.' };
  }

  const chapter = PODCAST_CHAPTERS.find((c) => c.id === chapterId);
  if (!chapter) {
    return { success: false, error: 'Podcast chapter not found.' };
  }

  try {
    const dialogueLines = chapter.turns
      .map((t) => `${t.speaker === 'HOST' ? 'Host' : 'Founder'}: ${t.text}`)
      .join('\n\n');

    const prompt = `Read the following conversational UK podcast interview naturally, warmly, and engagingly. Host is a sharp, curious interviewer playing devil's advocate; Founder is grounded, clear, and passionate about local communities:\n\n${dialogueLines}`;

    let pcmBuffer = await tryMultiSpeakerRestSynthesis(prompt, hostVoice, founderVoice);
    if (!pcmBuffer || pcmBuffer.length === 0) {
      pcmBuffer = await synthesizeTurnByTurnPcm(chapter.turns, hostVoice, founderVoice);
    }

    const wavBuffer = pcmToWavBuffer(pcmBuffer);
    const storagePath = `podcast/why-not/${chapterId}_${Date.now()}.wav`;
    const audioUrl = await saveWavBufferToStorage(wavBuffer, storagePath);

    const { firestore } = initializeAdminApp();
    await firestore.collection('public_podcast_chapters').doc(chapterId).set({
      chapterId,
      chapterTitle: chapter.title,
      audioUrl,
      storagePath,
      source: 'gemini-2.5-multi-speaker',
      hostVoice,
      founderVoice,
      updatedBy: userId,
      updatedAt: Timestamp.now(),
    });

    return { success: true, audioUrl };
  } catch (error: any) {
    console.error(`Error generating podcast audio for ${chapterId}:`, error);
    return {
      success: false,
      error:
        error?.message ||
        'Could not generate studio AI audio. Verify GOOGLE_GENAI_API_KEY / GEMINI_API_KEY is configured, or upload an MP3/WAV file.',
    };
  }
}

export async function uploadCustomPodcastChapterAudioAction(params: {
  chapterId: string;
  userId: string;
  base64Audio: string;
  fileName?: string;
}): Promise<{ success: boolean; audioUrl?: string; error?: string }> {
  const { chapterId, userId, base64Audio, fileName } = params;

  const isAdmin = await verifyIsPlatformAdmin(userId);
  if (!isAdmin) {
    return { success: false, error: 'Only Platform Administrators can upload podcast audio.' };
  }

  if (!chapterId || !base64Audio) {
    return { success: false, error: 'Chapter ID and audio data are required.' };
  }

  try {
    const extMatch = fileName?.match(/\.(mp3|wav|m4a|ogg|webm)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'mp3';
    const storagePath = `podcast/why-not/${chapterId}_custom_${Date.now()}.${ext}`;

    const uploadRes = await uploadAudioAction({
      base64Data: base64Audio,
      path: storagePath,
    });

    if (!uploadRes.success || !uploadRes.url) {
      return { success: false, error: uploadRes.error || 'Failed to upload audio file to Cloud Storage.' };
    }

    const { firestore } = initializeAdminApp();
    await firestore.collection('public_podcast_chapters').doc(chapterId).set({
      chapterId,
      audioUrl: uploadRes.url,
      storagePath,
      source: 'custom-upload',
      fileName: fileName || `custom.${ext}`,
      updatedBy: userId,
      updatedAt: Timestamp.now(),
    });

    return { success: true, audioUrl: uploadRes.url };
  } catch (error: any) {
    console.error('Error uploading custom podcast audio:', error);
    return { success: false, error: error.message || 'Could not upload audio file.' };
  }
}

export async function deletePodcastChapterAudioAction(params: {
  chapterId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { chapterId, userId } = params;
  const isAdmin = await verifyIsPlatformAdmin(userId);
  if (!isAdmin) {
    return { success: false, error: 'Only Platform Administrators can manage podcast audio.' };
  }

  try {
    const { firestore } = initializeAdminApp();
    await firestore.collection('public_podcast_chapters').doc(chapterId).delete();
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Could not remove chapter audio.' };
  }
}
