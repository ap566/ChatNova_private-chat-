# ChatNova

> **Try ChatNova online — no download or installation required.**
>
> **[Open the Live Demo](https://ap566.github.io/ChatNova_private-chat-/)**

A WhatsApp-inspired real-time one-to-one messaging app built with HTML, CSS, JavaScript modules, Firebase Authentication and Cloud Firestore.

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

## Try the live app
1. Open the [ChatNova Live Demo](https://ap566.github.io/ChatNova_private-chat-/).
2. Create an account or sign in.
3. Find another registered user using their exact username.
4. Start a conversation and send messages.

## Run locally
1. Download this repository using **Code → Download ZIP** and extract it.
2. Open a terminal in the extracted project folder.
3. Start a local static server:
   ```bash
   python -m http.server 5500
   ```
4. Open http://localhost:5500 in your browser.

ES modules require a local web server; do not open `index.html` directly with `file://`.

## Firebase setup
1. Create a Firebase project and register a Web app.
2. Enable Authentication > Email/Password and Google.
3. Add your website's domain under Authentication > Settings > Authorized domains when deploying.
4. Create Cloud Firestore in production mode.
5. Publish the rules from `firestore.rules`.
6. Configure your Firebase Web app settings in `firebase.js`.

## Important
- This app uses Firestore for text messages; no Firebase Storage is used.
- Firebase web config is public client configuration. Never put service-account private keys in frontend files.
- Firestore rules must protect user and conversation data. Test rules before production use.
- Usernames are generated from display name plus a UID suffix. Share the exact username shown in the profile to start a chat.
- The app limits the initial message history to the latest 300 messages in a conversation. Pagination can be added later.
