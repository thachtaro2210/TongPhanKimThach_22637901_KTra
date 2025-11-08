import * as SQLite from 'expo-sqlite';

// Mở kết nối SQLite
const db = SQLite.openDatabaseSync('todos.db');

// Khởi tạo database
export const initDatabase = () => {
  try {
    // Tạo bảng todos nếu chưa có
    db.execSync(`
      CREATE TABLE IF NOT EXISTS todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        done INTEGER DEFAULT 0,
        created_at INTEGER
      );
    `);
    
    console.log('✓ Table todos created or already exists');
    
    // Kiểm tra xem đã có dữ liệu chưa
    const result = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM todos');
    
    // Nếu bảng trống, seed dữ liệu mẫu
    if (result && result.count === 0) {
      const now = Date.now();
      db.runSync(
        'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
        ['Học React Native', 0, now]
      );
      db.runSync(
        'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
        ['Làm bài tập SQLite', 1, now]
      );
      console.log('✓ Seeded 2 sample todos');
    } else {
      console.log(`✓ Database has ${result?.count} existing todos`);
    }
  } catch (error) {
    console.error('Error initializing database:', error);
  }
};

export default db;
