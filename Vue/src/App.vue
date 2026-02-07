<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { pb } from './services/pocketbase';
import { pocketbaseService } from './services/pocketbase.service';
import type { Note } from './models/note';

type AuthUser = { id: string; email?: string } | null;

// Auth state: we use the raw PocketBase client (pb) for login/logout.
const user = ref<AuthUser>(pb.authStore.model as AuthUser);
const email = ref('');
const password = ref('');
const authError = ref('');
const loading = ref(false);

// Notes: we use PocketbaseService for all 5 typed methods: getAll, getOne, create, update, delete.
const notes = ref<Note[]>([]);
const newTitle = ref('');
const newContent = ref('');
const notesLoading = ref(false);
const editingNote = ref<Note | null>(null);
const editTitle = ref('');
const editContent = ref('');

const isLoggedIn = computed(() => !!user.value);
const hasNotes = computed(() => notes.value.length > 0);

let unsubscribeAuth: (() => void) | null = null;
/** Realtime: unsubscribe from notes collection (cleanup). */
const notesUnsubRef = ref<(() => Promise<void>) | null>(null);

onMounted(() => {
  user.value = pb.authStore.model as AuthUser;
  unsubscribeAuth = pb.authStore.onChange(() => {
    user.value = pb.authStore.model as AuthUser;
    if (!pb.authStore.model) {
      notes.value = [];
      cleanupNotesRealtime();
    } else {
      loadNotes();
      subscribeNotes();
    }
  });
});
onUnmounted(() => {
  unsubscribeAuth?.();
  cleanupNotesRealtime();
});

watch(
  () => user.value?.id,
  (userId) => {
    if (!userId) {
      notes.value = [];
      cleanupNotesRealtime();
      return;
    }
    loadNotes();
    subscribeNotes();
  },
  { immediate: true }
);

/** Subscribe to realtime changes on the notes collection; refetch list on any create/update/delete. */
function subscribeNotes() {
  if (notesUnsubRef.value) return;
  const uid = user.value?.id;
  if (!uid) return;
  pb.collection('notes')
    .subscribe<Note>('*', () => loadNotes(), { filter: `user = "${uid}"` })
    .then((unsub) => {
      notesUnsubRef.value = unsub;
    })
    .catch((err) => console.error('Realtime subscribe failed', err));
}

function cleanupNotesRealtime() {
  const unsub = notesUnsubRef.value;
  notesUnsubRef.value = null;
  if (unsub) unsub().catch(() => {});
}

async function login() {
  authError.value = '';
  loading.value = true;
  try {
    await pb.collection('users').authWithPassword(email.value, password.value);
    user.value = pb.authStore.model as AuthUser;
    await loadNotes();
  } catch (err: unknown) {
    authError.value = err instanceof Error ? err.message : 'Login failed';
  } finally {
    loading.value = false;
  }
}

function logout() {
  cleanupNotesRealtime();
  pb.authStore.clear();
  user.value = null;
  notes.value = [];
}

/** PocketbaseService.getAll<T>(collectionName, options?) – typed list. */
async function loadNotes() {
  if (!user.value?.id) return;
  notesLoading.value = true;
  try {
    const list = await pocketbaseService.getAll<Note>('notes', {
      filter: `user = "${user.value.id}"`,
      sort: '-created',
    });
    notes.value = list;
  } catch (err) {
    console.error('Failed to load notes', err);
    notes.value = [];
  } finally {
    notesLoading.value = false;
  }
}

/** PocketbaseService.create<T>(collectionName, item: Partial<T>). */
async function addNote() {
  if (!user.value?.id) return;
  const title = newTitle.value.trim();
  const content = newContent.value.trim();
  if (!title && !content) return;
  try {
    await pocketbaseService.create<Note>('notes', {
      title: title || 'Untitled',
      content: content || '',
      user: user.value.id,
    });
    newTitle.value = '';
    newContent.value = '';
    await loadNotes();
  } catch (err) {
    console.error('Failed to create note', err);
  }
}

/** PocketbaseService.getOne<T>(collectionName, id, options?) – fetch single note. */
async function startEdit(noteId: string) {
  try {
    const note = await pocketbaseService.getOne<Note>('notes', noteId);
    editingNote.value = note;
    editTitle.value = note.title;
    editContent.value = note.content;
  } catch (err) {
    console.error('Failed to load note', err);
  }
}

function cancelEdit() {
  editingNote.value = null;
}

/** PocketbaseService.update<T>(collectionName, item: T). */
async function saveNote() {
  const note = editingNote.value;
  if (!note) return;
  const title = editTitle.value.trim();
  const content = editContent.value.trim();
  try {
    await pocketbaseService.update<Note>('notes', {
      ...note,
      title: title || 'Untitled',
      content: content || '',
    });
    editingNote.value = null;
    await loadNotes();
  } catch (err) {
    console.error('Failed to update note', err);
  }
}

/** PocketbaseService.delete(collectionName, id). */
async function deleteNote(noteId: string) {
  if (editingNote.value?.id === noteId) editingNote.value = null;
  try {
    await pocketbaseService.delete('notes', noteId);
    await loadNotes();
  } catch (err) {
    console.error('Failed to delete note', err);
  }
}
</script>

<template>
  <div class="page">
    <header class="header">
      <h1>PocketNotes</h1>
      <div v-if="isLoggedIn" class="user-row">
        <span class="user-email">{{ user?.email ?? 'Logged in' }}</span>
        <button type="button" class="btn btn-outline" @click="logout">Log out</button>
      </div>
    </header>

    <main class="main">
      <section v-if="!isLoggedIn" class="card login-card">
        <h2>Log in</h2>
        <form class="login-form" @submit.prevent="login">
          <input v-model="email" type="email" placeholder="Email" class="input" />
          <input v-model="password" type="password" placeholder="Password" class="input" />
          <p v-if="authError" class="error">{{ authError }}</p>
          <button type="submit" class="btn btn-primary" :disabled="loading">
            {{ loading ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>
      </section>

      <section v-else class="card notes-section">
        <h2>My notes</h2>

        <p v-if="notesLoading" class="muted">Loading notes…</p>
        <p v-else-if="!hasNotes" class="muted">No notes yet. Add one below.</p>
        <ul v-else class="notes-list">
          <li v-for="note in notes" :key="note.id" class="note-item">
            <div v-if="editingNote?.id === note.id" class="edit-note-inline">
              <div class="form-row">
                <label>Title</label>
                <input v-model="editTitle" type="text" class="input" />
              </div>
              <div class="form-row">
                <label>Content</label>
                <textarea v-model="editContent" class="input textarea" rows="2" />
              </div>
              <div class="note-actions">
                <button type="button" class="btn btn-primary btn-sm" @click="saveNote">Save</button>
                <button type="button" class="btn btn-outline btn-sm" @click="cancelEdit">Cancel</button>
              </div>
            </div>
            <template v-else>
              <strong>{{ note.title }}</strong>
              <span class="note-content">{{ note.content }}</span>
              <div class="note-actions">
                <button type="button" class="btn btn-outline btn-sm" @click="startEdit(note.id)">Edit</button>
                <button type="button" class="btn btn-outline btn-sm btn-danger" @click="deleteNote(note.id)">Delete</button>
              </div>
            </template>
          </li>
        </ul>

        <div class="add-note">
          <p class="comment">PocketbaseService.create&lt;Note&gt;('notes', &#123; title, content, user &#125;)</p>
          <div class="form-row">
            <label for="note-title">Title</label>
            <input id="note-title" v-model="newTitle" type="text" placeholder="Note title" class="input" />
          </div>
          <div class="form-row">
            <label for="note-content">Content</label>
            <textarea
              id="note-content"
              v-model="newContent"
              placeholder="Note content (optional)"
              class="input textarea"
              rows="3"
            />
          </div>
          <button type="button" class="btn btn-primary" @click="addNote">Add note</button>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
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
