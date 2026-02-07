import { useState } from 'react';
import './App.css';

const INITIAL_CHECKLIST = [
  { id: 1, done: false, label: 'Login Form — Email and password fields, call login()' },
  { id: 2, done: false, label: 'Notes List — Display all notes using getAllNotes(), show title and preview of content' },
  { id: 3, done: false, label: 'Create Note Form — Title and content inputs, call createNote()' },
  { id: 4, done: false, label: 'Edit Note Form — Pre-filled with existing data, call updateNote()' },
  { id: 5, done: false, label: 'Delete Button — Call deleteNote()' },
];

export default function App() {
  const [checklist, setChecklist] = useState(INITIAL_CHECKLIST);

  function toggle(id: number) {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  }

  return (
    <div className="page">
      <h1 className="title">PocketNotes</h1>
      <p className="subtitle">Workshop checklist</p>
      <ul className="checklist">
        {checklist.map((item) => (
          <li key={item.id} className="checklist-item">
            <label>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggle(item.id)}
              />
              <span className={item.done ? 'done' : ''}>{item.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
