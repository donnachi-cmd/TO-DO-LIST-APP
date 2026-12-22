// ===== Elements from the HTML =====
const byId = (id) => document.getElementById(id);
const dialog = byId("quest-dialog");
const form = byId("quest-form");
const titleInput = byId("quest-title");
const descriptionInput = byId("quest-description");
const dueDateInput = byId("quest-due-date");
const priorityInput = byId("quest-priority");
const sortSelect = byId("sort-select");
const filterButtons = document.querySelectorAll("[data-filter]");

const STORAGE_KEY = "pixelQuestData";
const XP_PER_QUEST = 10;
const priorityRank = { high: 1, medium: 2, low: 3 };

// ===== App data (state) =====
let quests = [];
let totalXp = 0;
let currentFilter = "all";
let editingId = null; // null means we are adding a new quest
let toastTimer;

// ===== Saving and loading =====
// localStorage only stores text, so we convert with JSON
function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ quests, totalXp }));
  } catch (error) {
    showToast("Could not save in this browser.");
  }
}

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) {
      quests = saved.quests || [];
      totalXp = saved.totalXp || 0;
    }
  } catch (error) {
    console.warn("Saved data could not be read.", error);
  }
}

// ===== Displaying quests =====
// Using textContent means typed text is never run as HTML
function makeElement(tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function makeActionButton(label, action, quest) {
  const button = makeElement("button", label);
  button.type = "button";
  button.dataset.action = action;
  button.setAttribute("aria-label", `${label}: ${quest.title}`);
  return button;
}

function makeQuestCard(quest) {
  const card = makeElement("li", "", quest.completed ? "quest-card done" : "quest-card");
  card.dataset.id = quest.id;

  const dueDate = new Date(`${quest.dueDate}T00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric"
  });
  const priorityName = quest.priority[0].toUpperCase() + quest.priority.slice(1);

  const actions = makeElement("div", "", "card-actions");
  actions.append(
    makeActionButton(quest.completed ? "Undo" : "Complete", "toggle", quest),
    makeActionButton("Edit", "edit", quest),
    makeActionButton("Delete", "delete", quest)
  );

  card.append(
    makeElement("h3", quest.title),
    makeElement("p", quest.description),
    makeElement("p", `Due ${dueDate}`),
    makeElement("p", `${priorityName} priority`, `badge priority-${quest.priority}`),
    actions
  );
  return card;
}

function sortQuests(list) {
  // Copy the list so sorting doesn't change the original order
  return [...list].sort((first, second) => {
    if (sortSelect.value === "priority") {
      return priorityRank[first.priority] - priorityRank[second.priority];
    }
    return first.dueDate.localeCompare(second.dueDate);
  });
}

// Redraw the whole screen from the data
function render() {
  const active = quests.filter((quest) => !quest.completed);
  const completed = quests.filter((quest) => quest.completed);

  byId("daily-list").replaceChildren(...sortQuests(active).map(makeQuestCard));
  byId("completed-list").replaceChildren(...sortQuests(completed).map(makeQuestCard));

  byId("daily-section").hidden = currentFilter === "completed";
  byId("completed-section").hidden = currentFilter === "active";

  const emptyState = byId("empty-state");
  emptyState.hidden = active.length > 0;
  emptyState.textContent = quests.length === 0
    ? "Your journal is empty. Choose “Add Quest” to start your adventure."
    : "All quests done. Time to rest by the campfire!";

  byId("completed-count").textContent = completed.length;
  byId("total-count").textContent = quests.length;
  byId("xp-count").textContent = totalXp;
  byId("progress-bar").value = quests.length ? (completed.length / quests.length) * 100 : 0;
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.textContent = ""), 2500);
}

// ===== Adding and editing =====
function openForm(quest) {
  form.reset();
  editingId = quest ? quest.id : null;
  byId("dialog-title").textContent = quest ? "Edit Quest" : "New Quest";
  if (quest) {
    titleInput.value = quest.title;
    descriptionInput.value = quest.description;
    dueDateInput.value = quest.dueDate;
    priorityInput.value = quest.priority;
  }
  dialog.showModal();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.value = "";
    form.reportValidity(); // a title of only spaces is not allowed
    return;
  }

  const details = {
    title,
    description: descriptionInput.value.trim(),
    dueDate: dueDateInput.value,
    priority: priorityInput.value
  };

  if (editingId) {
    Object.assign(quests.find((quest) => quest.id === editingId), details);
  } else {
    quests.push({ id: String(Date.now()), ...details, completed: false, xpAwarded: false });
  }

  saveData();
  render();
  dialog.close();
});

byId("add-quest-button").addEventListener("click", () => openForm());
byId("cancel-button").addEventListener("click", () => dialog.close());

// ===== Complete, edit and delete =====
// One listener handles the buttons on every card (event delegation)
document.querySelector(".journal").addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const id = button.closest(".quest-card").dataset.id;
  const quest = quests.find((item) => item.id === id);

  if (button.dataset.action === "edit") {
    openForm(quest);
    return;
  }

  if (button.dataset.action === "delete") {
    if (!confirm(`Delete “${quest.title}”?`)) return;
    quests = quests.filter((item) => item.id !== id);
  } else {
    quest.completed = !quest.completed;
    // xpAwarded stays true forever, so each quest pays out only once
    if (quest.completed && !quest.xpAwarded) {
      quest.xpAwarded = true;
      totalXp += XP_PER_QUEST;
      showToast(`Quest Complete! +${XP_PER_QUEST} XP`);
    }
  }

  saveData();
  render();

  // Redrawing loses keyboard focus, so put it somewhere sensible
  const card = document.querySelector(`[data-id="${id}"]`);
  if (card && card.offsetParent) {
    if (quest.completed) card.classList.add("just-completed");
    card.querySelector("button").focus();
  } else {
    byId("add-quest-button").focus();
  }
});

// ===== Filtering and sorting =====
filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    filterButtons.forEach((other) => other.setAttribute("aria-pressed", other === button));
    render();
  });
});

sortSelect.addEventListener("change", render);

// ===== Start the app =====
byId("today-date").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "long", month: "long", day: "numeric", year: "numeric"
});
loadData();
render();