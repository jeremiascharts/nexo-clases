/**
   NEXO Firestore Database Operations
   Pre-configured references and operation headers for future integration.
 */

import { getDb } from './config.js';
import { 
  collection, 
  getDocs, 
  addDoc, 
  setDoc,
  updateDoc, 
  deleteDoc, 
  doc,
  getDocsFromServer
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const collectionRef = colName => collection(getDb(), colName);

const remotePayload = data => {
  const { _remoteId, ...payload } = data;
  return payload;
};

// Base database methods structure
export const dbOperations = {
  async getAll(colName, { serverOnly = false } = {}) {
    const querySnapshot = await (serverOnly ? getDocsFromServer(collectionRef(colName)) : getDocs(collectionRef(colName)));
    return querySnapshot.docs.map(snapshot => {
      const data = snapshot.data();
      return { ...data, id: data.id || snapshot.id, _remoteId: snapshot.id };
    });
  },
  
  async add(colName, data) {
    const payload = {
      ...remotePayload(data),
      createdAt: new Date().toISOString()
    };
    if (data.id) {
      const docRef = doc(getDb(), colName, data.id);
      await setDoc(docRef, payload);
      return { ...data, _remoteId: docRef.id };
    }
    const docRef = await addDoc(collectionRef(colName), payload);
    return { id: docRef.id, ...data };
  },

  async update(colName, docId, data) {
    const docRef = doc(getDb(), colName, data._remoteId || docId);
    await updateDoc(docRef, {
      ...remotePayload(data),
      updatedAt: new Date().toISOString()
    });
    return true;
  },

  async delete(colName, docId, remoteId = '') {
    const docRef = doc(getDb(), colName, remoteId || docId);
    await deleteDoc(docRef);
    return true;
  }
};
