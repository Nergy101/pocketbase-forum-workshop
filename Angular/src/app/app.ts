import { Component, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { pb } from './services/pocketbase';
import { pocketbaseService } from './services/pocketbase.service';
import type { Note } from './models/note';

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit, OnDestroy {
  // Auth state: we use the raw PocketBase client (pb) for login/logout.
  // pb.authStore.model is the current user record when logged in.
  protected readonly user = signal<{ id: string; email?: string } | null>(null);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly authError = signal('');
  protected readonly loading = signal(false);

  // Notes: we use PocketbaseService for all 5 typed methods: getAll, getOne, create, update, delete.
  protected readonly notes = signal<Note[]>([]);
  protected readonly newTitle = signal('');
  protected readonly newContent = signal('');
  protected readonly notesLoading = signal(false);
  /** Note being edited: set when Edit is clicked (fetched via getOne). */
  protected readonly editingNote = signal<Note | null>(null);
  protected readonly editTitle = signal('');
  protected readonly editContent = signal('');

  protected readonly isLoggedIn = computed(() => this.user() !== null);
  protected readonly hasNotes = computed(() => this.notes().length > 0);

  private unsubscribeAuth: (() => void) | null = null;
  /** Realtime: unsubscribe from notes collection (cleanup). */
  private unsubscribeNotes: (() => Promise<void>) | null = null;

  ngOnInit(): void {
    this.user.set(pb.authStore.model as { id: string; email?: string } | null);
    if (this.user()) {
      this.loadNotes();
      this.subscribeNotes();
    }
    this.unsubscribeAuth = pb.authStore.onChange(() => {
      this.user.set(pb.authStore.model as { id: string; email?: string } | null);
      if (!pb.authStore.model) {
        this.notes.set([]);
        this.cleanupNotesRealtime();
      } else {
        this.loadNotes();
        this.subscribeNotes();
      }
    });
  }

  ngOnDestroy(): void {
    this.unsubscribeAuth?.();
    this.cleanupNotesRealtime();
  }

  /** Subscribe to realtime changes on the notes collection; refetch list on any create/update/delete. */
  private async subscribeNotes(): Promise<void> {
    if (this.unsubscribeNotes) return;
    try {
      this.unsubscribeNotes = await pb.collection('notes').subscribe<Note>(
        '*',
        () => this.loadNotes(),
        { filter: `user = "${this.user()?.id ?? ''}"` }
      );
    } catch (err) {
      console.error('Realtime subscribe failed', err);
    }
  }

  private cleanupNotesRealtime(): void {
    if (this.unsubscribeNotes) {
      this.unsubscribeNotes().catch(() => {});
      this.unsubscribeNotes = null;
    }
  }

  /** Login using the PocketBase client directly (auth API). */
  protected async login(): Promise<void> {
    this.authError.set('');
    this.loading.set(true);
    try {
      // Auth is done on the pb instance, not via PocketbaseService.
      await pb.collection('users').authWithPassword(this.email(), this.password());
      this.user.set(pb.authStore.model as { id: string; email?: string } | null);
      await this.loadNotes();
    } catch (err: unknown) {
      this.authError.set(err instanceof Error ? err.message : 'Login failed');
    } finally {
      this.loading.set(false);
    }
  }

  /** Logout: clear the auth store and cleanup realtime subscription. */
  protected logout(): void {
    this.cleanupNotesRealtime();
    pb.authStore.clear();
    this.user.set(null);
    this.notes.set([]);
  }

  /**
   * Load notes for the current user using PocketbaseService.getAll.
   * ListOptions.filter restricts to notes where user = current user id.
   */
  protected async loadNotes(): Promise<void> {
    const u = this.user();
    if (!u?.id) return;
    this.notesLoading.set(true);
    try {
      const list = await pocketbaseService.getAll<Note>('notes', {
        filter: `user = "${u.id}"`,
        sort: '-created',
      });
      this.notes.set(list);
    } catch (err) {
      console.error('Failed to load notes', err);
      this.notes.set([]);
    } finally {
      this.notesLoading.set(false);
    }
  }

  /**
   * Create a note using PocketbaseService.create.
   * Typed: create<T>(collectionName, item: Partial<T>).
   */
  protected async addNote(): Promise<void> {
    const u = this.user();
    if (!u?.id) return;
    const title = this.newTitle().trim();
    const content = this.newContent().trim();
    if (!title && !content) return;
    try {
      await pocketbaseService.create<Note>('notes', {
        title: title || 'Untitled',
        content: content || '',
        user: u.id,
      });
      this.newTitle.set('');
      this.newContent.set('');
      await this.loadNotes();
    } catch (err) {
      console.error('Failed to create note', err);
    }
  }

  /**
   * Open edit: fetch one note with PocketbaseService.getOne (typed getOne<T>).
   */
  protected async startEdit(noteId: string): Promise<void> {
    try {
      const note = await pocketbaseService.getOne<Note>('notes', noteId);
      this.editingNote.set(note);
      this.editTitle.set(note.title);
      this.editContent.set(note.content);
    } catch (err) {
      console.error('Failed to load note', err);
    }
  }

  protected cancelEdit(): void {
    this.editingNote.set(null);
  }

  /**
   * Save edited note using PocketbaseService.update (typed update<T extends BaseModel>).
   */
  protected async saveNote(): Promise<void> {
    const note = this.editingNote();
    if (!note) return;
    const title = this.editTitle().trim();
    const content = this.editContent().trim();
    try {
      await pocketbaseService.update<Note>('notes', {
        ...note,
        title: title || 'Untitled',
        content: content || '',
      });
      this.editingNote.set(null);
      await this.loadNotes();
    } catch (err) {
      console.error('Failed to update note', err);
    }
  }

  /**
   * Remove a note using PocketbaseService.delete (typed delete(collectionName, id)).
   */
  protected async deleteNote(noteId: string): Promise<void> {
    if (this.editingNote()?.id === noteId) this.editingNote.set(null);
    try {
      await pocketbaseService.delete('notes', noteId);
      await this.loadNotes();
    } catch (err) {
      console.error('Failed to delete note', err);
    }
  }
}
