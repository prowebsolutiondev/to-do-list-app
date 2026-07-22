/*
  PulseTask — To-Do List (Vanilla JS)
  Features:
  - Add / Edit / Delete tasks
  - Complete / Undo
  - Drag-and-drop sorting
  - Due date + time
  - Priority (High/Medium/Low)
  - Categories/tags + quick chips
  - Filters: All/Completed/Pending + priority + tag + search
  - LocalStorage persistence
  - Dark/Light mode toggle
  - Task counter + progress statistics
  - Clear completed button
  - Empty state
  - Reminders (in-app toast + optional Notifications API)
  - Keyboard shortcuts
*/

(() => {
  'use strict';

  // -----------------------------
  // Utilities
  // -----------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => crypto?.randomUUID?.() ?? `t_${Date.now()}_${Math.random().toString(16).slice(2)}`;

  const pad2 = (n) => String(n).padStart(2, '0');

  function combineDateTime(dateStr, timeStr) {
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T${timeStr || '00:00'}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function toLocalISODate(d) {
    // yyyy-mm-dd in local time
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatDue(d) {
    if (!(d instanceof Date)) return '';
    const now = new Date();
    const isSameDay =
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    if (isSameDay) return `Due today · ${time}`;
    return `Due · ${date}${time ? ` · ${time}` : ''}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '<')
      .replaceAll('>', '>')
      .replaceAll('"', '"')
      .replaceAll("'", '&#39;');
  }

  // -----------------------------
  // Storage
  // -----------------------------
  const STORAGE_KEY = 'pulsetask:v1';

  /** @returns {{tasks: any[], theme: 'dark'|'light', version:number}} */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { tasks: [], theme: 'dark', version: 1 };
      const parsed = JSON.parse(raw);
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        version: parsed.version ?? 1,
      };
    } catch {
      return { tasks: [], theme: 'dark', version: 1 };
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // -----------------------------
  // App state
  // -----------------------------
  const state = loadState();
  const tasks = state.tasks;

  const ui = {
    taskList: $('#taskList'),
    emptyState: $('#emptyState'),
    loadingOverlay: $('#loadingOverlay'),

    searchInput: $('#searchInput'),
    clearSearchBtn: $('#clearSearchBtn'),

    themeToggle: $('#themeToggle'),
    themeToggleLabel: $('#themeToggleLabel'),

    addTaskBtn: $('#addTaskBtn'),
    emptyAddBtn: $('#emptyAddBtn'),

    taskModal: $('#taskModal'),
    taskForm: $('#taskForm'),
    editTaskId: $('#editTaskId'),

    taskTitle: $('#taskTitle'),
    taskCategory: $('#taskCategory'),
    taskPriority: $('#taskPriority'),
    taskDue: $('#taskDue'),
    taskTime: $('#taskTime'),
    taskReminder: $('#taskReminder'),
    taskNotes: $('#taskNotes'),

    cancelTaskBtn: $('#cancelTaskBtn'),
    modalHint: $('#modalHint'),

    saveTaskBtn: $('#saveTaskBtn'),
    clearCompletedBtn: $('#clearCompletedBtn'),

    priorityFilter: $('#prioritySelect'),
    tagFilter: $('#tagSelect'),

    segmentedItems: $$('.segmented__item'),

    stats: {
      total: $('#statTotal'),
      completed: $('#statCompleted'),
      pending: $('#statPending'),
      onTime: $('#statOnTime'),
    },

    chips: $$('.chip'),
    listSubtle: $('#listSubtle'),

    toasts: $('#toasts'),
  };

  // -----------------------------
  // Theme
  // -----------------------------
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    ui.themeToggleLabel.textContent = theme === 'dark' ? 'Dark' : 'Light';
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.theme);
    saveState(state);
    addToast('Theme updated', `Switched to ${state.theme} mode.`, 'theme');
  }

  ui.themeToggle.addEventListener('click', toggleTheme);

  // -----------------------------
  // Toasts
  // -----------------------------
  function addToast(title, desc, kind = 'info') {
    const toast = document.createElement('div');
    toast.className = 'toast';

    const iconSvg =
      kind === 'success'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        : kind === 'warning'
          ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 9V13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 17H12.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10.3 4.3L2.6 18.2c-.8 1.4.2 3.1 1.8 3.1h15.2c1.6 0 2.6-1.7 1.8-3.1L13.7 4.3c-.8-1.4-2.8-1.4-3.4 0Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`
          : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2Z" stroke="currentColor" stroke-width="2"/><path d="M12 8v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 16h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

    toast.innerHTML = `
      <div class="toast__icon" aria-hidden="true">${iconSvg}</div>
      <div>
        <div class="toast__title">${escapeHtml(title)}</div>
        <div class="toast__desc">${escapeHtml(desc)}</div>
      </div>
      <button class="toast__close" type="button" aria-label="Dismiss notification">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
    `;

    ui.toasts.appendChild(toast);

    const closeBtn = $('.toast__close', toast);
    const timeout = window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'opacity 200ms var(--ease), transform 200ms var(--ease)';
      window.setTimeout(() => toast.remove(), 220);
    }, 3600);

    closeBtn.addEventListener('click', () => {
      window.clearTimeout(timeout);
      toast.remove();
    });
  }

  // -----------------------------
  // Filtering & derived views
  // -----------------------------
  const filters = {
    status: 'all', // all | completed | pending
    priority: 'all', // all | high | medium | low
    tag: 'all', // all | string
    quickTag: 'all',
    search: '',
  };

  function setSegmentFilter(value) {
    filters.status = value;
    ui.segmentedItems.forEach((btn) => {
      const active = btn.dataset.filter === value;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function currentEffectiveTag() {
    // Quick chips override tag dropdown only when quickTag != all
    return filters.quickTag !== 'all' ? filters.quickTag : filters.tag;
  }

  function taskMatches(task) {
    if (filters.status === 'completed' && !task.completed) return false;
    if (filters.status === 'pending' && task.completed) return false;

    if (filters.priority !== 'all' && task.priority !== filters.priority) return false;

    const effTag = currentEffectiveTag();
    if (effTag !== 'all' && (task.category || '').toLowerCase() !== String(effTag).toLowerCase()) {
      return false;
    }

    if (filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${task.title} ${task.category || ''} ${task.notes || ''} ${task.priority || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  }

  function getVisibleTasks() {
    return tasks
      .slice()
      .filter(taskMatches);
  }

  // -----------------------------
  // Stats
  // -----------------------------
  function computeStats() {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const pending = total - completed;

    // On-time: completed tasks whose completion time (or now if completed timestamp missing) is <= due.
    const completedWithDue = tasks.filter((t) => t.completed && t.dueAt);
    let onTimeCount = 0;

    for (const t of completedWithDue) {
      const dueMs = new Date(t.dueAt).getTime();
      const completedMs = t.completedAt ? new Date(t.completedAt).getTime() : Date.now();
      if (completedMs <= dueMs) onTimeCount++;
    }

    const onTimeRate = completedWithDue.length ? Math.round((onTimeCount / completedWithDue.length) * 100) : 0;

    ui.stats.total.textContent = String(total);
    ui.stats.completed.textContent = String(completed);
    ui.stats.pending.textContent = String(pending);
    ui.stats.onTime.textContent = `${onTimeRate}%`;

    const anyCompleted = completed > 0;
    ui.clearCompletedBtn.disabled = !anyCompleted;
  }

  // -----------------------------
  // Reminders (in-app + optional Notifications API)
  // -----------------------------
  let reminderInterval = null;
  const reminderStateKey = 'pulsetask:reminders:v1';

  function loadReminderMeta() {
    try {
      const raw = localStorage.getItem(reminderStateKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveReminderMeta(meta) {
    localStorage.setItem(reminderStateKey, JSON.stringify(meta));
  }

  let reminderMeta = loadReminderMeta();

  function getReminderOffsetMinutes(selection) {
    const n = Number(selection);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  async function maybeRequestNotificationPermission() {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch {
      return false;
    }
  }

  function scheduleReminderChecks() {
    if (reminderInterval) window.clearInterval(reminderInterval);

    reminderInterval = window.setInterval(() => {
      const now = Date.now();
      const notifyAt = [];

      for (const t of tasks) {
        if (t.completed || !t.dueAt) continue;

        const offsetMin = getReminderOffsetMinutes(t.reminder);
        if (offsetMin == null) continue;

        const dueMs = new Date(t.dueAt).getTime();
        const fireAt = dueMs - offsetMin * 60_000;
        if (fireAt <= now && !reminderMeta[t.id]?.firedAt) {
          notifyAt.push({ task: t, fireAt });
        }
      }

      if (!notifyAt.length) return;

      // Mark fired first to avoid repeated toasts
      for (const { task } of notifyAt) {
        reminderMeta[task.id] = { firedAt: Date.now() };
      }
      saveReminderMeta(reminderMeta);

      // Toasts
      for (const { task } of notifyAt) {
        addToast('Reminder', `“${task.title}” is coming up.`, 'warning');
        if ('Notification' in window) {
          if (Notification.permission === 'granted') {
            try {
              new Notification('PulseTask Reminder', { body: task.title });
            } catch {
              // ignore
            }
          }
        }
      }
    }, 2000);
  }

  // -----------------------------
  // Rendering
  // -----------------------------
  function buildTaskHTML(task, index) {
    const due = task.dueAt ? new Date(task.dueAt) : null;
    const dueBadge =
      due
        ? `<span class="badge badge--due" title="Due date/time">${escapeHtml(formatDue(due))}</span>`
        : `<span class="badge badge--due" title="No due date">No due date</span>`;

    const prClass = task.priority === 'high' ? 'badge--high' : task.priority === 'low' ? 'badge--low' : 'badge--medium';
    const prLabel = task.priority[0].toUpperCase() + task.priority.slice(1);

    const category = task.category ? String(task.category) : 'Uncategorized';

    const dragIcon = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 6H9.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M15 6H15.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M9 12H9.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M15 12H15.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M9 18H9.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M15 18H15.01" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      </svg>`;

    const checkSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    const editSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 20H21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M16.5 3.5C17.3 2.7 18.6 2.7 19.4 3.5L20.5 4.6C21.3 5.4 21.3 6.7 20.5 7.5L8 20H4V16L16.5 3.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;

    const delSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 6H5H21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <path d="M8 6V4H16V6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M19 6L18 20H6L5 6" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;

    const notesLine = task.notes ? `<div class="subtle">${escapeHtml(task.notes)}</div>` : '';

    return `
      <article class="task" draggable="true" data-task-id="${escapeHtml(task.id)}" data-index="${index}">
        <button class="task__check" type="button" aria-label="Mark task as completed" data-action="toggle-complete">
          ${checkSvg}
        </button>

        <div class="task__main">
          <div class="task__title">
            <span class="task__drag-handle" aria-hidden="true">${dragIcon}</span>
            <span class="task__titleText" tabindex="0" role="button" aria-label="Task title (double-click to edit)" data-action="edit-title">${escapeHtml(task.title)}</span>
          </div>
          ${notesLine}
          <div class="task__meta">
            <span class="badge ${prClass}" title="Priority">Priority: ${escapeHtml(prLabel)}</span>
            <span class="badge" title="Category/Tag">${escapeHtml(category)}</span>
            ${dueBadge}
          </div>
        </div>

        <div class="task__actions">
          <button class="mini-btn" type="button" data-action="edit" aria-label="Edit task">${editSvg}</button>
          <button class="mini-btn mini-btn--danger" type="button" data-action="delete" aria-label="Delete task">${delSvg}</button>
        </div>
      </article>
    `;
  }

  function render() {
    ui.taskList.innerHTML = '';

    const visible = getVisibleTasks();
    ui.emptyState.hidden = visible.length !== 0;

    // Update subtle helper
    const q = filters.search.trim();
    if (q) ui.listSubtle.textContent = `Showing results for “${q}” · ${visible.length} task${visible.length === 1 ? '' : 's'}`;
    else ui.listSubtle.textContent = `Drag to reorder • Double-click to edit`;

    ui.clearCompletedBtn.disabled = !tasks.some((t) => t.completed);

    // Render tasks in underlying order (tasks array order), filtered.
    visible.forEach((t, idx) => {
      const html = buildTaskHTML(t, idx);
      const el = document.createElement('div');
      el.innerHTML = html.trim();
      const node = el.firstElementChild;
      if (t.completed) node.classList.add('is-completed');
      ui.taskList.appendChild(node);
      node.classList.add('fade-in');

      // Dragging: indicate if due soon (visual micro)
      if (!t.completed && t.dueAt) {
        const ms = new Date(t.dueAt).getTime();
        const diff = ms - Date.now();
        if (diff < 24 * 60 * 60_000 && diff > 0) {
          node.querySelector('.badge--due')?.classList.add('badge--due-soon');
        }
      }
    });

    // Populate tag filter options based on tasks
    syncTagOptions();

    computeStats();
  }

  function syncTagOptions() {
    const select = ui.tagFilter;
    const existing = select.value;

    const unique = Array.from(
      new Set(
        tasks
          .map((t) => (t.category || '').trim())
          .filter(Boolean)
          .map((s) => s.toLowerCase())
      )
    );

    // Map to original casing by first occurrence
    const casing = new Map();
    for (const t of tasks) {
      if (t.category) {
        const k = t.category.trim().toLowerCase();
        if (!casing.has(k)) casing.set(k, t.category.trim());
      }
    }

    const options = [{ value: 'all', label: 'All tags' }, ...unique.map((k) => ({ value: k, label: casing.get(k) || k }))];

    const current = existing === 'all' ? 'all' : existing.toLowerCase();
    select.innerHTML = '';
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      select.appendChild(opt);
    }
    // Keep selection if possible
    if (current !== 'all' && options.some((o) => o.value === current)) select.value = current;
    else select.value = 'all';
  }

  // -----------------------------
  // Modal (Add/Edit)
  // -----------------------------
  let editingTaskId = null;

  function openModal({ editId = null } = {}) {
    ui.taskModal.setAttribute('aria-hidden', 'false');
    editingTaskId = editId;

    // Default form values
    ui.editTaskId.value = editId ? editId : '';
    ui.saveTaskBtnLabelFallback();

    if (editId) {
      const t = tasks.find((x) => x.id === editId);
      if (t) fillFormForTask(t, true);
    } else {
      fillFormForTask(defaultTaskDraft(), false);
      ui.modalHint.textContent = 'Tip: Set a due date/time for reminders and progress stats.';
    }

    // Autofocus title
    window.setTimeout(() => ui.taskTitle.focus(), 30);
  }

  // helper to avoid null access if label id differs
  ui.saveTaskBtnLabelFallback = function () {
    const label = $('#saveTaskBtnLabel');
    if (label) {
      label.textContent = editingTaskId ? 'Save changes' : 'Save task';
    }
  };

  function closeModal() {
    ui.taskModal.setAttribute('aria-hidden', 'true');
  }

  function defaultTaskDraft() {
    // Defaults that feel premium
    const now = new Date();
    const plusDay = new Date(now.getTime() + 24 * 60_60_000);

    return {
      title: '',
      category: '',
      priority: 'medium',
      dueAt: null,
      reminder: 'off',
      notes: '',
      completed: false,
    };
  }

  function fillFormForTask(task, isEdit) {
    ui.taskTitle.value = task.title || '';
    ui.taskCategory.value = task.category || '';
    ui.taskPriority.value = task.priority || 'medium';

    if (task.dueAt) {
      const d = new Date(task.dueAt);
      ui.taskDue.value = toLocalISODate(d);
      ui.taskTime.value = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    } else {
      ui.taskDue.value = '';
      ui.taskTime.value = '';
    }

    ui.taskReminder.value = task.reminder != null ? String(task.reminder) : 'off';
    ui.taskNotes.value = task.notes || '';

    ui.modalHint.textContent = isEdit ? 'Tip: Double-click a title to quickly edit again.' : 'Tip: Add a due date/time for reminders.';
    ui.saveTaskBtnLabelFallback();
  }

  function validateTaskForm() {
    const title = ui.taskTitle.value.trim();
    if (!title) return { ok: false, message: 'Task title is required.' };
    if (title.length > 120) return { ok: false, message: 'Title is too long.' };
    return { ok: true };
  }

  function submitTaskForm(e) {
    e.preventDefault();
    const check = validateTaskForm();
    if (!check.ok) {
      addToast('Can’t save task', check.message, 'warning');
      ui.taskTitle.focus();
      return;
    }

    const title = ui.taskTitle.value.trim();
    const category = ui.taskCategory.value.trim();
    const priority = ui.taskPriority.value;
    const notes = ui.taskNotes.value.trim();
    const reminder = ui.taskReminder.value;

    const dueAtDate = ui.taskDue.value;
    const dueAtTime = ui.taskTime.value;
    let dueAt = null;

    if (dueAtDate) {
      const dt = combineDateTime(dueAtDate, dueAtTime);
      dueAt = dt ? dt.toISOString() : null;
    }

    if (editingTaskId) {
      const t = tasks.find((x) => x.id === editingTaskId);
      if (!t) return;

      t.title = title;
      t.category = category;
      t.priority = priority;
      t.notes = notes;
      t.reminder = reminder;
      t.dueAt = dueAt;

      // reset reminder fired state when due changes
      if (dueAt) {
        if (reminderMeta[t.id]?.firedAt) delete reminderMeta[t.id];
      }

      saveState(state);
      render();
      addToast('Task updated', 'Changes saved successfully.', 'success');
    } else {
      const newTask = {
        id: uid(),
        title,
        category,
        priority,
        notes,
        reminder,
        dueAt,
        completed: false,
        completedAt: null,
        createdAt: new Date().toISOString(),
      };

      tasks.push(newTask);
      saveState(state);
      render();

      addToast('Task added', 'Your task is ready to go.', 'success');

      // If reminder wants notifications, prompt once on first use.
      if (dueAt && reminder !== 'off' && 'Notification' in window) {
        maybeRequestNotificationPermission();
      }
    }

    // close
    closeModal();
  }

  // -----------------------------
  // Task actions
  // -----------------------------
  function toggleComplete(taskId) {
    const t = tasks.find((x) => x.id === taskId);
    if (!t) return;

    t.completed = !t.completed;
    t.completedAt = t.completed ? new Date().toISOString() : null;

    // If marked incomplete, allow reminders again
    if (!t.completed && reminderMeta[t.id]) delete reminderMeta[t.id];

    saveState(state);
    render();

    addToast(t.completed ? 'Marked complete' : 'Marked pending', t.completed ? 'Nice work.' : 'Back on your list.', t.completed ? 'success' : 'info');
  }

  function deleteTask(taskId) {
    const idx = tasks.findIndex((x) => x.id === taskId);
    if (idx === -1) return;
    const [removed] = tasks.splice(idx, 1);

    if (reminderMeta[removed?.id]) delete reminderMeta[removed.id];

    saveState(state);
    render();

    addToast('Task deleted', `“${removed.title}” removed.`, 'info');
  }

  function clearCompleted() {
    const before = tasks.length;
    for (const t of tasks) {
      if (t.completed && reminderMeta[t.id]) delete reminderMeta[t.id];
    }

    for (let i = tasks.length - 1; i >= 0; i--) {
      if (tasks[i].completed) tasks.splice(i, 1);
    }
    saveState(state);

    reminderMeta = loadReminderMeta();
    render();

    const removedCount = before - tasks.length;
    addToast('Cleared completed', `${removedCount} task${removedCount === 1 ? '' : 's'} removed.`, 'success');
  }

  // -----------------------------
  // Search
  // -----------------------------
  function setSearch(val) {
    filters.search = val;
    ui.clearSearchBtn.hidden = !val;
    render();
  }

  ui.searchInput.addEventListener('input', (e) => setSearch(e.target.value));
  ui.clearSearchBtn.addEventListener('click', () => {
    ui.searchInput.value = '';
    setSearch('');
    ui.searchInput.focus();
  });

  // -----------------------------
  // Filters UI
  // -----------------------------
  ui.segmentedItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      setSegmentFilter(btn.dataset.filter);
      filters.quickTag = 'all';
      ui.chips.forEach((c) => c.classList.remove('is-active'));
      render();
    });
  });

  ui.priorityFilter.addEventListener('change', () => {
    filters.priority = ui.priorityFilter.value;
    render();
  });

  ui.tagFilter.addEventListener('change', () => {
    filters.tag = ui.tagFilter.value;
    filters.quickTag = 'all';
    ui.chips.forEach((c) => c.classList.remove('is-active'));
    render();
  });

  ui.chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const tag = chip.dataset.quickTag;
      filters.quickTag = tag;
      ui.chips.forEach((c) => c.classList.toggle('is-active', c === chip));
      render();
    });
  });

  ui.clearCompletedBtn.addEventListener('click', clearCompleted);

  // -----------------------------
  // Drag-and-drop reorder
  // -----------------------------
  let dragId = null;
  let dragEl = null;

  function getTaskOrderIdsInDOM() {
    // Only consider rendered visible tasks; we need reorder in global tasks array.
    // We'll reorder the subset in their current sequence.
    return $$('.task', ui.taskList).map((el) => el.dataset.taskId);
  }

  function reorderTasksByVisibleSequence(visibleIds) {
    // Reorder tasks array to match visible order, preserving tasks not visible.
    // Approach: take current tasks, split into visible and non-visible.
    const visibleSet = new Set(visibleIds);
    const visibleTasks = tasks.filter((t) => visibleSet.has(t.id));

    // Map visibleTasks by id
    const map = new Map(visibleTasks.map((t) => [t.id, t]));

    const reorderedVisible = visibleIds.map((id) => map.get(id)).filter(Boolean);

    const nonVisible = tasks.filter((t) => !visibleSet.has(t.id));

    // Merge: keep non-visible relative positions by placing visible tasks where they currently occur.
    const result = [];
    let visibleCursor = 0;

    for (const t of tasks) {
      if (visibleSet.has(t.id)) {
        result.push(reorderedVisible[visibleCursor++]);
      } else {
        result.push(t);
      }
    }

    tasks.splice(0, tasks.length, ...result);
  }

  function attachDragHandlers() {
    // Event delegation not ideal for drag events, so we attach per render.
    const taskNodes = $$('.task', ui.taskList);
    for (const node of taskNodes) {
      node.addEventListener('dragstart', (e) => {
        dragId = node.dataset.taskId;
        dragEl = node;
        node.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        // Needed for Firefox
        e.dataTransfer.setData('text/plain', dragId);
      });

      node.addEventListener('dragend', () => {
        node.classList.remove('is-dragging');
        dragId = null;
        dragEl = null;
        // remove any visual drag-over
        $$('.task.is-drag-over', ui.taskList).forEach((n) => n.classList.remove('is-drag-over'));
      });

      node.addEventListener('dragover', (e) => {
        if (!dragEl || node === dragEl) return;
        e.preventDefault();
        node.classList.add('is-drag-over');
        e.dataTransfer.dropEffect = 'move';
      });

      node.addEventListener('dragleave', () => {
        node.classList.remove('is-drag-over');
      });

      node.addEventListener('drop', (e) => {
        e.preventDefault();
        node.classList.remove('is-drag-over');
        if (!dragId) return;

        // Reorder using the visual sequence of current visible tasks.
        // First, move DOM element in list order.
        const rect = node.getBoundingClientRect();
        const after = e.clientY - rect.top > rect.height / 2;

        const tasksInDOM = $$('.task', ui.taskList);
        const draggedNode = dragEl;
        if (!draggedNode) return;

        if (after) ui.taskList.insertBefore(draggedNode, node.nextSibling);
        else ui.taskList.insertBefore(draggedNode, node);

        const visibleIds = getTaskOrderIdsInDOM();
        reorderTasksByVisibleSequence(visibleIds);
        saveState(state);
        render();
        addToast('Reordered', 'Task order updated.', 'success');
      });
    }
  }

  // Re-attach after each render
  const originalRender = render;
  render = function () {
    // call original render logic by delegating
    // @ts-ignore
    originalRender();
    attachDragHandlers();
  };

  // -----------------------------
  // Event delegation for task actions
  // -----------------------------
  ui.taskList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const taskEl = e.target.closest('.task');
    if (!taskEl) return;

    const taskId = taskEl.dataset.taskId;

    const action = btn.dataset.action;
    if (action === 'toggle-complete') toggleComplete(taskId);
    if (action === 'delete') deleteTask(taskId);
    if (action === 'edit') openModal({ editId: taskId });
    if (action === 'edit-title') openModal({ editId: taskId });
  });

  // Double-click title
  ui.taskList.addEventListener('dblclick', (e) => {
    const titleEl = e.target.closest('.task__titleText');
    if (!titleEl) return;
    const taskEl = e.target.closest('.task');
    if (!taskEl) return;
    openModal({ editId: taskEl.dataset.taskId });
  });

  // Keyboard interaction on title
  ui.taskList.addEventListener('keydown', (e) => {
    const titleEl = e.target.closest('.task__titleText');
    if (!titleEl) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const taskEl = e.target.closest('.task');
      if (taskEl) openModal({ editId: taskEl.dataset.taskId });
    }
  });

  // Modal open/close
  ui.addTaskBtn.addEventListener('click', () => openModal({ editId: null }));
  ui.emptyAddBtn.addEventListener('click', () => openModal({ editId: null }));
  ui.cancelTaskBtn.addEventListener('click', closeModal);
  ui.taskModal.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close-modal]');
    if (close) closeModal();
  });
  ui.taskForm.addEventListener('submit', submitTaskForm);

  // Close modal on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (ui.taskModal.getAttribute('aria-hidden') === 'false') closeModal();
    }
  });

  // -----------------------------
  // Keyboard shortcuts
  // -----------------------------
  // / focuses search
  // N opens new task
  // E edits first visible task
  // Ctrl/Cmd+K clears search
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

    if (!isTyping && e.key === '/') {
      e.preventDefault();
      ui.searchInput.focus();
      return;
    }

    if (!isTyping && (e.key === 'n' || e.key === 'N')) {
      e.preventDefault();
      openModal();
      return;
    }

    if (!isTyping && (e.key === 'e' || e.key === 'E')) {
      e.preventDefault();
      const first = $$('.task', ui.taskList)[0];
      if (first) openModal({ editId: first.dataset.taskId });
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ui.searchInput.value = '';
      setSearch('');
      ui.searchInput.focus();
    }
  });

  // -----------------------------
  // Sample demo tasks on first load
  // -----------------------------
  function shouldSeedDemo() {
    // If storage empty, seed.
    return tasks.length === 0;
  }

  function seedDemoTasks() {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60_60_000);
    const in3Hours = new Date(now.getTime() + 3 * 60_60_000);

    const demo = [
      {
        id: uid(),
        title: 'Quarterly review: compile insights',
        category: 'Work',
        priority: 'high',
        notes: 'Pull metrics, highlight wins & areas to improve.',
        dueAt: tomorrow.toISOString(),
        reminder: '1440', // 1 day
        completed: false,
        createdAt: now.toISOString(),
        completedAt: null,
      },
      {
        id: uid(),
        title: 'Update client onboarding checklist',
        category: 'Work',
        priority: 'medium',
        notes: 'Remove outdated steps and add new automation flow.',
        dueAt: in3Hours.toISOString(),
        reminder: '120', // 2 hours
        completed: false,
        createdAt: now.toISOString(),
        completedAt: null,
      },
      {
        id: uid(),
        title: 'Plan weekend: fitness + groceries',
        category: 'Personal',
        priority: 'low',
        notes: 'Keep it light — focus on energy and healthy meals.',
        dueAt: null,
        reminder: 'off',
        completed: true,
        createdAt: now.toISOString(),
        completedAt: new Date(now.getTime() - 7 * 60_60_000).toISOString(),
      },
    ];

    tasks.push(...demo);

    // Persist the seeded tasks
    state.tasks = tasks;
    saveState(state);

    // Reminder meta reset
    reminderMeta = loadReminderMeta();
  }

  // -----------------------------
  // Init
  // -----------------------------
  function init() {
    applyTheme(state.theme);

    // Loading animation
    window.setTimeout(() => {
      ui.loadingOverlay.setAttribute('aria-hidden', 'true');
    }, 550);

    if (shouldSeedDemo()) {
      seedDemoTasks();
    }

    // Initial filters
    setSegmentFilter('all');
    filters.priority = ui.priorityFilter.value;
    filters.tag = ui.tagFilter.value;
    filters.quickTag = 'all';
    filters.search = '';

    // Sync chip active state
    ui.chips.forEach((c) => c.classList.toggle('is-active', c.dataset.quickTag === 'all'));

    // Initial render
    render();

    // Start reminder checks
    scheduleReminderChecks();

    // If due reminders exist, try to request permission once silently after a short delay
    const hasReminder = tasks.some((t) => t.dueAt && t.reminder !== 'off' && !t.completed);
    if (hasReminder) {
      window.setTimeout(() => {
        if ('Notification' in window) maybeRequestNotificationPermission();
      }, 900);
    }
  }

  init();
})();

