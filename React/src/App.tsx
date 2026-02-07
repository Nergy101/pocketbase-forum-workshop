import { useState, useEffect, useRef } from 'react';
import { pb } from './services/pocketbase';
import { pocketbaseService } from './services/pocketbase.service';
import type { Note } from './models/note';
import './App.css';

type AuthUser = { id: string; email?: string } | null;

export default function App() {
  // Auth state: we use the raw PocketBase client (pb) for login/logout.
  const [user, setUser] = useState<AuthUser>(pb.authStore.model as AuthUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  // Notes: we use PocketbaseService for all 5 typed methods: getAll, getOne, create, update, delete.
  const [notes, setNotes] = useState<Note[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [notesLoading, setNotesLoading] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

  useEffect(() => {
    const unsub = pb.authStore.onChange(() => setUser(pb.authStore.model as AuthUser));
    setUser(pb.authStore.model as AuthUser);
    return unsub;
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setNotes([]);
      return;
    }
    loadNotes();
  }, [user?.id]);

  // Realtime: subscribe to notes collection when logged in; cleanup on logout or unmount.
  const notesUnsubRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    notesUnsubRef.current = null;
    pb.collection('notes')
      .subscribe<Note>(
        '*',
        () => loadNotes(),
        { filter: `user = "${user.id}"` }
      )
      .then((unsub) => {
        notesUnsubRef.current = unsub;
      })
      .catch((err) => console.error('Realtime subscribe failed', err));
    return () => {
      const unsub = notesUnsubRef.current;
      notesUnsubRef.current = null;
      if (unsub) unsub().catch(() => {});
    };
  }, [user?.id]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setLoading(true);
    try {
      await pb.collection('users').authWithPassword(email, password);
      setUser(pb.authStore.model as AuthUser);
      await loadNotes();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    pb.authStore.clear();
    setUser(null);
    setNotes([]);
  }

  /** PocketbaseService.getAll<T>(collectionName, options?) – typed list. */
  async function loadNotes() {
    if (!user?.id) return;
    setNotesLoading(true);
    try {
      const list = await pocketbaseService.getAll<Note>('notes', {
        filter: `user = "${user.id}"`,
        sort: '-created',
      });
      setNotes(list);
    } catch (err) {
      console.error('Failed to load notes', err);
      setNotes([]);
    } finally {
      setNotesLoading(false);
    }
  }

  /** PocketbaseService.create<T>(collectionName, item: Partial<T>). */
  async function addNote(e?: React.FormEvent) {
    e?.preventDefault();
    if (!user?.id) return;
    const title = newTitle.trim();
    const content = newContent.trim();
    if (!title && !content) return;
    try {
      await pocketbaseService.create<Note>('notes', {
        title: title || 'Untitled',
        content: content || '',
        user: user.id,
      });
      setNewTitle('');
      setNewContent('');
      await loadNotes();
    } catch (err) {
      console.error('Failed to create note', err);
    }
  }

  /** PocketbaseService.getOne<T>(collectionName, id, options?) – fetch single note. */
  async function startEdit(noteId: string) {
    try {
      const note = await pocketbaseService.getOne<Note>('notes', noteId);
      setEditingNote(note);
      setEditTitle(note.title);
      setEditContent(note.content);
    } catch (err) {
      console.error('Failed to load note', err);
    }
  }

  function cancelEdit() {
    setEditingNote(null);
  }

  /** PocketbaseService.update<T>(collectionName, item: T). */
  async function saveNote() {
    if (!editingNote) return;
    const title = editTitle.trim();
    const content = editContent.trim();
    try {
      await pocketbaseService.update<Note>('notes', {
        ...editingNote,
        title: title || 'Untitled',
        content: content || '',
      });
      setEditingNote(null);
      await loadNotes();
    } catch (err) {
      console.error('Failed to update note', err);
    }
  }

  /** PocketbaseService.delete(collectionName, id). */
  async function deleteNote(noteId: string) {
    if (editingNote?.id === noteId) setEditingNote(null);
    try {
      await pocketbaseService.delete('notes', noteId);
      await loadNotes();
    } catch (err) {
      console.error('Failed to delete note', err);
    }
  }

  const isLoggedIn = !!user;
  const hasNotes = notes.length > 0;

  return (
    <div className="page">
      <header className="header">
        <h1>PocketNotes</h1>
        {isLoggedIn && (
          <div className="user-row">
            <span className="user-email">{user.email ?? 'Logged in'}</span>
            <button type="button" className="btn btn-outline" onClick={logout}>
              Log out
            </button>
          </div>
        )}
      </header>

      <main className="main">
        {!isLoggedIn ? (
          <section className="card login-card">
            <h2>Log in</h2>
            <form onSubmit={login} className="login-form">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
              />
              {authError && <p className="error">{authError}</p>}
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          </section>
        ) : (
          <section className="card notes-section">
            <h2>My notes</h2>

            {notesLoading ? (
              <p className="muted">Loading notes…</p>
            ) : !hasNotes ? (
              <p className="muted">No notes yet. Add one below.</p>
            ) : (
              <ul className="notes-list">
                {notes.map((note) => (
                  <li key={note.id} className="note-item">
                    {editingNote?.id === note.id ? (
                      <div className="edit-note-inline">
                        <div className="form-row">
                          <label>Title</label>
                          <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="input" />
                        </div>
                        <div className="form-row">
                          <label>Content</label>
                          <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} className="input textarea" rows={2} />
                        </div>
                        <div className="note-actions">
                          <button type="button" className="btn btn-primary btn-sm" onClick={saveNote}>Save</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={cancelEdit}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <strong>{note.title}</strong>
                        <span className="note-content">{note.content}</span>
                        <div className="note-actions">
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(note.id)}>Edit</button>
                          <button type="button" className="btn btn-outline btn-sm btn-danger" onClick={() => deleteNote(note.id)}>Delete</button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="add-note">
              <p className="comment">PocketbaseService.create&lt;Note&gt;('notes', &#123; title, content, user &#125;)</p>
              <div className="form-row">
                <label htmlFor="note-title">Title</label>
                <input
                  id="note-title"
                  type="text"
                  placeholder="Note title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="input"
                />
              </div>
              <div className="form-row">
                <label htmlFor="note-content">Content</label>
                <textarea
                  id="note-content"
                  placeholder="Note content (optional)"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="input textarea"
                  rows={3}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={addNote}>
                Add note
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
