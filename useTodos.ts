import { useState, useEffect, useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import db from './db';

export interface Todo {
  id: number;
  title: string;
  done: number;
  created_at: number;
}

export const useTodos = () => {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Hàm load danh sách todos từ SQLite
  const loadTodos = useCallback(() => {
    try {
      const allTodos = db.getAllSync<Todo>('SELECT * FROM todos ORDER BY created_at DESC');
      setTodos(allTodos);
      setIsLoading(false);
    } catch (error) {
      console.error('Error loading todos:', error);
      setIsLoading(false);
    }
  }, []);

  // Load todos khi mount
  useEffect(() => {
    loadTodos();
  }, [loadTodos]);

  // Hàm thêm mới todo
  const addTodo = useCallback((title: string) => {
    // Validate: title không rỗng
    if (!title.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return false;
    }

    try {
      const now = Date.now();
      db.runSync(
        'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
        [title.trim(), 0, now]
      );

      // Refresh list
      loadTodos();
      Alert.alert('Thành công', 'Đã thêm công việc mới!');
      return true;
    } catch (error) {
      console.error('Error adding todo:', error);
      Alert.alert('Lỗi', 'Không thể thêm công việc!');
      return false;
    }
  }, [loadTodos]);

  // Hàm toggle trạng thái hoàn thành
  const toggleTodo = useCallback((id: number, currentDone: number) => {
    try {
      const newDone = currentDone === 1 ? 0 : 1;
      db.runSync(
        'UPDATE todos SET done = ? WHERE id = ?',
        [newDone, id]
      );

      // Refresh list
      loadTodos();
    } catch (error) {
      console.error('Error toggling todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái!');
    }
  }, [loadTodos]);

  // Hàm sửa todo
  const editTodo = useCallback((id: number, title: string) => {
    // Validate: title không rỗng
    if (!title.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề công việc!');
      return false;
    }

    try {
      db.runSync(
        'UPDATE todos SET title = ? WHERE id = ?',
        [title.trim(), id]
      );

      // Refresh list
      loadTodos();
      Alert.alert('Thành công', 'Đã cập nhật công việc!');
      return true;
    } catch (error) {
      console.error('Error editing todo:', error);
      Alert.alert('Lỗi', 'Không thể cập nhật công việc!');
      return false;
    }
  }, [loadTodos]);

  // Hàm xóa todo với xác nhận
  const deleteTodo = useCallback((id: number, title: string) => {
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc muốn xóa "${title}"?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            try {
              db.runSync('DELETE FROM todos WHERE id = ?', [id]);
              loadTodos();
              Alert.alert('Thành công', 'Đã xóa công việc!');
            } catch (error) {
              console.error('Error deleting todo:', error);
              Alert.alert('Lỗi', 'Không thể xóa công việc!');
            }
          },
        },
      ]
    );
  }, [loadTodos]);

  // Hàm đồng bộ từ API
  const syncFromAPI = useCallback(async () => {
    setIsSyncing(true);

    try {
      const response = await fetch('https://jsonplaceholder.typicode.com/todos');

      if (!response.ok) {
        throw new Error('Không thể kết nối đến API');
      }

      const apiTodos = await response.json();

      // Lấy danh sách title hiện có để check trùng
      const existingTodos = db.getAllSync<Todo>('SELECT * FROM todos');
      const existingTitles = new Set(existingTodos.map(t => t.title.toLowerCase().trim()));

      let importedCount = 0;
      const now = Date.now();

      // Import 10 todos đầu tiên từ API (để không quá nhiều)
      const todosToImport = apiTodos.slice(0, 10);

      for (const apiTodo of todosToImport) {
        const title = apiTodo.title.trim();
        const titleLower = title.toLowerCase();

        // Bỏ qua nếu title đã tồn tại
        if (existingTitles.has(titleLower)) {
          continue;
        }

        // Map completed từ API sang done (true -> 1, false -> 0)
        const done = apiTodo.completed ? 1 : 0;

        try {
          db.runSync(
            'INSERT INTO todos (title, done, created_at) VALUES (?, ?, ?)',
            [title, done, now]
          );
          importedCount++;
          existingTitles.add(titleLower); // Thêm vào set để tránh trùng trong batch
        } catch (error) {
          console.error('Error inserting todo:', error);
        }
      }

      // Refresh list
      loadTodos();

      setIsSyncing(false);
      Alert.alert(
        'Đồng bộ thành công',
        `Đã import ${importedCount} công việc mới từ API!`
      );
    } catch (error) {
      console.error('Error syncing from API:', error);
      setIsSyncing(false);
      Alert.alert(
        'Lỗi đồng bộ',
        'Không thể kết nối đến API. Vui lòng kiểm tra kết nối mạng và thử lại.'
      );
    }
  }, [loadTodos]);

  // Lọc todos theo search query với useMemo
  const filteredTodos = useMemo(() => {
    if (!searchQuery.trim()) {
      return todos;
    }

    return todos.filter(todo =>
      todo.title.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [todos, searchQuery]);

  return {
    todos,
    filteredTodos,
    isLoading,
    isSyncing,
    searchQuery,
    setSearchQuery,
    loadTodos,
    addTodo,
    toggleTodo,
    editTodo,
    deleteTodo,
    syncFromAPI,
  };
};
