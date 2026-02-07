<script lang="ts">
  type Item = { id: number; done: boolean; label: string };
  let checklist = $state<Item[]>([
    { id: 1, done: false, label: 'Login Form — Email and password fields, call login()' },
    { id: 2, done: false, label: 'Notes List — Display all notes using getAllNotes(), show title and preview of content' },
    { id: 3, done: false, label: 'Create Note Form — Title and content inputs, call createNote()' },
    { id: 4, done: false, label: 'Edit Note Form — Pre-filled with existing data, call updateNote()' },
    { id: 5, done: false, label: 'Delete Button — Call deleteNote()' },
  ]);

  function toggle(id: number) {
    checklist = checklist.map((item) =>
      item.id === id ? { ...item, done: !item.done } : item
    );
  }
</script>

<div class="page">
  <h1 class="title">PocketNotes</h1>
  <p class="subtitle">Workshop checklist</p>
  <ul class="checklist">
    {#each checklist as item (item.id)}
      <li class="checklist-item">
        <label>
          <input type="checkbox" checked={item.done} onchange={() => toggle(item.id)} />
          <span class={item.done ? 'done' : ''}>{item.label}</span>
        </label>
      </li>
    {/each}
  </ul>
</div>

<style>
  .page {
    font-family: system-ui, -apple-system, sans-serif;
    max-width: 560px;
    margin: 0 auto;
    padding: 2rem;
  }

  .title {
    margin: 0 0 0.25rem;
    font-size: 1.75rem;
    font-weight: 700;
  }

  .subtitle {
    margin: 0 0 1.5rem;
    font-size: 0.9375rem;
    color: #6b7280;
  }

  .checklist {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .checklist-item {
    padding: 0.5rem 0;
    border-bottom: 1px solid #e5e7eb;
  }

  .checklist-item:last-child {
    border-bottom: none;
  }

  .checklist-item label {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.9375rem;
    line-height: 1.4;
  }

  .checklist-item input[type="checkbox"] {
    margin-top: 0.2rem;
    flex-shrink: 0;
  }

  .checklist-item .done {
    color: #6b7280;
    text-decoration: line-through;
  }
</style>
