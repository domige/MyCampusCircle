'use strict';

const fs = require('fs');
const path = require('path');
const { seed } = require('../seed/mycampuscircle.seed');

const DATA_DIR = process.env.MCC_DATA_DIR || path.join(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'mycampuscircle.json');
const BAK_FILE = path.join(DATA_DIR, 'mycampuscircle.bak.json');
const TMP_FILE = DB_FILE + '.tmp';

let db = null;
let timer = null;
let dirty = false;

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });
}

function normalize(data) {
  const base = seed();
  const keys = Object.keys(base);
  for (const key of keys) {
    if (data[key] === undefined) data[key] = base[key];
  }
  if (!Array.isArray(data.users)) throw new Error('bad data: users');
  return data;
}

function load() {
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      db = normalize(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
      return;
    } catch (err) {
      console.warn('[mcc:store] data file broken, trying backup:', err.message);
    }
  }
  if (fs.existsSync(BAK_FILE)) {
    try {
      db = normalize(JSON.parse(fs.readFileSync(BAK_FILE, 'utf8')));
      console.warn('[mcc:store] restored from backup');
      return;
    } catch (err) {
      console.warn('[mcc:store] backup broken:', err.message);
    }
  }
  db = seed();
  dirty = true;
  flushWrite();
}

function flushWrite() {
  if (!db) return;
  try {
    ensureDir();
    if (fs.existsSync(DB_FILE)) {
      fs.copyFileSync(DB_FILE, BAK_FILE);
    }
    fs.writeFileSync(TMP_FILE, JSON.stringify(db, null, 2));
    fs.renameSync(TMP_FILE, DB_FILE);
    dirty = false;
  } catch (err) {
    console.error('[mcc:store] write failed:', err.message);
  }
}

function save() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    if (dirty) flushWrite();
  }, 120);
}

function init() {
  load();
}

function get() {
  if (!db) load();
  return db;
}

function reset() {
  db = seed();
  dirty = true;
  flushWrite();
  return db;
}

function stats() {
  return {
    file: DB_FILE,
    users: db.users.length,
    items: db.items.length,
    exchanges: db.exchanges.length,
    scheduled: db.scheduled.length,
  };
}

process.on('exit', () => {
  if (dirty) flushWrite();
});
process.on('SIGINT', () => {
  flushWrite();
  process.exit(0);
});
process.on('SIGTERM', () => {
  flushWrite();
  process.exit(0);
});

module.exports = { init, get, save, reset, stats, DATA_DIR, deepClone };
