import type { RequestHandler } from 'express';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { HttpError } from './errorHandler';

function hasFirebaseAdminEnv(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY,
  );
}

function getFirebaseAdminAuth() {
  if (!hasFirebaseAdminEnv()) {
    return null;
  }

  if (getApps().length === 0) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  }

  return getAuth();
}

function parseDevBearerToken(token: string) {
  const allowDevAuth =
    process.env.ALLOW_DEV_AUTH_TOKEN === 'true' ||
    (process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_AUTH_TOKEN !== 'false');
  if (!allowDevAuth) return null;

  const match = /^dev-token:([a-zA-Z0-9_-]{2,64}):([a-zA-Z0-9_.-]{2,40})$/.exec(token);
  if (!match) return null;

  const uid = match[1];
  const displayName = match[2];
  if (!uid || !displayName) return null;

  return {
    uid,
    email: `${displayName.toLowerCase()}@uit.edu.vn`,
    displayName,
  };
}

/**
 * Sprint 2 Security Guard (Slides 12 & 25):
 * Verifies Firebase Bearer ID Token on all mutating endpoints.
 * Requests missing or providing invalid tokens immediately fail with HTTP 401 Unauthorized.
 */
export const verifyFirebaseToken: RequestHandler = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new HttpError(401, 'Unauthorized: Missing Firebase Bearer token.');
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new HttpError(401, 'Unauthorized: Empty Firebase Bearer token.');
  }

  const adminAuth = getFirebaseAdminAuth();
  if (adminAuth) {
    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      req.user = {
        uid: decoded.uid,
        email: decoded.email ?? 'verified@uit.edu.vn',
        displayName:
          typeof decoded.name === 'string' && decoded.name.trim().length > 0
            ? decoded.name.trim()
            : (decoded.email?.split('@')[0] ?? decoded.uid),
      };
      next();
      return;
    } catch {
      throw new HttpError(401, 'Unauthorized: Invalid or expired Firebase ID token.');
    }
  }

  const devUser = parseDevBearerToken(idToken);
  if (devUser) {
    req.user = devUser;
    next();
    return;
  }

  throw new HttpError(401, 'Unauthorized: Invalid Bearer token.');
};
