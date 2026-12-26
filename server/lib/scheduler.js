'use strict';

const store = require('./store');
const { uid, nowISO } = require('./util');

function schedule(kind, dueAt, payload, dedupeKey) {
  const db = store.get();
  db.scheduled = db.scheduled || [];
  if (dedupeKey && db.scheduled.some((s) => s.dedupeKey === dedupeKey)) return null;
  const task = {
    id: uid('sc'),
    kind,
    dueAt: new Date(dueAt).toISOString(),
    payload: payload || {},
    dedupeKey: dedupeKey || null,
    createdAt: nowISO(),
  };
  db.scheduled.push(task);
  store.save();
  return task;
}

function dueTasks() {
  const now = Date.now();
  return store
    .get()
    .scheduled.filter((s) => new Date(s.dueAt).getTime() <= now)
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
}

function remove(id) {
  const db = store.get();
  db.scheduled = db.scheduled.filter((s) => s.id !== id);
}

function pendingFor(predicate) {
  return store.get().scheduled.find(predicate);
}

module.exports = { schedule, dueTasks, remove, pendingFor };
