import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, FlatList, SafeAreaView } from 'react-native';
import { useEffect, useState } from 'react';
import db, { initDatabase } from './db';

// Interface cho Todo
interface Todo {
  id: number;
  title: string;
  done: number;
  created_at: number;
}

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Khởi tạo database
  useEffect(() => {
    initDatabase();
    loadTodos();
  }, []);
  
  // Hàm load danh sách todos từ SQLite
  const loadTodos = () => {
    try {
      const allTodos = db.getAllSync<Todo>('SELECT * FROM todos ORDER BY created_at DESC');
      setTodos(allTodos);
      setIsLoading(false);
    } catch (error) {
      console.error('Error loading todos:', error);
      setIsLoading(false);
    }
  };
  
  // Render từng item trong danh sách
  const renderTodoItem = ({ item }: { item: Todo }) => (
    <View style={styles.todoItem}>
      <Text style={[styles.todoTitle, item.done ? styles.todoDone : null]}>
        {item.title}
      </Text>
      <Text style={styles.todoStatus}>
        {item.done ? '✓ Hoàn thành' : '○ Chưa xong'}
      </Text>
    </View>
  );
  
  // Empty state component
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>📝</Text>
      <Text style={styles.emptyTitle}>Chưa có việc nào</Text>
      <Text style={styles.emptySubtitle}>Nhấn nút + để thêm công việc mới</Text>
    </View>
  );
  
  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Todo Notes</Text>
        <Text style={styles.headerSubtitle}>{todos.length} công việc</Text>
      </View>
      
      <FlatList
        data={todos}
        renderItem={renderTodoItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={todos.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={renderEmptyState}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  list: {
    padding: 16,
  },
  emptyList: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todoItem: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  todoTitle: {
    fontSize: 16,
    color: '#333',
    marginBottom: 4,
  },
  todoDone: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  todoStatus: {
    fontSize: 12,
    color: '#666',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
});
