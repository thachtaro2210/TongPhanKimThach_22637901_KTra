import * as SQLite from 'expo-sqlite';

// Mở kết nối SQLite
const db = SQLite.openDatabaseSync('todos.db');

export default db;
