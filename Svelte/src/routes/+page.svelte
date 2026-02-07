<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { pb } from '$lib/services/pocketbase';
  import { pocketbaseService } from '$lib/services/pocketbase.service';
  import type { Note } from '$lib/models/note';

  // Auth state: we use the raw PocketBase client (pb) for login/logout.
  // pb.authStore.model is the current user record when logged in.
  let user = $state(pb.authStore.model as { id: string; email?: string } | null);
  let email = $state('');
  let password = $state('');
  let authError = $state('');
  let loading = $state(false);

  // Notes: we use PocketbaseService for all 5 typed methods: getAll, getOne, create, update, delete.
  let notes = $state<Note[]>([]);
  let newTitle = $state('');
  let newContent = $state('');
  let notesLoading = $state(false);
  let editingNote = $state<Note | null>(null);
  let editTitle = $state('');
  let editContent = $state('');

  const isLoggedIn = $derived(!!user);
  const hasNotes = $derived(notes.length > 0);

  let unsubscribeAuth: (() => void) | null = null;
  /** Realtime: unsubscribe from notes collection (cleanup). */
  let unsubscribeNotes: (() => Promise<void>) | null = null;

  onMount(() => {
    user = pb.authStore.model as { id: string; email?: string } | null;
    if (user?.id) {
      loadNotes();
      subscribeNotes();
    }
    unsubscribeAuth = pb.authStore.onChange(() => {
      user = pb.authStore.model as { id: string; email?: string } | null;
      if (!pb.authStore.model) {
        notes = [];
        cleanupNotesRealtime();
      } else {
        loadNotes();
        subscribeNotes();
      }
    });
  });

  onDestroy(() => {
    unsubscribeAuth?.();
    cleanupNotesRealtime();
  });

  /** Subscribe to realtime changes on the notes collection; refetch list on any create/update/delete. */
  async function subscribeNotes() {
    if (unsubscribeNotes) return;
    const uid = user?.id;
    if (!uid) return;
    try {
      unsubscribeNotes = await pb.collection('notes').subscribe<Note>(
        '*',
        () => loadNotes(),
        { filter: `user = "${uid}"` }
      );
    } catch (err) {
      console.error('Realtime subscribe failed', err);
    }
  }

  function cleanupNotesRealtime() {
    if (unsubscribeNotes) {
      unsubscribeNotes().catch(() => {});
      unsubscribeNotes = null;
    }
  }

  /** Login using the PocketBase client directly (auth API). */
  async function login() {
    authError = '';
    loading = true;
    try {
      await pb.collection('users').authWithPassword(email, password);
      user = pb.authStore.model as { id: string; email?: string } | null;
      await loadNotes();
    } catch (err: unknown) {
      authError = err instanceof Error ? err.message : 'Login failed';
    } finally {
      loading = false;
    }
  }

  /** Logout: clear the auth store and cleanup realtime subscription. */
  function logout() {
    cleanupNotesRealtime();
    pb.authStore.clear();
    user = null;
    notes = [];
  }

  /**
   * Load notes for the current user using PocketbaseService.getAll.
   * ListOptions.filter restricts to notes where user = current user id.
   */
  async function loadNotes() {
    if (!user?.id) return;
    notesLoading = true;
    try {
      const list = await pocketbaseService.getAll<Note>('notes', {
        filter: `user = "${user.id}"`,
        sort: '-created',
      });
      notes = list;
    } catch (err) {
      console.error('Failed to load notes', err);
      notes = [];
    } finally {
      notesLoading = false;
    }
  }

  /**
   * PocketbaseService.create<T>(collectionName, item: Partial<T>).
   */
  async function addNote() {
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
      newTitle = '';
      newContent = '';
      await loadNotes();
    } catch (err) {
      console.error('Failed to create note', err);
    }
  }

  /** PocketbaseService.getOne<T>(collectionName, id, options?) – fetch single note. */
  async function startEdit(noteId: string) {
    try {
      const note = await pocketbaseService.getOne<Note>('notes', noteId);
      editingNote = note;
      editTitle = note.title;
      editContent = note.content;
    } catch (err) {
      console.error('Failed to load note', err);
    }
  }

  function cancelEdit() {
    editingNote = null;
  }

  /** PocketbaseService.update<T>(collectionName, item: T). */
  async function saveNote() {
    const note = editingNote;
    if (!note) return;
    const title = editTitle.trim();
    const content = editContent.trim();
    try {
      await pocketbaseService.update<Note>('notes', {
        ...note,
        title: title || 'Untitled',
        content: content || '',
      });
      editingNote = null;
      await loadNotes();
    } catch (err) {
      console.error('Failed to update note', err);
    }
  }

  /** PocketbaseService.delete(collectionName, id). */
  async function deleteNote(noteId: string) {
    if (editingNote?.id === noteId) editingNote = null;
    try {
      await pocketbaseService.delete('notes', noteId);
      await loadNotes();
    } catch (err) {
      console.error('Failed to delete note', err);
    }
  }
</script>

<div class="page">
  <header class="header">
    <h1>PocketNotes</h1>
    {#if isLoggedIn}
      <div class="user-row">
        <span class="user-email">{user?.email ?? 'Logged in'}</span>
        <button type="button" class="btn btn-outline" onclick={logout}>Log out</button>
      </div>
    {/if}
  </header>

  <main class="main">
    {#if !isLoggedIn}
      <!-- Login form: uses PocketBase auth (pb), not PocketbaseService -->
      <section class="card login-card">
        <h2>Log in</h2>
        <form
          class="login-form"
          onsubmit={(e) => {
            e.preventDefault();
            login();
          }}
        >
          <input type="email" placeholder="Email" bind:value={email} class="input" />
          <input type="password" placeholder="Password" bind:value={password} class="input" />
          {#if authError}
            <p class="error">{authError}</p>
          {/if}
          <button type="submit" class="btn btn-primary" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    {:else}
      <!-- Notes section: uses PocketbaseService.getAll and .create -->
      <section class="card notes-section">
        <h2>My notes</h2>

        {#if notesLoading}
          <p class="muted">Loading notes…</p>
        {:else if !hasNotes}
          <p class="muted">No notes yet. Add one below.</p>
        {:else}
          <ul class="notes-list">
            {#each notes as note (note.id)}
              <li class="note-item">
                {#if editingNote?.id === note.id}
                  <div class="edit-note-inline">
                    <div class="form-row">
                      <label>Title</label>
                      <input type="text" bind:value={editTitle} class="input" />
                    </div>
                    <div class="form-row">
                      <label>Content</label>
                      <textarea bind:value={editContent} class="input textarea" rows="2" />
                    </div>
                    <div class="note-actions">
                      <button type="button" class="btn btn-primary btn-sm" onclick={saveNote}>Save</button>
                      <button type="button" class="btn btn-outline btn-sm" onclick={cancelEdit}>Cancel</button>
                    </div>
                  </div>
                {:else}
                  <strong>{note.title}</strong>
                  <span class="note-content">{note.content}</span>
                  <div class="note-actions">
                    <button type="button" class="btn btn-outline btn-sm" onclick={() => startEdit(note.id)}>Edit</button>
                    <button type="button" class="btn btn-outline btn-sm btn-danger" onclick={() => deleteNote(note.id)}>Delete</button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}

        <div class="add-note">
          <p class="comment">PocketbaseService.create&lt;Note&gt;('notes', &#123; title, content, user &#125;)</p>
          <div class="form-row">
            <label for="note-title">Title</label>
            <input id="note-title" type="text" placeholder="Note title" bind:value={newTitle} class="input" />
          </div>
          <div class="form-row">
            <label for="note-content">Content</label>
            <textarea
              id="note-content"
              placeholder="Note content (optional)"
              bind:value={newContent}
              class="input textarea"
              rows="3"
            />
          </div>
          <button type="button" class="btn btn-primary" onclick={addNote}>Add note</button>
        </div>
      </section>
    {/if}
  </main>
</div>

<style>
  .page {
    font-family: system-ui, -apple-system, sans-serif;
    max-width: 560px;
    margin: 0 auto;
    padding: 1.5rem;
  }

  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 2rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid #e5e7eb;
  }

  .header h1 {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
  }

  .user-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .user-email {
    font-size: 0.875rem;
    color: #6b7280;
  }

  .card {
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    padding: 1.5rem;
  }

  .card h2 {
    margin: 0 0 1rem;
    font-size: 1.125rem;
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .input {
    padding: 0.5rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 1rem;
  }

  .input.textarea {
    resize: vertical;
    min-height: 2.5rem;
  }

  .error {
    margin: 0;
    font-size: 0.875rem;
    color: #dc2626;
  }

  .muted {
    margin: 0 0 1rem;
    font-size: 0.875rem;
    color: #6b7280;
  }

  .btn {
    padding: 0.5rem 1rem;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    border: none;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1d4ed8;
  }

  .btn-primary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-outline {
    background: transparent;
    border: 1px solid #d1d5db;
    color: #374151;
  }

  .btn-outline:hover {
    background: #f3f4f6;
  }

  .notes-list {
    list-style: none;
    margin: 0 0 1.5rem;
    padding: 0;
  }

  .note-item {
    padding: 0.75rem;
    margin-bottom: 0.5rem;
    background: white;
    border: 1px solid #e5e7eb;
    border-radius: 0.375rem;
  }

  .note-item strong {
    display: block;
    margin-bottom: 0.25rem;
  }

  .note-content {
    font-size: 0.875rem;
    color: #4b5563;
    white-space: pre-wrap;
  }

  .note-actions {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .btn-sm {
    padding: 0.25rem 0.5rem;
    font-size: 0.75rem;
  }

  .btn-danger {
    color: #dc2626;
    border-color: #dc2626;
  }

  .btn-danger:hover {
    background: #fef2f2;
  }

  .edit-note-inline .form-row {
    margin-bottom: 0.5rem;
  }

  .edit-note-inline .form-row label {
    font-size: 0.75rem;
  }

  .add-note {
    padding-top: 1rem;
    border-top: 1px solid #e5e7eb;
  }

  .add-note .form-row {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-bottom: 1rem;
  }

  .add-note .form-row label {
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
  }

  .add-note .input,
  .add-note .textarea {
    width: 100%;
    box-sizing: border-box;
  }

  .add-note .textarea {
    min-height: 4rem;
    resize: vertical;
  }

  .add-note .btn {
    margin-top: 0.25rem;
  }

  .comment {
    font-size: 0.75rem;
    color: #9ca3af;
    margin-bottom: 0.5rem;
    font-family: ui-monospace, monospace;
  }
</style>
