import { useEffect, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, getDoc, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where
} from 'firebase/firestore';
import { firebaseAuth, firestore } from './firebaseServices';
import { MessageCircle, ShieldCheck, Flag, Send, Users, Trash2, Heart } from 'lucide-react';

type Post = { id: string; authorId: string; authorName: string; body: string; createdAt?: { toDate?: () => Date }; status: string; likeCount?: number };
type Report = { id: string; postId: string; reporterId: string; reason: string; createdAt?: { toDate?: () => Date } };
type Props = { account: { userId: string; name?: string; email?: string } | null };

// The only administrator is the verified project-owner account.
const OWNER_ADMIN_EMAIL = 'joshmk00011@gmail.com';

export default function Community({ account }: Props) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [draft, setDraft] = useState('');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, { id: string; authorName: string; body: string }[]>>({});
  const [likes, setLikes] = useState<Record<string, string[]>>({});
  const [profileDraft, setProfileDraft] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    if (!account) { setProfileDraft(''); return; }
    const profileRef = doc(firestore, 'communityProfiles', account.userId);
    getDoc(profileRef).then(snapshot => {
      if (!active) return;
      const existingName = snapshot.exists() ? String(snapshot.data().displayName || '') : '';
      const name = existingName || account.name || 'Community member';
      setProfileDraft(name);
      if (!snapshot.exists()) void setDoc(profileRef, { displayName: name.slice(0, 60), joinedAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    }).catch(() => { if (active) setProfileDraft(account.name || 'Community member'); });
    return () => { active = false; };
  }, [account?.userId]);

  const saveProfile = async () => {
    if (!account || profileDraft.trim().length < 2 || profileDraft.trim().length > 60) return;
    try {
      await setDoc(doc(firestore, 'communityProfiles', account.userId), { displayName: profileDraft.trim(), updatedAt: serverTimestamp() }, { merge: true });
      setProfileSaved(true); setNotice('Your public community profile has been updated.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Profile could not be saved.'); }
  };

  useEffect(() => {
    const postsQuery = query(collection(firestore, 'communityPosts'), where('status', '==', 'published'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(postsQuery, snapshot => setPosts(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Post))), error => setNotice(error.message));
  }, []);

  useEffect(() => {
    const user = firebaseAuth.currentUser;
    setIsAdmin(Boolean(user && user.emailVerified && user.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL));
  }, [account?.userId, account?.email]);

  useEffect(() => {
    if (!isAdmin) { setReports([]); return; }
    const reportsQuery = query(collection(firestore, 'communityReports'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(reportsQuery, snapshot => setReports(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Report))), error => setNotice(error.message));
  }, [isAdmin]);

  useEffect(() => {
    const unsubscribers = posts.map(post => onSnapshot(collection(firestore, 'communityPosts', post.id, 'likes'), snapshot => {
      setLikes(current => ({ ...current, [post.id]: snapshot.docs.map(item => item.id) }));
    }));
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [posts.map(post => post.id).join('|')]);

  const toggleLike = async (postId: string) => {
    if (!account) { setNotice('Please sign in to encourage a member with a like.'); return; }
    const likeRef = doc(firestore, 'communityPosts', postId, 'likes', account.userId);
    try {
      if ((likes[postId] || []).includes(account.userId)) await deleteDoc(likeRef);
      else await setDoc(likeRef, { createdAt: serverTimestamp() });
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Your reaction could not be saved.'); }
  };

  useEffect(() => {
    const unsubscribers = posts.map(post => onSnapshot(query(collection(firestore, 'communityPosts', post.id, 'comments'), orderBy('createdAt', 'asc'), limit(20)), snapshot => {
      setComments(current => ({ ...current, [post.id]: snapshot.docs.map(item => ({ id: item.id, ...item.data() } as { id: string; authorName: string; body: string })) }));
    }));
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [posts.map(post => post.id).join('|')]);

  const publish = async () => {
    if (!account) { setNotice('Please sign in to join the community.'); return; }
    const body = draft.trim();
    if (body.length < 3 || body.length > 2000) { setNotice('Posts must contain between 3 and 2,000 characters.'); return; }
    setBusy(true);
    try {
      await addDoc(collection(firestore, 'communityPosts'), { authorId: account.userId, authorName: (profileDraft || account.name || 'Community member').slice(0, 60), body, status: 'published', likeCount: 0, createdAt: serverTimestamp() });
      setDraft(''); setNotice('Your post has been shared.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Your post could not be published.'); }
    finally { setBusy(false); }
  };

  const comment = async (post: Post) => {
    if (!account) { setNotice('Please sign in to comment.'); return; }
    const body = (commentDrafts[post.id] || '').trim();
    if (!body || body.length > 500) return;
    try {
      await addDoc(collection(firestore, 'communityPosts', post.id, 'comments'), { authorId: account.userId, authorName: (profileDraft || account.name || 'Community member').slice(0, 60), body, createdAt: serverTimestamp() });
      setCommentDrafts(current => ({ ...current, [post.id]: '' }));
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Comment could not be sent.'); }
  };

  const report = async (post: Post) => {
    if (!account) { setNotice('Please sign in to report a post.'); return; }
    const reason = window.prompt('Briefly tell the moderators why this post should be reviewed:');
    if (!reason?.trim()) return;
    try { await addDoc(collection(firestore, 'communityReports'), { postId: post.id, reporterId: account.userId, reason: reason.trim().slice(0, 500), createdAt: serverTimestamp(), status: 'open' }); setNotice('Report sent to the moderation team.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Report could not be sent.'); }
  };

  const removePost = async (postId: string) => {
    if (!isAdmin || !account) { setNotice('Only the project owner can moderate community posts.'); return; }
    if (!window.confirm('Remove this community post?')) return;
    try {
      await updateDoc(doc(firestore, 'communityPosts', postId), {
        status: 'removed', moderatedAt: serverTimestamp(), moderatedBy: account.userId
      });
      setNotice('Post removed by moderation.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Moderation action failed.'); }
  };

  return <section className="community-page">
    <header className="community-hero"><span className="eyebrow">FAITH · FELLOWSHIP · ENCOURAGEMENT</span><h1>Holy Bible Community</h1><p>Share encouragement, discuss Scripture and grow together in faith.</p><div className="community-stat"><Users size={17}/><span>{posts.length} recent community posts</span></div></header>
    {account && <section className="community-profile-card"><div className="community-avatar">{(profileDraft || account.name || 'M').slice(0, 1).toUpperCase()}</div><div className="community-profile-fields"><b>Your public member profile</b><input value={profileDraft} onChange={event => { setProfileDraft(event.target.value); setProfileSaved(false); }} maxLength={60} aria-label="Community display name"/><small>Your email address is never shown on your public profile.</small></div><button className="soft-btn" onClick={() => void saveProfile()} disabled={profileDraft.trim().length < 2}>{profileSaved ? 'Saved' : 'Save profile'}</button></section>}
    <section className="community-compose"><h2>Share with the community</h2><textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} placeholder={account ? 'Share a testimony, encouragement or Scripture reflection…' : 'Sign in to share with the community.'} disabled={!account || busy}/><div className="community-compose-foot"><small>{draft.length}/2000 characters · Be kind and respectful</small><button className="primary" onClick={() => void publish()} disabled={!account || busy || draft.trim().length < 3}><Send size={15}/>{busy ? 'Sharing…' : 'Share post'}</button></div></section>
    {notice && <p className="community-notice" role="status">{notice}</p>}
    <div className="community-feed">{posts.length ? posts.map(post => <article className="community-post" key={post.id}><div className="community-post-head"><span className="community-avatar">{post.authorName.slice(0, 1).toUpperCase()}</span><div><b>{post.authorName}</b><small>{post.createdAt?.toDate ? post.createdAt.toDate().toLocaleString() : 'Just shared'}</small></div><button className="community-report" onClick={() => void report(post)} aria-label="Report post"><Flag size={16}/></button>{isAdmin && <button className="community-report" onClick={() => void removePost(post.id)} aria-label="Remove post"><Trash2 size={16}/></button>}</div><p className="community-post-body">{post.body}</p><div className="community-post-actions"><button className={(likes[post.id] || []).includes(account?.userId || '') ? 'community-liked' : ''} onClick={() => void toggleLike(post.id)}><Heart size={15}/> {likes[post.id]?.length || 0} encouragements</button><span><MessageCircle size={15}/> {comments[post.id]?.length || 0} comments</span></div><div className="community-comments">{(comments[post.id] || []).map(item => <p key={item.id}><b>{item.authorName}: </b>{item.body}</p>)}</div><div className="community-comment-box"><input value={commentDrafts[post.id] || ''} onChange={event => setCommentDrafts(current => ({ ...current, [post.id]: event.target.value }))} placeholder="Write a respectful comment…" maxLength={500}/><button onClick={() => void comment(post)} disabled={!account || !(commentDrafts[post.id] || '').trim()} aria-label="Send comment"><Send size={16}/></button></div></article>) : <div className="community-empty"><Heart size={28}/><h3>A place to encourage one another</h3><p>There are no posts yet. Start the conversation with a Scripture reflection or a word of encouragement.</p></div>}</div>
    {isAdmin && <section className="community-admin"><div className="community-admin-title"><ShieldCheck/><div><span className="eyebrow">OWNER ACCESS</span><h2>Community Admin</h2></div></div><p>You are the sole administrator. Only the verified project-owner account can view reports and moderate community content. Additional administrator accounts are disabled.</p><h3>Open reports ({reports.length})</h3>{reports.map(item => <div className="community-report-row" key={item.id}><div><b>Post: {item.postId}</b><p>{item.reason}</p></div><button onClick={() => void removePost(item.postId)}>Remove post</button></div>)}</section>}
    {!account && <p className="community-signin-note">Sign in with Google or email to publish posts, comment and report content.</p>}
  </section>;
}
