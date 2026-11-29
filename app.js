import { auth, db, persistenceReady } from "./firebase.js";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail,
  updateProfile, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc,
  query, where, orderBy, onSnapshot, serverTimestamp, arrayUnion,
  arrayRemove, runTransaction, limit
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
const authScreen=$("auth-screen"), appScreen=$("app-screen");
let mode="login", currentUser=null, profile=null, activeChat=null;
let stopChats=null, stopMessages=null, stopTyping=null, chats=[];
let toastTimer=null, messageCache=[];

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3200)}
function authMessage(message,success=false){$("auth-message").textContent=message;$("auth-message").classList.toggle("success",success)}
function friendly(error){
  const code=error?.code||"";
  const map={
    "auth/email-already-in-use":"This email already has an account. Please sign in.",
    "auth/invalid-email":"Please enter a valid email address.",
    "auth/weak-password":"Choose a password with at least 6 characters.",
    "auth/invalid-credential":"Email or password is incorrect.",
    "auth/user-not-found":"No account was found for this email.",
    "auth/popup-closed-by-user":"Google sign-in was cancelled.",
    "auth/unauthorized-domain":"Add this website's domain in Firebase Authentication → Settings → Authorized domains.",
    "permission-denied":"Firestore denied this operation. Check the published Firestore rules.",
    "unavailable":"Network unavailable. Please try again."
  };
  return map[code]||error?.message||"Something went wrong. Please try again.";
}
function setMode(next){
  mode=next;
  $("show-login").classList.toggle("active",mode==="login");
  $("show-register").classList.toggle("active",mode==="register");
  $("name-label").classList.toggle("hidden",mode!=="register");
  $("display-name").required=mode==="register";
  $("auth-submit").textContent=mode==="login"?"Sign in":"Create account";
  $("forgot-password").classList.toggle("hidden",mode!=="login");
  $("password").autocomplete=mode==="login"?"current-password":"new-password";
  authMessage("");
}
$("show-login").onclick=()=>setMode("login");
$("show-register").onclick=()=>setMode("register");

function makeUsername(displayName,uid){
  const base=(displayName||"user").toLowerCase().normalize("NFKD").replace(/[^a-z0-9_]/g,"").slice(0,14)||"user";
  return `${base}_${uid.slice(-5).toLowerCase()}`;
}
async function ensureProfile(user){
  const userRef=doc(db,"users",user.uid);
  const snap=await getDoc(userRef);
  if(snap.exists()){
    const data=snap.data();
    if(data.username){profile=data;return data;}
  }
  const displayName=user.displayName||user.email?.split("@")[0]||"ChatNova user";
  const username=makeUsername(displayName,user.uid);
  const usernameRef=doc(db,"usernames",username);
  await runTransaction(db,async tx=>{
    const [u,p]=await Promise.all([tx.get(userRef),tx.get(usernameRef)]);
    if(u.exists()&&u.data().username){return;}
    if(p.exists()&&p.data().uid!==user.uid)throw new Error("Username collision. Please try signing in again.");
    tx.set(usernameRef,{uid:user.uid,createdAt:serverTimestamp()});
    tx.set(userRef,{uid:user.uid,displayName,username,email:user.email||"",createdAt:serverTimestamp(),updatedAt:serverTimestamp(),online:true,lastSeen:serverTimestamp()},{merge:true});
  });
  const fresh=await getDoc(userRef);profile=fresh.data();return profile;
}
async function createAccount(){
  const name=$("display-name").value.trim(),email=$("email").value.trim(),password=$("password").value;
  if(!name){authMessage("Enter your display name.");return;}
  try{
    const credential=await createUserWithEmailAndPassword(auth,email,password);
    await updateProfile(credential.user,{displayName:name});
    await ensureProfile({...credential.user,displayName:name});
    authMessage("Account created. Opening ChatNova…",true);
  }catch(e){console.error("REGISTER",e);authMessage(friendly(e));}
}
async function login(){
  try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);authMessage("Signed in.",true);}
  catch(e){console.error("LOGIN",e);authMessage(friendly(e));}
}
$("auth-form").addEventListener("submit",async e=>{
  e.preventDefault();$("auth-submit").disabled=true;
  try{await persistenceReady;if(mode==="register")await createAccount();else await login();}
  finally{$("auth-submit").disabled=false;}
});
$("google-signin").onclick=async()=>{
  try{await persistenceReady;const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});const result=await signInWithPopup(auth,provider);await ensureProfile(result.user);}
  catch(e){console.error("GOOGLE SIGN IN",e);authMessage(friendly(e));}
};
$("forgot-password").onclick=async()=>{
  const email=$("email").value.trim();
  if(!email){authMessage("Enter your email address first.");$("email").focus();return;}
  try{await sendPasswordResetEmail(auth,email);authMessage("Password reset email sent. Check your inbox.",true);}
  catch(e){console.error("PASSWORD RESET",e);authMessage(friendly(e));}
};

function initials(name="C"){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||"").join("")||"C"}
function timeLabel(value){
  if(!value)return "";
  const date=value.toDate?value.toDate():new Date(value);
  if(Number.isNaN(date.getTime()))return "";
  const today=new Date();
  return date.toDateString()===today.toDateString()?date.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):date.toLocaleDateString();
}
function cleanupListeners(){
  if(stopChats)stopChats();if(stopMessages)stopMessages();if(stopTyping)stopTyping();
  stopChats=stopMessages=stopTyping=null;activeChat=null;chats=[];messageCache=[];
}
function showSignedOut(){
  cleanupListeners();currentUser=null;profile=null;
  appScreen.classList.add("hidden");appScreen.classList.remove("chat-open");authScreen.classList.remove("hidden");
  $("auth-form").reset();authMessage("");
}
async function showSignedIn(user){
  currentUser=user;authScreen.classList.add("hidden");appScreen.classList.remove("hidden");
  try{
    await persistenceReady;
    profile=await ensureProfile(user);
    $("self-profile").textContent=`Signed in as ${profile.displayName} · @${profile.username}`;
    listenChats();
  }catch(e){console.error("PROFILE LOAD",e);toast(friendly(e));}
}
onAuthStateChanged(auth,async user=>{
  if(user){await showSignedIn(user);}else{showSignedOut();}
});
$("signout").onclick=async()=>{
  try{
    if(currentUser){
      await updateDoc(doc(db,"users",currentUser.uid),{online:false,lastSeen:serverTimestamp(),updatedAt:serverTimestamp()}).catch(()=>{});
    }
    await signOut(auth);showSignedOut();
  }catch(e){toast(friendly(e));}
};

function listenChats(){
  if(stopChats)stopChats();
  const q=query(collection(db,"conversations"),where("members","array-contains",currentUser.uid));
  stopChats=onSnapshot(q,snapshot=>{
    chats=snapshot.docs.map(d=>({id:d.id,...d.data()}));
    chats.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
    renderChats();
    if(activeChat){const fresh=chats.find(c=>c.id===activeChat.id);if(fresh)activeChat=fresh;}
  },e=>{console.error("CHAT LIST",e);toast("Could not load chats: "+friendly(e));});
}
function otherUid(chat){return chat.members.find(id=>id!==currentUser.uid)}
async function getOtherProfile(uid){
  const snap=await getDoc(doc(db,"users",uid));
  return snap.exists()?snap.data():{displayName:"ChatNova user",username:""};
}
function renderChats(){
  const list=$("chat-list"),filter=$("chat-filter").value.trim().toLowerCase();
  const visible=chats.filter(c=>(c.otherProfile?.displayName||"").toLowerCase().includes(filter)||(c.otherProfile?.username||"").toLowerCase().includes(filter));
  list.innerHTML="";
  if(!visible.length){list.innerHTML='<div class="empty-hint">No conversations yet. Start a new chat.</div>';return;}
  visible.forEach(chat=>{
    const other=chat.otherProfile||{};
    const row=document.createElement("div");row.className="chat-row"+(activeChat?.id===chat.id?" active":"");
    const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=initials(other.displayName);
    const meta=document.createElement("div");meta.className="chat-meta";
    const top=document.createElement("div");top.className="chat-top";
    const name=document.createElement("div");name.className="chat-name";name.textContent=other.displayName||"ChatNova user";
    const time=document.createElement("div");time.className="chat-time";time.textContent=timeLabel(chat.updatedAt);
    const preview=document.createElement("div");preview.className="chat-preview";preview.textContent=chat.lastMessage||"Start chatting";
    top.append(name,time);meta.append(top,preview);row.append(avatar,meta);row.onclick=()=>openChat(chat.id);list.append(row);
  });
}
$("chat-filter").addEventListener("input",renderChats);

async function openChat(id){
  const chat=chats.find(c=>c.id===id);if(!chat)return;
  activeChat=chat;appScreen.classList.add("chat-open");renderChats();
  const uid=otherUid(chat);const other=await getOtherProfile(uid);activeChat={...chat,otherProfile:other};
  const area=$("conversation");area.innerHTML="";
  const header=document.createElement("div");header.className="chat-header";
  const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=initials(other.displayName);
  const person=document.createElement("div");const nm=document.createElement("div");nm.className="person";nm.textContent=other.displayName||"ChatNova user";
  const status=document.createElement("div");status.className="status";status.textContent="@"+(other.username||"user");
  person.append(nm,status);header.append(avatar,person);
  const messages=document.createElement("div");messages.className="messages";messages.id="messages";
  const typing=document.createElement("div");typing.className="typing";typing.id="typing";
  const composer=document.createElement("form");composer.className="composer";composer.id="composer";
  const input=document.createElement("input");input.id="message-input";input.placeholder="Write a message…";input.autocomplete="off";input.maxLength=4000;
  const send=document.createElement("button");send.className="send-button";send.type="submit";send.textContent="➤";send.setAttribute("aria-label","Send message");
  composer.append(input,send);area.append(header,messages,typing,composer);
  composer.onsubmit=async e=>{e.preventDefault();await sendMessage(input.value);};
  let typingTimer;
  input.addEventListener("input",()=>{
    updateDoc(doc(db,"conversations",id),{typingBy:arrayUnion(currentUser.uid)}).catch(()=>{});
    clearTimeout(typingTimer);typingTimer=setTimeout(()=>updateDoc(doc(db,"conversations",id),{typingBy:arrayRemove(currentUser.uid)}).catch(()=>{}),1800);
  });
  if(stopMessages)stopMessages();if(stopTyping)stopTyping();
  const msgQ=query(collection(db,"conversations",id,"messages"),orderBy("createdAt","asc"),limit(300));
  stopMessages=onSnapshot(msgQ,snap=>{
    messageCache=snap.docs.map(d=>({id:d.id,...d.data()}));renderMessages();
    snap.docs.forEach(d=>{const m=d.data();if(m.senderId!==currentUser.uid&&!(m.readBy||[]).includes(currentUser.uid)){updateDoc(d.ref,{readBy:arrayUnion(currentUser.uid)}).catch(()=>{});}});
  },e=>{console.error("MESSAGES",e);toast("Could not load messages: "+friendly(e));});
  stopTyping=onSnapshot(doc(db,"conversations",id),snap=>{
    const users=snap.data()?.typingBy||[];
    $("typing").textContent=users.some(u=>u!==currentUser.uid)?`${other.displayName||"Someone"} is typing…`:"";
  },()=>{});
  setTimeout(()=>input.focus(),100);
}
function renderMessages(){
  const box=$("messages");if(!box)return;
  box.innerHTML="";
  if(!messageCache.length){const hint=document.createElement("div");hint.className="day-label";hint.textContent="This is the beginning of your conversation";box.append(hint);return;}
  messageCache.forEach(m=>{
    const bubble=document.createElement("div");bubble.className="bubble"+(m.senderId===currentUser.uid?" mine":"");
    const text=document.createElement("div");text.className="bubble-text";text.textContent=m.text||"";
    const foot=document.createElement("div");foot.className="bubble-foot";
    const read=m.senderId===currentUser.uid&&(m.readBy||[]).some(uid=>uid!==currentUser.uid);
    foot.textContent=`${timeLabel(m.createdAt)}${m.senderId===currentUser.uid?(read?"  ✓✓":"  ✓"):""}`;
    bubble.append(text,foot);box.append(bubble);
  });
  box.scrollTop=box.scrollHeight;
}
async function sendMessage(value){
  const text=value.trim();if(!text||!activeChat)return;
  const input=$("message-input");input.value="";
  const conversationRef=doc(db,"conversations",activeChat.id);
  try{
    await addDoc(collection(conversationRef,"messages"),{text,type:"text",senderId:currentUser.uid,createdAt:serverTimestamp(),readBy:[currentUser.uid]});
    await updateDoc(conversationRef,{lastMessage:text.slice(0,120),lastSenderId:currentUser.uid,updatedAt:serverTimestamp(),typingBy:arrayRemove(currentUser.uid)});
  }catch(e){console.error("SEND MESSAGE",e);toast("Message could not be sent: "+friendly(e));input.value=text;}
}

async function startConversation(uid,other){
  if(uid===currentUser.uid){toast("You cannot start a chat with yourself.");return;}
  const members=[currentUser.uid,uid].sort();const id=members.join("_");const ref=doc(db,"conversations",id);
  try{
    const existing=await getDoc(ref);
    if(!existing.exists()){
      await setDoc(ref,{members,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:"",lastSenderId:"",typingBy:[]});
    }
    const fresh=await getDoc(ref);
    if(!fresh.exists()||!members.every(x=>fresh.data().members.includes(x)))throw new Error("Conversation membership could not be verified.");
    $("new-chat-dialog").close();
    const old=chats.find(c=>c.id===id);
    if(!old){chats.unshift({id,...fresh.data(),otherProfile:other});}
    else old.otherProfile=other;
    renderChats();await openChat(id);
  }catch(e){console.error("START CHAT",e);toast("Could not start chat: "+friendly(e));}
}
$("new-chat").onclick=()=>{$("user-search").value="";$("search-result").innerHTML="";$("new-chat-dialog").showModal();};
$("search-user").onclick=async()=>{
  const username=$("user-search").value.trim().replace(/^@/,"").toLowerCase();
  const result=$("search-result");result.textContent="";
  if(!username){result.textContent="Enter a username.";return;}
  try{
    const index=await getDoc(doc(db,"usernames",username));
    if(!index.exists()){result.textContent="User not found. Check the exact username.";return;}
    const uid=index.data().uid;
    if(uid===currentUser.uid){result.textContent="That's your own username.";return;}
    const other=await getOtherProfile(uid);
    const card=document.createElement("div");card.className="result-card";
    const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=initials(other.displayName);
    const info=document.createElement("div");info.style.flex="1";
    const name=document.createElement("strong");name.textContent=other.displayName||"ChatNova user";
    const handle=document.createElement("div");handle.className="muted small-text";handle.textContent="@"+(other.username||username);
    info.append(name,handle);
    const button=document.createElement("button");button.className="primary";button.textContent="Message";button.onclick=()=>startConversation(uid,other);
    card.append(avatar,info,button);result.append(card);
  }catch(e){console.error("USER SEARCH",e);result.textContent="Search failed: "+friendly(e);}
};
$("settings").onclick=()=>{
  if(!profile)return;
  $("profile-name").value=profile.displayName||"";
  $("profile-username").value="@"+(profile.username||"");
  $("profile-email").value=currentUser.email||"";
  $("profile-message").textContent="";$("profile-dialog").showModal();
};
$("profile-form").onsubmit=async e=>{
  e.preventDefault();const name=$("profile-name").value.trim();
  if(!name)return;
  try{
    await updateDoc(doc(db,"users",currentUser.uid),{displayName:name,updatedAt:serverTimestamp()});
    await updateProfile(currentUser,{displayName:name});
    profile={...profile,displayName:name};$("self-profile").textContent=`Signed in as ${name} · @${profile.username}`;
    $("profile-dialog").close();toast("Profile updated.");
  }catch(e){console.error("PROFILE UPDATE",e);$("profile-message").textContent=friendly(e);}
};
