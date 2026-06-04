const STORAGE_KEY = "commandStackTasks";
const ALARM_NAME = "command-stack-rollover";

function todayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function nowIso() {
  return new Date().toISOString();
}

function readTasks() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ [STORAGE_KEY]: [] }, (items) => {
      resolve(Array.isArray(items[STORAGE_KEY]) ? items[STORAGE_KEY] : []);
    });
  });
}

function writeTasks(tasks) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: tasks }, resolve);
  });
}

function setBadgeFromTasks(tasks) {
  const today = todayIso();
  const count = tasks.filter((task) => {
    return task.stack === "today" && !task.completed && task.date === today;
  }).length;
  const text = count === 0 ? "" : count > 99 ? "99+" : String(count);

  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: "#2458f6" });
}

async function runDailyMaintenance() {
  const today = todayIso();
  const tasks = await readTasks();
  let changed = false;

  const nextTasks = tasks.map((task) => {
    if (task.stack === "today" && !task.completed && task.date < today) {
      changed = true;
      return {
        ...task,
        stack: "backlog",
        backloggedAt: task.backloggedAt || nowIso(),
        updatedAt: nowIso()
      };
    }
    return task;
  });

  if (changed) {
    await writeTasks(nextTasks);
  }

  setBadgeFromTasks(nextTasks);
}

function ensureAlarm() {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: 60
  });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  runDailyMaintenance();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  runDailyMaintenance();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    runDailyMaintenance();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes[STORAGE_KEY]) {
    const tasks = Array.isArray(changes[STORAGE_KEY].newValue) ? changes[STORAGE_KEY].newValue : [];
    setBadgeFromTasks(tasks);
  }
});
