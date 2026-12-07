/* Firebase project shared with the Anime Sentence Library — same account
   signs into both; Timetree's data lives under users/<uid>/tt-* in the same
   Firestore, which the project's security rules already allow.
   The apiKey is not a secret (it identifies the project); access is controlled
   by Firestore security rules. */
var FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCzQVlvH7E1JfTVmNDvAuocSENTKZYyNCc',
  authDomain: 'japanese-library.firebaseapp.com',
  projectId: 'japanese-library',
  storageBucket: 'japanese-library.firebasestorage.app',
  messagingSenderId: '901822926734',
  appId: '1:901822926734:web:8edfd2e65dd510ef1ddedf'
};

/* Signed-out visitors watch this account's published board. Every account that
   signs in is published automatically (public/<uid> in Firestore); this picks
   which one the app shows them. Empty string = show the first published one. */
var TIMETREE_PUBLIC_EMAIL = 'oficerov58@gmail.com';
