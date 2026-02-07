import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly checklist = [
    { id: 1, done: false, label: 'Login Form — Email and password fields, call login()' },
    { id: 2, done: false, label: 'Notes List — Display all notes using getAllNotes(), show title and preview of content' },
    { id: 3, done: false, label: 'Create Note Form — Title and content inputs, call createNote()' },
    { id: 4, done: false, label: 'Edit Note Form — Pre-filled with existing data, call updateNote()' },
    { id: 5, done: false, label: 'Delete Button — Call deleteNote()' },
  ];

  toggle(item: { done: boolean }) {
    item.done = !item.done;
  }
}
