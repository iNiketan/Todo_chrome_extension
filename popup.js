const STORAGE_KEY = "commandStackTasks";
const STACK_TODAY = "today";
const STACK_BACKLOG = "backlog";

const dom = {
  form: document.querySelector("#taskForm"),
  title: document.querySelector("#taskTitle"),
  date: document.querySelector("#taskDate"),
  todayTitle: document.querySelector("#todayTitle"),
  weekdayTitle: document.querySelector("#weekdayTitle"),
  todayCount: document.querySelector("#todayCount"),
  todayStackCount: document.querySelector("#todayStackCount"),
  backlogStackCount: document.querySelector("#backlogStackCount"),
  todayList: document.querySelector("#todayList"),
  backlogList: document.querySelector("#backlogList"),
  todayEmpty: document.querySelector("#todayEmpty"),
  backlogEmpty: document.querySelector("#backlogEmpty"),
  backlogDrop: document.querySelector("#backlogDrop"),
  clearCompleted: document.querySelector("#clearCompleted"),
  viewCompleted: document.querySelector("#viewCompleted"),
  template: document.querySelector("#taskTemplate")
};

let tasks = [];
let draggedTaskId = null;
let pointerDrag = null;
let showCompleted = false;

const hasChromeStorage = Boolean(globalThis.chrome?.storage?.local);
const hasChromeAction = Boolean(globalThis.chrome?.action);

const storage = {
  async get() {
    if (hasChromeStorage) {
      return new Promise((resolve) => {
        chrome.storage.local.get({ [STORAGE_KEY]: [] }, (items) => {
          resolve(Array.isArray(items[STORAGE_KEY]) ? items[STORAGE_KEY] : []);
        });
      });
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const sampleTasks = createPreviewTasks();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleTasks));
      return sampleTasks;
    }

    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  async set(nextTasks) {
    if (hasChromeStorage) {
      return new Promise((resolve) => chrome.storage.local.set({ [STORAGE_KEY]: nextTasks }, resolve));
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
  }
};

function todayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysIso(baseIso, amount) {
  const [year, month, day] = baseIso.split("-").map(Number);
  const date = new Date(year, month - 1, day + amount);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function nowIso() {
  return new Date().toISOString();
}

function uid() {
  if (globalThis.crypto?.randomUUID) {
    return crypto.randomUUID();
  }

  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDateLong(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(year, month - 1, day));
}

function formatDateChip(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric"
  }).format(new Date(year, month - 1, day));
}

function formatWeekday(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(new Date(year, month - 1, day));
}

function taskOrderValue(stack) {
  const stackTasks = tasks.filter((task) => task.stack === stack);
  const highestOrder = stackTasks.reduce((highest, task) => Math.max(highest, Number(task.order) || 0), 0);
  return highestOrder + 1;
}

function normalizeTask(task, index) {
  return {
    id: task.id || uid(),
    title: String(task.title || "").trim() || "Untitled task",
    stack: task.stack === STACK_BACKLOG ? STACK_BACKLOG : STACK_TODAY,
    date: task.date || todayIso(),
    completed: Boolean(task.completed),
    createdAt: task.createdAt || nowIso(),
    updatedAt: task.updatedAt || nowIso(),
    completedAt: task.completedAt || null,
    backloggedAt: task.backloggedAt || null,
    order: Number.isFinite(Number(task.order)) ? Number(task.order) : index + 1
  };
}

function createPreviewTasks() {
  const today = todayIso();
  return [
    createTask("Review product feedback", today, STACK_TODAY, 1),
    createTask("Reply to customer emails", today, STACK_TODAY, 2),
    createTask("Prepare Q2 metrics deck", addDaysIso(today, 1), STACK_TODAY, 3),
    createTask("Update onboarding doc", addDaysIso(today, -3), STACK_BACKLOG, 1),
    createTask("Refactor billing flow", addDaysIso(today, -4), STACK_BACKLOG, 2)
  ];
}

function createTask(title, date, stack = STACK_TODAY, order = taskOrderValue(stack)) {
  const timestamp = nowIso();
  return {
    id: uid(),
    title: title.trim(),
    stack,
    date,
    completed: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
    backloggedAt: stack === STACK_BACKLOG ? timestamp : null,
    order
  };
}

function todayIncompleteCount(nextTasks = tasks) {
  const today = todayIso();
  return nextTasks.filter((task) => task.stack === STACK_TODAY && !task.completed && task.date === today).length;
}

function visibleStackTasks(stack) {
  return tasks
    .filter((task) => task.stack === stack)
    .filter((task) => showCompleted || !task.completed)
    .sort((a, b) => {
      const completedSort = Number(a.completed) - Number(b.completed);
      if (completedSort !== 0) return completedSort;
      return (Number(a.order) || 0) - (Number(b.order) || 0);
    });
}

async function persist(nextTasks) {
  tasks = nextTasks.map(normalizeTask);
  await storage.set(tasks);
  updateBadge();
  render();
}

async function updateBadge() {
  if (!hasChromeAction) return;

  const count = todayIncompleteCount();
  await chrome.action.setBadgeText({ text: count === 0 ? "" : count > 99 ? "99+" : String(count) });
  await chrome.action.setBadgeBackgroundColor({ color: "#2458f6" });
}

async function rolloverBacklog() {
  const today = todayIso();
  let changed = false;
  const timestamp = nowIso();

  const nextTasks = tasks.map((task) => {
    if (task.stack === STACK_TODAY && !task.completed && task.date < today) {
      changed = true;
      return {
        ...task,
        stack: STACK_BACKLOG,
        backloggedAt: task.backloggedAt || timestamp,
        updatedAt: timestamp,
        order: taskOrderValue(STACK_BACKLOG)
      };
    }

    return task;
  });

  if (changed) {
    await persist(reorderAll(nextTasks));
  }
}

function reorderAll(nextTasks) {
  const counters = { [STACK_TODAY]: 0, [STACK_BACKLOG]: 0 };
  return nextTasks
    .slice()
    .sort((a, b) => {
      if (a.stack !== b.stack) return a.stack === STACK_TODAY ? -1 : 1;
      return (Number(a.order) || 0) - (Number(b.order) || 0);
    })
    .map((task) => ({
      ...task,
      order: ++counters[task.stack]
    }));
}

function moveTask(taskId, stack) {
  const currentTask = tasks.find((task) => task.id === taskId);
  if (!currentTask || currentTask.stack === stack) return;

  const today = todayIso();
  const timestamp = nowIso();
  let changed = false;

  const nextTasks = tasks.map((task) => {
    if (task.id !== taskId) return task;

    changed = true;
    if (stack === STACK_TODAY) {
      return {
        ...task,
        stack: STACK_TODAY,
        date: today,
        backloggedAt: null,
        updatedAt: timestamp,
        order: taskOrderValue(STACK_TODAY)
      };
    }

    return {
      ...task,
      stack: STACK_BACKLOG,
      backloggedAt: task.backloggedAt || timestamp,
      updatedAt: timestamp,
      order: taskOrderValue(STACK_BACKLOG)
    };
  });

  if (changed) {
    persist(reorderAll(nextTasks));
  }
}

function updateTask(taskId, patch) {
  const timestamp = nowIso();
  const nextTasks = tasks.map((task) => {
    if (task.id !== taskId) return task;

    return {
      ...task,
      ...patch,
      updatedAt: timestamp
    };
  });

  persist(nextTasks);
}

function deleteTask(taskId) {
  persist(reorderAll(tasks.filter((task) => task.id !== taskId)));
}

function clearCompleted() {
  persist(reorderAll(tasks.filter((task) => !task.completed)));
}

function render() {
  const today = todayIso();
  dom.todayTitle.textContent = formatDateLong(today);
  dom.weekdayTitle.textContent = formatWeekday(today);

  const incompleteToday = todayIncompleteCount();
  dom.todayCount.textContent = String(incompleteToday);
  dom.todayStackCount.textContent = String(visibleStackTasks(STACK_TODAY).length);
  dom.backlogStackCount.textContent = String(visibleStackTasks(STACK_BACKLOG).length);

  renderStack(dom.todayList, STACK_TODAY);
  renderStack(dom.backlogList, STACK_BACKLOG);

  dom.todayEmpty.classList.toggle("is-visible", visibleStackTasks(STACK_TODAY).length === 0);
  dom.backlogEmpty.classList.toggle("is-visible", visibleStackTasks(STACK_BACKLOG).length === 0);
  dom.clearCompleted.disabled = tasks.every((task) => !task.completed);
  dom.viewCompleted.textContent = showCompleted ? "Hide completed" : "View completed";
  dom.viewCompleted.setAttribute("aria-pressed", String(showCompleted));
}

function renderStack(container, stack) {
  container.textContent = "";
  const fragment = document.createDocumentFragment();

  visibleStackTasks(stack).forEach((task) => {
    fragment.appendChild(renderTask(task));
  });

  container.appendChild(fragment);
}

function renderTask(task) {
  const node = dom.template.content.firstElementChild.cloneNode(true);
  const checkbox = node.querySelector(".task-check");
  const titleInput = node.querySelector(".task-title-input");
  const dateChip = node.querySelector(".date-chip");
  const dragHandle = node.querySelector(".drag-handle");

  node.dataset.id = task.id;
  node.dataset.stack = task.stack;
  node.classList.toggle("is-completed", task.completed);

  checkbox.checked = task.completed;
  titleInput.value = task.title;
  dateChip.textContent = formatDateChip(task.date);
  dateChip.className = `date-chip ${dateChipTone(task.date)}`;

  node.addEventListener("dragstart", (event) => {
    draggedTaskId = task.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", task.id);
    node.classList.add("is-dragging");
    dom.backlogDrop.hidden = task.stack === STACK_BACKLOG;
  });

  node.addEventListener("dragend", () => {
    draggedTaskId = null;
    node.classList.remove("is-dragging");
    dom.backlogDrop.hidden = true;
    clearDragClasses();
  });

  dragHandle.addEventListener("mousedown", (event) => beginPointerDrag(event, task.id, node));

  checkbox.addEventListener("change", () => {
    updateTask(task.id, {
      completed: checkbox.checked,
      completedAt: checkbox.checked ? nowIso() : null
    });
  });

  titleInput.addEventListener("change", () => {
    const title = titleInput.value.trim();
    if (!title) {
      titleInput.value = task.title;
      return;
    }
    updateTask(task.id, { title });
  });

  titleInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      titleInput.blur();
    }
  });

  node.querySelector(".delete-button").addEventListener("click", () => deleteTask(task.id));

  return node;
}

function dateChipTone(date) {
  const today = todayIso();
  if (date === today) return "today";
  if (date > today) return "future";
  return "overdue";
}

function clearDragClasses() {
  [dom.todayList, dom.backlogList, dom.backlogDrop].forEach((element) => {
    element.classList.remove("drag-over");
  });
}

function beginPointerDrag(event, taskId, row) {
  if (event.button !== 0) return;

  event.preventDefault();
  const rect = row.getBoundingClientRect();
  const clone = row.cloneNode(true);
  clone.classList.add("pointer-clone");
  clone.style.width = `${rect.width}px`;
  document.body.appendChild(clone);

  draggedTaskId = taskId;
  pointerDrag = {
    clone,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    sourceStack: row.dataset.stack,
    taskId
  };

  row.classList.add("is-dragging");
  dom.backlogDrop.hidden = row.dataset.stack === STACK_BACKLOG;
  movePointerClone(event.clientX, event.clientY);
  document.addEventListener("mousemove", handlePointerMove);
  document.addEventListener("mouseup", handlePointerUp, { once: true });
}

function movePointerClone(x, y) {
  if (!pointerDrag) return;

  pointerDrag.clone.style.left = `${x - pointerDrag.offsetX}px`;
  pointerDrag.clone.style.top = `${y - pointerDrag.offsetY}px`;
}

function dropTargetFromPoint(x, y) {
  const target = document.elementFromPoint(x, y)?.closest("[data-stack]");
  if (!target) return null;

  const stackElement = target.matches(".task-list, .drop-zone")
    ? target
    : target.closest(".task-list, .drop-zone");

  return {
    stack: target.dataset.stack,
    element: stackElement || target
  };
}

function handlePointerMove(event) {
  if (!pointerDrag) return;

  event.preventDefault();
  movePointerClone(event.clientX, event.clientY);
  clearDragClasses();

  const target = dropTargetFromPoint(event.clientX, event.clientY);
  if (target) {
    target.element.classList.add("drag-over");
  }
}

function handlePointerUp(event) {
  if (!pointerDrag) return;

  const target = dropTargetFromPoint(event.clientX, event.clientY);
  const { clone, sourceStack, taskId } = pointerDrag;

  document.removeEventListener("mousemove", handlePointerMove);
  document.querySelectorAll(".task-row.is-dragging").forEach((row) => row.classList.remove("is-dragging"));
  clone.remove();
  pointerDrag = null;
  draggedTaskId = null;
  dom.backlogDrop.hidden = true;
  clearDragClasses();

  if (target?.stack && target.stack !== sourceStack) {
    moveTask(taskId, target.stack);
  }
}

function wireDropTarget(element, stack) {
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    element.classList.add("drag-over");
  });

  element.addEventListener("dragleave", () => {
    element.classList.remove("drag-over");
  });

  element.addEventListener("drop", (event) => {
    event.preventDefault();
    const taskId = event.dataTransfer.getData("text/plain") || draggedTaskId;
    clearDragClasses();
    dom.backlogDrop.hidden = true;

    if (taskId) {
      moveTask(taskId, stack);
    }
  });
}

function handleSubmit(event) {
  event.preventDefault();
  const title = dom.title.value.trim();
  const date = dom.date.value || todayIso();

  if (!title) return;

  const stack = date < todayIso() ? STACK_BACKLOG : STACK_TODAY;
  const task = createTask(title, date, stack);

  persist(reorderAll([...tasks, task]));
  dom.title.value = "";
  dom.date.value = todayIso();
  dom.title.focus();
}

async function init() {
  dom.date.value = todayIso();
  tasks = (await storage.get()).map(normalizeTask);
  await rolloverBacklog();
  await updateBadge();
  render();

  dom.form.addEventListener("submit", handleSubmit);
  dom.clearCompleted.addEventListener("click", clearCompleted);
  dom.viewCompleted.addEventListener("click", () => {
    showCompleted = !showCompleted;
    render();
  });

  wireDropTarget(dom.todayList, STACK_TODAY);
  wireDropTarget(dom.backlogList, STACK_BACKLOG);
  wireDropTarget(dom.backlogDrop, STACK_BACKLOG);
}

init();
