import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, listAll, ref, uploadBytes } from 'firebase/storage';

import { firebaseConfig } from './firebase-config.js';

let services;

function getServices() {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase não está configurado para este ambiente.');
  }
  if (services) return services;

  const app = initializeApp(firebaseConfig);
  services = {
    auth: getAuth(app),
    db: getFirestore(app),
    storage: getStorage(app),
  };
  return services;
}

function toSerializable(value) {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(toSerializable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, toSerializable(item)]),
    );
  }
  return value;
}

function userRoot(uid) {
  return doc(getServices().db, 'users', uid);
}

export async function observeFirebaseAuth(callback) {
  const { auth } = getServices();
  await setPersistence(auth, browserLocalPersistence);
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  const { auth } = getServices();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutFromFirebase() {
  await signOut(getServices().auth);
}

export async function deleteFirebaseAccount(uid) {
  const { auth, db, storage } = getServices();
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('A sessão atual não corresponde a esta conta.');
  }

  const root = userRoot(uid);
  const [documentSnapshot, resultSnapshot] = await Promise.all([
    getDocs(collection(root, 'documents')),
    getDocs(collection(root, 'ocrResults')),
  ]);
  await Promise.all([
    ...documentSnapshot.docs.map((item) => deleteDoc(item.ref)),
    ...resultSnapshot.docs.map((item) => deleteDoc(item.ref)),
  ]);

  try {
    const files = await listAll(ref(storage, `users/${uid}`));
    await Promise.all(files.items.map((item) => deleteObject(item)));
  } catch (error) {
    // A exclusão da identidade não pode ser bloqueada por um diretório de
    // Storage já removido ou por listagem sem permissão.
    if (!/storage\/bucket|not found|404/i.test(error.message)) throw error;
  }

  await deleteDoc(root);
  await deleteUser(auth.currentUser);
}

export async function syncWorkspaceToCloud(uid, documents, ocrResults) {
  if (!uid) throw new Error('Entre com uma conta antes de sincronizar.');
  const { db } = getServices();
  const root = userRoot(uid);
  const entries = [];

  for (const document of documents) {
    entries.push({
      type: 'document',
      id: document.id,
      data: {
        id: document.id,
        name: document.name,
        originalName: document.originalName,
        mimeType: document.mimeType,
        size: document.size,
        createdAt: toSerializable(document.createdAt),
        status: document.status,
        ownerUid: uid,
        updatedAt: serverTimestamp(),
      },
    });

    const result = ocrResults[document.id];
    if (result) {
      entries.push({
        type: 'ocrResult',
        id: document.id,
        data: {
          id: result.id,
          documentId: document.id,
          text: result.text,
          confidence: result.confidence,
          source: result.source,
          edited: result.edited,
          createdAt: toSerializable(result.createdAt),
          editedAt: toSerializable(result.editedAt),
          ownerUid: uid,
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  // O Firestore aceita no máximo 500 operações por batch. Reservamos uma
  // operação para o perfil do usuário.
  const chunks = [];
  for (let index = 0; index < entries.length; index += 499) {
    chunks.push(entries.slice(index, index + 499));
  }
  if (!chunks.length) chunks.push([]);

  for (const chunk of chunks) {
    const batch = writeBatch(db);
    batch.set(root, { ownerUid: uid, lastSyncAt: serverTimestamp() }, { merge: true });
    for (const entry of chunk) {
      if (entry.type === 'document') {
        batch.set(doc(root, 'documents', entry.id), entry.data, { merge: true });
      } else {
        batch.set(doc(root, 'ocrResults', entry.id), entry.data, { merge: true });
      }
    }
    await batch.commit();
  }

  return { synced: documents.length, ocrResults: Object.keys(ocrResults).length };
}

export async function pullWorkspaceFromCloud(uid) {
  if (!uid) return { documents: [], ocrResults: {} };
  const { db } = getServices();
  const root = userRoot(uid);
  const [documentSnapshot, resultSnapshot] = await Promise.all([
    getDocs(collection(root, 'documents')),
    getDocs(collection(root, 'ocrResults')),
  ]);
  const ocrResults = Object.fromEntries(resultSnapshot.docs.map((item) => [item.id, item.data()]));
  return {
    documents: documentSnapshot.docs.map((item) => item.data()),
    ocrResults,
  };
}

export async function backupOriginalToStorage(uid, document) {
  if (!uid) throw new Error('Entre com uma conta antes de criar o backup.');
  if (!(document?.file instanceof Blob)) throw new Error('O arquivo original não está disponível localmente.');

  const { storage } = getServices();
  const safeName = String(document.originalName || document.name || 'documento').replace(/[^a-z0-9._-]+/gi, '_');
  const objectPath = `users/${uid}/originals/${document.id}/${safeName}`;
  const objectRef = ref(storage, objectPath);
  await uploadBytes(objectRef, document.file, { contentType: document.mimeType || 'application/octet-stream' });
  const downloadUrl = await getDownloadURL(objectRef);

  await setDoc(doc(userRoot(uid), 'documents', document.id), {
    storagePath: objectPath,
    downloadUrl,
    backupAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, { merge: true });

  return { objectPath, downloadUrl };
}
