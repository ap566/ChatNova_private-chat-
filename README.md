# ChatNova

A WhatsApp-inspired real-time one-to-one messaging starter built with HTML, CSS, JavaScript modules, Firebase Authentication and Cloud Firestore.

## Included
- Email/password registration and login
- Google sign-in
- Password reset email
- Browser-local auth persistence
- Explicit sign-out
- User profiles and generated unique usernames
- Search by exact username
- Shared one-to-one conversations
- Persistent real-time text messages
- Message timestamps and basic read receipts
- Typing indicator
- Responsive green/dark interface

## Firebase setup
1. Create a Firebase project and register a Web app.
2. Enable Authentication > Email/Password and Google.
3. Add your website's domain under Authentication > Settings > Authorized domains when deploying.
4. Create Cloud Firestore in production mode.
5. Publish the rules from `firestore.rules`.
6. Paste your actual Firebase Web config into `firebase.js`.

## Run locally
ES modules require a local web server; do not open `index.html` directly with `file://`.
You can use the Firebase CLI:
```bash
firebase login
firebase init hosting
firebase emulators:start
```
Or use any simple static local server. Firebase Hosting is the recommended deployment target.

## Important
- This starter uses Firestore for text messages only; no Firebase Storage is used.
- Firebase web config is public client configuration. Never put service-account private keys in frontend files.
- The Firestore rules are a starting point and should be tested in the Firebase Emulator before production use.
- Usernames are generated from display name plus a UID suffix. Share the exact username shown in the profile to start a chat.
- The app limits the initial message history to the latest 300 messages in a conversation. Pagination can be added later.
